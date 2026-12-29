(function (global) {
  "use strict";

  const BasketBounce = (global.BasketBounce = global.BasketBounce || {});
  const CFG = BasketBounce.CONFIG;

  function buildHoopGeometry(centerX, rimY) {
    const halfRim = CFG.RIM_WIDTH * 0.5;
    const rimLeftX = centerX - halfRim;
    const rimRightX = centerX + halfRim;
    const boardX = rimRightX + CFG.BOARD_OFFSET_X;
    const boardTop = rimY - CFG.BOARD_TOP_OFFSET;
    const boardBottom = boardTop + CFG.BOARD_HEIGHT;

    return {
      centerX: centerX,
      rimY: rimY,
      rimLeftX: rimLeftX,
      rimRightX: rimRightX,
      rimRadius: CFG.RIM_RADIUS,
      board: {
        x: boardX,
        y: boardTop,
        w: CFG.BOARD_WIDTH,
        h: CFG.BOARD_HEIGHT,
        bottom: boardBottom
      },
      netHeight: CFG.NET_HEIGHT
    };
  }

  function resolveCirclePoint(ball, px, py, pointRadius, restitution) {
    const dx = ball.x - px;
    const dy = ball.y - py;
    const distSq = dx * dx + dy * dy;
    const minDist = ball.r + pointRadius;

    if (distSq >= minDist * minDist || distSq === 0) {
      return 0;
    }

    const dist = Math.sqrt(distSq);
    const nx = dx / dist;
    const ny = dy / dist;
    const overlap = minDist - dist;

    // Separate ball from rim lip
    ball.x += nx * overlap;
    ball.y += ny * overlap;

    const vn = ball.vx * nx + ball.vy * ny;
    if (vn < 0) {
      const impact = -vn;
      ball.vx -= (1 + restitution) * vn * nx;
      ball.vy -= (1 + restitution) * vn * ny;

      // Subtle tangent spin transfer
      const tx = -ny;
      const ty = nx;
      const vt = ball.vx * tx + ball.vy * ty;
      ball.spin = vt / ball.r * 0.55;
      return impact;
    }
    return 0;
  }

  function resolveCircleRect(ball, rect, restitution) {
    const closestX = Math.max(rect.x, Math.min(ball.x, rect.x + rect.w));
    const closestY = Math.max(rect.y, Math.min(ball.y, rect.y + rect.h));
    const dx = ball.x - closestX;
    const dy = ball.y - closestY;
    const distSq = dx * dx + dy * dy;

    if (distSq >= ball.r * ball.r) {
      return 0;
    }

    let nx = 0;
    let ny = 0;
    let overlap = 0;

    if (distSq > 0.0001) {
      const dist = Math.sqrt(distSq);
      nx = dx / dist;
      ny = dy / dist;
      overlap = ball.r - dist;
    } else {
      // Ball center inside rectangle fallback
      const leftPen = Math.abs(ball.x - rect.x);
      const rightPen = Math.abs(rect.x + rect.w - ball.x);
      if (leftPen < rightPen) {
        nx = -1;
        overlap = leftPen + ball.r;
      } else {
        nx = 1;
        overlap = rightPen + ball.r;
      }
    }

    ball.x += nx * overlap;
    ball.y += ny * overlap;

    const vn = ball.vx * nx + ball.vy * ny;
    if (vn < 0) {
      const impact = -vn;
      ball.vx -= (1 + restitution) * vn * nx;
      ball.vy -= (1 + restitution) * vn * ny;
      ball.spin *= 0.85;
      return impact;
    }
    return 0;
  }

  /**
   * Advances ball physics with sub-stepping and returns collision/scoring events.
   */
  function stepBall(ball, hoop, dt) {
    const events = {
      floorImpact: 0,
      wallImpact: 0,
      boardImpact: 0,
      rimImpact: 0,
      scored: false,
      enteredNet: false
    };

    const subDt = dt / CFG.SUBSTEPS;
    const dragFactor = Math.max(0, 1 - CFG.AIR_DRAG * subDt);

    for (let i = 0; i < CFG.SUBSTEPS; i++) {
      const prevY = ball.y;

      // Integrate velocity and position
      ball.vy += CFG.GRAVITY * subDt;
      ball.vx *= dragFactor;
      ball.vy *= dragFactor;

      ball.x += ball.vx * subDt;
      ball.y += ball.vy * subDt;
      ball.angle += ball.spin * subDt;

      // Floor collision
      if (ball.y + ball.r > CFG.FLOOR_Y) {
        ball.y = CFG.FLOOR_Y - ball.r;
        if (ball.vy > 0) {
          const impact = ball.vy;
          if (impact > 90) {
            ball.vy = -ball.vy * CFG.FLOOR_BOUNCE;
            ball.vx *= CFG.FLOOR_FRICTION;
            ball.spin = ball.vx / ball.r;
            if (impact > events.floorImpact) {
              events.floorImpact = impact;
            }
          } else {
            ball.vy = 0;
            ball.vx *= 0.96;
            ball.spin = ball.vx / ball.r;
          }
        }
      }

      // Ceiling collision
      if (ball.y - ball.r < CFG.CEILING_Y) {
        ball.y = CFG.CEILING_Y + ball.r;
        if (ball.vy < 0) {
          const impact = -ball.vy;
          ball.vy = -ball.vy * CFG.WALL_BOUNCE;
          if (impact > events.wallImpact) events.wallImpact = impact;
        }
      }

      // Left wall
      if (ball.x - ball.r < CFG.WALL_LEFT) {
        ball.x = CFG.WALL_LEFT + ball.r;
        if (ball.vx < 0) {
          const impact = -ball.vx;
          ball.vx = -ball.vx * CFG.WALL_BOUNCE;
          if (impact > events.wallImpact) events.wallImpact = impact;
        }
      }

      // Right wall
      if (ball.x + ball.r > CFG.WALL_RIGHT) {
        ball.x = CFG.WALL_RIGHT - ball.r;
        if (ball.vx > 0) {
          const impact = ball.vx;
          ball.vx = -ball.vx * CFG.WALL_BOUNCE;
          if (impact > events.wallImpact) events.wallImpact = impact;
        }
      }

      // Backboard collision
      const boardHit = resolveCircleRect(ball, hoop.board, CFG.BOARD_BOUNCE);
      if (boardHit > events.boardImpact) {
        events.boardImpact = boardHit;
      }

      // Hoop mounting pole behind backboard (prevents passing behind through pole)
      const poleRect = {
        x: hoop.board.x + hoop.board.w,
        y: hoop.rimY - 12,
        w: CFG.WALL_RIGHT - (hoop.board.x + hoop.board.w) + 12,
        h: 18
      };
      const poleHit = resolveCircleRect(ball, poleRect, CFG.BOARD_BOUNCE * 0.85);
      if (poleHit > events.boardImpact) {
        events.boardImpact = poleHit;
      }

      // Front and back rim lip collisions
      const rimHitLeft = resolveCirclePoint(
        ball,
        hoop.rimLeftX,
        hoop.rimY,
        hoop.rimRadius,
        CFG.RIM_BOUNCE
      );
      const rimHitRight = resolveCirclePoint(
        ball,
        hoop.rimRightX,
        hoop.rimY,
        hoop.rimRadius,
        CFG.RIM_BOUNCE
      );
      const maxRim = Math.max(rimHitLeft, rimHitRight);
      if (maxRim > events.rimImpact) {
        events.rimImpact = maxRim;
      }

      // Scoring detection: ball crosses downward through the rim opening
      if (
        !ball.scoredThisShot &&
        ball.vy > 0 &&
        prevY <= hoop.rimY &&
        ball.y > hoop.rimY &&
        ball.x > hoop.rimLeftX + 5 &&
        ball.x < hoop.rimRightX - 5
      ) {
        events.scored = true;
        events.enteredNet = true;
        // Soft net drag as the ball zips through
        ball.vx *= 0.72;
        ball.vy *= 0.88;
      }
    }

    return events;
  }

  /**
   * Predicts trajectory dots matching the real gravity/drag integration.
   */
  function predictTrajectory(startX, startY, vx, vy, steps) {
    const points = [];
    let x = startX;
    let y = startY;
    let curVx = vx;
    let curVy = vy;
    const stepDt = 1 / 60;
    const dragFactor = Math.max(0, 1 - CFG.AIR_DRAG * stepDt);

    for (let i = 1; i <= steps; i++) {
      curVy += CFG.GRAVITY * stepDt;
      curVx *= dragFactor;
      curVy *= dragFactor;
      x += curVx * stepDt;
      y += curVy * stepDt;

      if (i % 3 === 0) {
        points.push({ x: x, y: y });
      }
      if (y > CFG.FLOOR_Y - CFG.BALL_RADIUS) {
        break;
      }
    }
    return points;
  }

  BasketBounce.Physics = {
    buildHoopGeometry: buildHoopGeometry,
    stepBall: stepBall,
    predictTrajectory: predictTrajectory
  };
})(window);
