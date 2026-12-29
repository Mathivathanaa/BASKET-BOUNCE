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
      return null;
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

      // Tangent velocity + realistic spin coupling against steel rim
      const tx = -ny;
      const ty = nx;
      const vt = ball.vx * tx + ball.vy * ty;
      const spinSurface = ball.spin * ball.r;
      const slip = vt - spinSurface;
      ball.vx -= slip * 0.14 * tx;
      ball.vy -= slip * 0.14 * ty;
      ball.spin += (slip / ball.r) * 0.42;

      return {
        impact: impact,
        nx: nx,
        ny: ny,
        x: px + nx * pointRadius,
        y: py + ny * pointRadius
      };
    }
    return null;
  }

  function resolveCircleRect(ball, rect, restitution) {
    const closestX = Math.max(rect.x, Math.min(ball.x, rect.x + rect.w));
    const closestY = Math.max(rect.y, Math.min(ball.y, rect.y + rect.h));
    const dx = ball.x - closestX;
    const dy = ball.y - closestY;
    const distSq = dx * dx + dy * dy;

    if (distSq >= ball.r * ball.r) {
      return null;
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

      // Spin grip on backboard (backspin softly checks upward shot down toward the hoop)
      const tx = -ny;
      const ty = nx;
      const vt = ball.vx * tx + ball.vy * ty;
      const slip = vt - ball.spin * ball.r;
      ball.vx -= slip * 0.18 * tx;
      ball.vy -= slip * 0.18 * ty;
      ball.spin += (slip / ball.r) * 0.35;

      return {
        impact: impact,
        nx: nx,
        ny: ny,
        x: closestX,
        y: closestY
      };
    }
    return null;
  }

  /**
   * Advances ball physics with sub-stepping and returns detailed collision/scoring events.
   */
  function stepBall(ball, hoop, dt) {
    const events = {
      floorImpact: 0,
      wallImpact: 0,
      boardImpact: 0,
      rimImpact: 0,
      strongestImpact: null,
      scored: false,
      enteredNet: false
    };

    function recordImpact(hit) {
      if (!hit) return;
      if (!events.strongestImpact || hit.impact > events.strongestImpact.impact) {
        events.strongestImpact = hit;
      }
    }

    const subDt = dt / CFG.SUBSTEPS;
    const dragFactor = Math.max(0, 1 - CFG.AIR_DRAG * subDt);
    const spinAirDrag = Math.max(0, 1 - 0.18 * subDt);
    const restitutionFloor = ball.restitution != null ? ball.restitution : CFG.FLOOR_BOUNCE;
    const grip = ball.friction != null ? ball.friction : CFG.BALL_SPIN_GRIP;

    ball.rolling = false;

    for (let i = 0; i < CFG.SUBSTEPS; i++) {
      const prevY = ball.y;

      // Integrate gravity, linear air drag, and angular decay
      ball.vy += CFG.GRAVITY * subDt;
      ball.vx *= dragFactor;
      ball.vy *= dragFactor;
      ball.spin *= spinAirDrag;

      ball.x += ball.vx * subDt;
      ball.y += ball.vy * subDt;
      ball.angle += ball.spin * subDt;

      // Floor collision with realistic spin-velocity coupling & rolling resistance
      if (ball.y + ball.r > CFG.FLOOR_Y) {
        ball.y = CFG.FLOOR_Y - ball.r;
        if (ball.vy > 0) {
          const impact = ball.vy;
          if (impact > 92) {
            ball.vy = -ball.vy * restitutionFloor;

            // Slip between bottom of ball and hardwood court
            const slip = ball.vx - ball.spin * ball.r;
            ball.vx = ball.vx * CFG.FLOOR_FRICTION - slip * grip * 0.45;
            ball.spin += (slip / ball.r) * grip * 1.45;

            if (impact > events.floorImpact) {
              events.floorImpact = impact;
            }
            recordImpact({
              impact: impact,
              nx: 0,
              ny: -1,
              x: ball.x,
              y: CFG.FLOOR_Y
            });
          } else {
            // Smooth rolling contact on hardwood court
            ball.vy = 0;
            ball.rolling = true;
            const speed = Math.abs(ball.vx);
            if (speed > 2) {
              const decel = CFG.ROLLING_DECEL * subDt;
              ball.vx = Math.sign(ball.vx) * Math.max(0, speed - decel);
            } else {
              ball.vx = 0;
            }
            // No-slip rolling angular velocity: omega = vx / r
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
          ball.vx *= 0.96;
          if (impact > events.wallImpact) events.wallImpact = impact;
          recordImpact({ impact: impact, nx: 0, ny: 1, x: ball.x, y: CFG.CEILING_Y });
        }
      }

      // Left wall
      if (ball.x - ball.r < CFG.WALL_LEFT) {
        ball.x = CFG.WALL_LEFT + ball.r;
        if (ball.vx < 0) {
          const impact = -ball.vx;
          ball.vx = -ball.vx * CFG.WALL_BOUNCE;
          ball.spin *= 0.85;
          if (impact > events.wallImpact) events.wallImpact = impact;
          recordImpact({ impact: impact, nx: 1, ny: 0, x: CFG.WALL_LEFT, y: ball.y });
        }
      }

      // Right wall
      if (ball.x + ball.r > CFG.WALL_RIGHT) {
        ball.x = CFG.WALL_RIGHT - ball.r;
        if (ball.vx > 0) {
          const impact = ball.vx;
          ball.vx = -ball.vx * CFG.WALL_BOUNCE;
          ball.spin *= 0.85;
          if (impact > events.wallImpact) events.wallImpact = impact;
          recordImpact({ impact: impact, nx: -1, ny: 0, x: CFG.WALL_RIGHT, y: ball.y });
        }
      }

      // Backboard collision
      const boardHit = resolveCircleRect(ball, hoop.board, CFG.BOARD_BOUNCE);
      if (boardHit) {
        if (boardHit.impact > events.boardImpact) events.boardImpact = boardHit.impact;
        recordImpact(boardHit);
      }

      // Hoop mounting pole behind backboard (prevents passing behind through pole)
      const poleRect = {
        x: hoop.board.x + hoop.board.w,
        y: hoop.rimY - 12,
        w: CFG.WALL_RIGHT - (hoop.board.x + hoop.board.w) + 12,
        h: 18
      };
      const poleHit = resolveCircleRect(ball, poleRect, CFG.BOARD_BOUNCE * 0.85);
      if (poleHit) {
        if (poleHit.impact > events.boardImpact) events.boardImpact = poleHit.impact;
        recordImpact(poleHit);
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
      if (rimHitLeft) {
        if (rimHitLeft.impact > events.rimImpact) events.rimImpact = rimHitLeft.impact;
        recordImpact(rimHitLeft);
      }
      if (rimHitRight) {
        if (rimHitRight.impact > events.rimImpact) events.rimImpact = rimHitRight.impact;
        recordImpact(rimHitRight);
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
        ball.spin *= 0.6;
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
