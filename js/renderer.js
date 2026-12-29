(function (global) {
  "use strict";

  const BasketBounce = (global.BasketBounce = global.BasketBounce || {});
  const CFG = BasketBounce.CONFIG;

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.dpr = 1;
      this.resize();
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.dpr = dpr;
      this.canvas.width = Math.round((rect.width || CFG.WIDTH) * dpr);
      this.canvas.height = Math.round((rect.height || CFG.HEIGHT) * dpr);
    }

    render(state) {
      const ctx = this.ctx;
      const scaleX = this.canvas.width / CFG.WIDTH;
      const scaleY = this.canvas.height / CFG.HEIGHT;

      ctx.save();
      ctx.scale(scaleX, scaleY);

      // Subtle screen shake
      if (state.shakeTime > 0) {
        const mag = state.shakePower * (state.shakeTime / 0.22);
        const sx = (Math.random() - 0.5) * mag * 2;
        const sy = (Math.random() - 0.5) * mag * 2;
        ctx.translate(sx, sy);
      }

      this.drawBackground(ctx, state.time);
      this.drawCourt(ctx, state.ball);
      this.drawHoopBack(ctx, state.hoop, state.netWave, state.rimFlash);

      // Aim guide & ball shadow
      this.drawBallShadow(ctx, state.ball);
      if (state.aiming && state.aimData) {
        this.drawAimGuide(ctx, state.ball, state.aimData);
      }

      // Subtle launch-spot marker when ready
      if (state.ball.ready && !state.aiming && state.phase === "playing") {
        this.drawReadyPulse(ctx, state.ball, state.time);
      }

      // Motion trail & ball
      this.drawTrail(ctx, state.trail, state.streak);
      this.drawBall(ctx, state.ball, state.streak);

      // Front half of rim and net so ball passes INSIDE the hoop
      this.drawHoopFront(ctx, state.hoop, state.netWave, state.rimFlash);

      // Particles & floating callouts
      this.drawParticles(ctx, state.particles);
      this.drawCallouts(ctx, state.callouts);

      ctx.restore();
    }

    drawBackground(ctx, time) {
      // Warm twilight gym sky gradient
      const bg = ctx.createLinearGradient(0, 0, 0, CFG.FLOOR_Y);
      bg.addColorStop(0, "#101730");
      bg.addColorStop(0.55, "#1f2444");
      bg.addColorStop(1, "#3b283f");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, CFG.WIDTH, CFG.FLOOR_Y);

      // Ambient overhead arena glow
      const glowLeft = ctx.createRadialGradient(220, 40, 20, 220, 180, 340);
      glowLeft.addColorStop(0, "rgba(255, 190, 110, 0.2)");
      glowLeft.addColorStop(1, "rgba(255, 190, 110, 0)");
      ctx.fillStyle = glowLeft;
      ctx.fillRect(0, 0, CFG.WIDTH, CFG.FLOOR_Y);

      const glowRight = ctx.createRadialGradient(775, 110, 16, 775, 220, 320);
      glowRight.addColorStop(0, "rgba(255, 140, 50, 0.22)");
      glowRight.addColorStop(1, "rgba(255, 140, 50, 0)");
      ctx.fillStyle = glowRight;
      ctx.fillRect(0, 0, CFG.WIDTH, CFG.FLOOR_Y);

      // Gym rafters / diagonal structural beams
      ctx.strokeStyle = "rgba(255, 255, 255, 0.04)";
      ctx.lineWidth = 4;
      for (let x = 0; x < CFG.WIDTH; x += 160) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 80, 110);
        ctx.lineTo(x + 160, 0);
        ctx.stroke();
      }

      // Arena spotlights
      const fixtures = [190, 480, 770];
      fixtures.forEach(function (fx) {
        ctx.fillStyle = "#2b3252";
        ctx.fillRect(fx - 26, 0, 52, 10);
        ctx.fillStyle = "rgba(255, 232, 185, 0.9)";
        ctx.fillRect(fx - 20, 10, 40, 4);

        const cone = ctx.createLinearGradient(fx, 14, fx, 290);
        cone.addColorStop(0, "rgba(255, 224, 165, 0.09)");
        cone.addColorStop(1, "rgba(255, 224, 165, 0)");
        ctx.fillStyle = cone;
        ctx.beginPath();
        ctx.moveTo(fx - 20, 14);
        ctx.lineTo(fx + 20, 14);
        ctx.lineTo(fx + 140, 320);
        ctx.lineTo(fx - 140, 320);
        ctx.closePath();
        ctx.fill();
      });

      // Mid-ground stadium wall / bleachers
      ctx.fillStyle = "rgba(13, 17, 34, 0.55)";
      ctx.fillRect(0, 380, CFG.WIDTH, 152);

      // Bleacher steps
      for (let row = 0; row < 4; row++) {
        const y = 396 + row * 28;
        ctx.fillStyle = row % 2 === 0 ? "rgba(255, 255, 255, 0.03)" : "rgba(0, 0, 0, 0.14)";
        ctx.fillRect(0, y, CFG.WIDTH, 20);
      }

      // Subtle animated wall light accents
      const pulse = 0.08 + 0.04 * Math.sin(time * 2.2);
      ctx.fillStyle = "rgba(255, 130, 45, " + pulse.toFixed(3) + ")";
      ctx.fillRect(0, 376, CFG.WIDTH, 4);

      // Large subtle wall court emblem
      ctx.save();
      ctx.translate(455, 260);
      ctx.strokeStyle = "rgba(255, 210, 150, 0.06)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 92, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 46, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Side boundary frames
      ctx.fillStyle = "rgba(9, 13, 28, 0.65)";
      ctx.fillRect(0, 0, CFG.WALL_LEFT, CFG.HEIGHT);
      ctx.fillRect(CFG.WALL_RIGHT, 0, CFG.WIDTH - CFG.WALL_RIGHT, CFG.HEIGHT);
    }

    drawCourt(ctx, ball) {
      const floorH = CFG.HEIGHT - CFG.FLOOR_Y;

      // Hardwood base
      const wood = ctx.createLinearGradient(0, CFG.FLOOR_Y, 0, CFG.HEIGHT);
      wood.addColorStop(0, "#c87e3c");
      wood.addColorStop(0.2, "#b56c2f");
      wood.addColorStop(1, "#7d4519");
      ctx.fillStyle = wood;
      ctx.fillRect(0, CFG.FLOOR_Y, CFG.WIDTH, floorH);

      // Subtle wood plank lines
      ctx.strokeStyle = "rgba(65, 30, 8, 0.25)";
      ctx.lineWidth = 1.5;
      for (let y = CFG.FLOOR_Y + 14; y < CFG.HEIGHT; y += 16) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(CFG.WIDTH, y);
        ctx.stroke();
      }
      for (let i = 0; i < 14; i++) {
        const x = i * 74 + 18;
        ctx.beginPath();
        ctx.moveTo(x, CFG.FLOOR_Y);
        ctx.lineTo(x + (i % 2 === 0 ? 12 : -10), CFG.HEIGHT);
        ctx.stroke();
      }

      // Highlight top lip of court floor
      ctx.fillStyle = "rgba(255, 224, 178, 0.45)";
      ctx.fillRect(0, CFG.FLOOR_Y, CFG.WIDTH, 3);

      // Painted court lines
      ctx.strokeStyle = "rgba(255, 245, 225, 0.72)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(CFG.WALL_LEFT, CFG.FLOOR_Y + 2);
      ctx.lineTo(CFG.WALL_RIGHT, CFG.FLOOR_Y + 2);
      ctx.stroke();

      // Right key / paint accent
      ctx.fillStyle = "rgba(214, 79, 26, 0.32)";
      ctx.fillRect(650, CFG.FLOOR_Y + 3, 270, 26);

      // Subtle court markings
      ctx.fillStyle = "rgba(255, 245, 225, 0.65)";
      ctx.fillRect(360, CFG.FLOOR_Y + 2, 5, 24);
      ctx.fillRect(650, CFG.FLOOR_Y + 2, 5, 26);

      // Soft ambient light reflection of ball near floor
      const dist = Math.max(0, CFG.FLOOR_Y - (ball.y + ball.r));
      if (dist < 180) {
        const alpha = (1 - dist / 180) * 0.2;
        const refl = ctx.createRadialGradient(
          ball.x,
          CFG.FLOOR_Y + 14,
          4,
          ball.x,
          CFG.FLOOR_Y + 14,
          48
        );
        refl.addColorStop(0, "rgba(255, 160, 70, " + alpha.toFixed(3) + ")");
        refl.addColorStop(1, "rgba(255, 160, 70, 0)");
        ctx.fillStyle = refl;
        ctx.fillRect(ball.x - 50, CFG.FLOOR_Y, 100, 32);
      }
    }

    drawHoopBack(ctx, hoop, netWave, rimFlash) {
      const board = hoop.board;

      // Support stanchion arm to right wall
      const armY = hoop.rimY - 12;
      ctx.fillStyle = "#262f47";
      ctx.fillRect(board.x + board.w, armY, CFG.WALL_RIGHT - (board.x + board.w) + 6, 18);
      ctx.fillStyle = "#3a4666";
      ctx.fillRect(board.x + board.w, armY + 2, CFG.WALL_RIGHT - (board.x + board.w) + 6, 5);

      // Angled support brace
      ctx.strokeStyle = "#20283d";
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(board.x + board.w + 8, board.y + 34);
      ctx.lineTo(CFG.WALL_RIGHT - 4, armY + 4);
      ctx.stroke();

      // Backboard vertical glass panel
      const glassGrad = ctx.createLinearGradient(board.x, board.y, board.x + board.w, board.bottom);
      glassGrad.addColorStop(0, "#eef5ff");
      glassGrad.addColorStop(0.5, "#d8e6f8");
      glassGrad.addColorStop(1, "#b8cbe6");
      ctx.fillStyle = glassGrad;
      ctx.fillRect(board.x, board.y, board.w, board.h);

      // Backboard outer trim
      ctx.strokeStyle = "#1b243b";
      ctx.lineWidth = 2.5;
      ctx.strokeRect(board.x, board.y, board.w, board.h);

      // Orange shooter's marker on front face of backboard
      ctx.fillStyle = "#ff5b1f";
      ctx.fillRect(board.x, hoop.rimY - 40, 4, 38);

      // Top/bottom rim mounting plate
      ctx.fillStyle = "#b93300";
      ctx.fillRect(hoop.rimRightX - 2, hoop.rimY - 5, CFG.BOARD_OFFSET_X + 4, 10);

      // Rear net mesh strands
      this.drawNetLayer(ctx, hoop, netWave, "back");

      // Back rim lip shadow/ellipse
      ctx.strokeStyle = rimFlash > 0 ? "#ffd166" : "#d93d0b";
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(hoop.rimLeftX, hoop.rimY);
      ctx.lineTo(hoop.rimRightX, hoop.rimY);
      ctx.stroke();
    }

    drawHoopFront(ctx, hoop, netWave, rimFlash) {
      // Front net strands
      this.drawNetLayer(ctx, hoop, netWave, "front");

      // Front rim bar
      const rimColor = rimFlash > 0 ? "#ffe066" : "#ff5a1f";
      ctx.strokeStyle = rimColor;
      ctx.lineWidth = 8;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(hoop.rimLeftX, hoop.rimY);
      ctx.lineTo(hoop.rimRightX, hoop.rimY);
      ctx.stroke();

      // Highlight strip across rim
      ctx.strokeStyle = "rgba(255, 226, 175, 0.7)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(hoop.rimLeftX + 3, hoop.rimY - 2);
      ctx.lineTo(hoop.rimRightX - 3, hoop.rimY - 2);
      ctx.stroke();

      // End cap circles matching physics rim colliders
      [hoop.rimLeftX, hoop.rimRightX].forEach(function (rx) {
        ctx.fillStyle = rimFlash > 0 ? "#fff3b0" : "#ff7338";
        ctx.beginPath();
        ctx.arc(rx, hoop.rimY, hoop.rimRadius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#8c2400";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      });
    }

    drawNetLayer(ctx, hoop, netWave, layer) {
      const cols = 6;
      const rows = 4;
      const topLeft = hoop.rimLeftX + 4;
      const topRight = hoop.rimRightX - 4;
      const bottomLeft = hoop.rimLeftX + 18;
      const bottomRight = hoop.rimRightX - 18;
      const height = hoop.netHeight;

      const sway = Math.sin(netWave.phase) * netWave.amp * 18;
      const flare = Math.abs(Math.sin(netWave.phase * 0.7)) * netWave.amp * 12;

      function pointAt(r, c) {
        const t = r / rows;
        const u = c / cols;
        const left = topLeft + (bottomLeft - topLeft) * t - flare * t * 0.65;
        const right = topRight + (bottomRight - topRight) * t + flare * t * 0.65;
        const x = left + (right - left) * u + sway * t * t;
        const y = hoop.rimY + 4 + height * t - netWave.amp * 6 * Math.sin(t * Math.PI);
        return { x: x, y: y };
      }

      ctx.save();
      ctx.strokeStyle =
        layer === "back" ? "rgba(220, 228, 240, 0.55)" : "rgba(255, 255, 255, 0.9)";
      ctx.lineWidth = layer === "back" ? 1.8 : 2.1;
      ctx.lineCap = "round";

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const p0 = pointAt(r, c);
          const p1 = pointAt(r, c + 1);
          const p2 = pointAt(r + 1, c);
          const p3 = pointAt(r + 1, c + 1);

          // Split diagonal criss-cross loosely across back/front layers
          if (layer === "back") {
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p3.x, p3.y);
            ctx.stroke();
          } else {
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.stroke();
          }
        }
      }

      ctx.restore();
    }

    drawBallShadow(ctx, ball) {
      const height = Math.max(0, CFG.FLOOR_Y - (ball.y + ball.r));
      const factor = Math.max(0.28, 1 - height / 420);
      const radiusX = ball.r * (0.95 + (1 - factor) * 0.45);
      const radiusY = 6 * factor + 2;
      const alpha = 0.42 * factor;

      ctx.fillStyle = "rgba(24, 10, 0, " + alpha.toFixed(3) + ")";
      ctx.beginPath();
      ctx.ellipse(ball.x, CFG.FLOOR_Y + 4, radiusX, radiusY, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    drawReadyPulse(ctx, ball, time) {
      const pulse = (Math.sin(time * 4) + 1) * 0.5;
      ctx.save();
      ctx.strokeStyle = "rgba(255, 195, 95, " + (0.28 + pulse * 0.3).toFixed(3) + ")";
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, ball.r + 10 + pulse * 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    drawAimGuide(ctx, ball, aimData) {
      const pts = aimData.points;
      const powerRatio = aimData.powerRatio;

      // Dotted trajectory preview arc
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const fade = 1 - i / pts.length;
        const r = 3 + fade * 3.8;
        ctx.fillStyle =
          powerRatio > 0.85
            ? "rgba(255, 120, 70, " + (0.22 + fade * 0.7).toFixed(3) + ")"
            : "rgba(255, 224, 145, " + (0.22 + fade * 0.7).toFixed(3) + ")";
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Subtle pull-back elastic line anchored at ball
      ctx.save();
      ctx.strokeStyle = "rgba(255, 185, 80, 0.55)";
      ctx.lineWidth = 3;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(ball.x, ball.y);
      ctx.lineTo(aimData.pullX, aimData.pullY);
      ctx.stroke();
      ctx.restore();

      // Anchor dot showing drag point
      ctx.fillStyle = "#ffb347";
      ctx.beginPath();
      ctx.arc(aimData.pullX, aimData.pullY, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    drawTrail(ctx, trail, streak) {
      if (trail.length < 2) return;
      const onFire = streak >= 2;
      for (let i = 0; i < trail.length; i++) {
        const pt = trail[i];
        const t = (i + 1) / trail.length;
        const radius = CFG.BALL_RADIUS * 0.52 * t;
        const alpha = (onFire ? 0.34 : 0.16) * t;
        ctx.fillStyle = onFire
          ? "rgba(255, 145, 35, " + alpha.toFixed(3) + ")"
          : "rgba(255, 210, 145, " + alpha.toFixed(3) + ")";
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawBall(ctx, ball, streak) {
      ctx.save();
      ctx.translate(ball.x, ball.y);

      // Fiery halo on streak >= 2
      if (streak >= 2) {
        const halo = ctx.createRadialGradient(0, 0, ball.r * 0.6, 0, 0, ball.r * 1.65);
        halo.addColorStop(0, "rgba(255, 165, 35, 0.55)");
        halo.addColorStop(1, "rgba(255, 90, 0, 0)");
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(0, 0, ball.r * 1.65, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.rotate(ball.angle);

      // Main basketball sphere shading
      const grad = ctx.createRadialGradient(-ball.r * 0.32, -ball.r * 0.34, 2, 0, 0, ball.r);
      grad.addColorStop(0, "#ffc26a");
      grad.addColorStop(0.45, "#f57618");
      grad.addColorStop(0.88, "#bd4100");
      grad.addColorStop(1, "#7c2600");

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, ball.r, 0, Math.PI * 2);
      ctx.fill();

      // Clip seam lines inside ball
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, ball.r - 0.5, 0, Math.PI * 2);
      ctx.clip();

      ctx.strokeStyle = "rgba(42, 16, 4, 0.72)";
      ctx.lineWidth = 2.1;

      // Cross seams
      ctx.beginPath();
      ctx.moveTo(-ball.r, 0);
      ctx.lineTo(ball.r, 0);
      ctx.moveTo(0, -ball.r);
      ctx.lineTo(0, ball.r);
      ctx.stroke();

      // Side curved seams
      ctx.beginPath();
      ctx.arc(-ball.r * 0.78, 0, ball.r * 0.72, -Math.PI * 0.45, Math.PI * 0.45);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(ball.r * 0.78, 0, ball.r * 0.72, Math.PI * 0.55, Math.PI * 1.45);
      ctx.stroke();

      ctx.restore();

      // Crisp outline
      ctx.strokeStyle = "rgba(38, 13, 0, 0.65)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, ball.r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore();
    }

    drawParticles(ctx, particles) {
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const alpha = Math.max(0, p.life / p.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        if (p.shape === "rect") {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillRect(-p.size * 0.5, -p.size * 0.35, p.size, p.size * 0.7);
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    drawCallouts(ctx, callouts) {
      for (let i = 0; i < callouts.length; i++) {
        const c = callouts[i];
        const progress = 1 - c.life / c.maxLife;
        const alpha = progress < 0.7 ? 1 : 1 - (progress - 0.7) / 0.3;
        const scale = progress < 0.16 ? 0.65 + (progress / 0.16) * 0.48 : 1;

        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.scale(scale, scale);
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.font = "900 28px 'Segoe UI', system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        ctx.lineWidth = 5;
        ctx.strokeStyle = "rgba(12, 16, 32, 0.85)";
        ctx.strokeText(c.text, 0, 0);

        ctx.fillStyle = c.color;
        ctx.fillText(c.text, 0, 0);

        if (c.subText) {
          ctx.font = "800 16px 'Segoe UI', system-ui, sans-serif";
          ctx.lineWidth = 4;
          ctx.strokeText(c.subText, 0, 26);
          ctx.fillStyle = "#ffffff";
          ctx.fillText(c.subText, 0, 26);
        }
        ctx.restore();
      }
    }
  }

  BasketBounce.Renderer = Renderer;
})(window);
