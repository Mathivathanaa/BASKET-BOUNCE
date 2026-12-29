(function (global) {
  "use strict";

  const BasketBounce = (global.BasketBounce = global.BasketBounce || {});
  const CFG = BasketBounce.CONFIG;

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.dpr = 1;
      this.ballSprite = this.createBallSprite(128);
      this.resize();
    }

    /**
     * Builds a high-resolution pebbled leather basketball sprite on an offscreen canvas.
     * Rendered once at startup for crisp 60fps rotation without CORS restrictions.
     */
    createBallSprite(size) {
      const off = document.createElement("canvas");
      off.width = size;
      off.height = size;
      const c = off.getContext("2d");
      const cx = size * 0.5;
      const cy = size * 0.5;
      const r = size * 0.48;

      // Base warm burnt-orange leather tone (lighting overlay stays fixed in world space)
      const base = c.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
      base.addColorStop(0, "#ff8b2c");
      base.addColorStop(0.65, "#eb6110");
      base.addColorStop(1, "#be3d04");
      c.fillStyle = base;
      c.beginPath();
      c.arc(cx, cy, r, 0, Math.PI * 2);
      c.fill();

      c.save();
      c.beginPath();
      c.arc(cx, cy, r, 0, Math.PI * 2);
      c.clip();

      // Deterministic pebbled leather dimple texture
      for (let py = 6; py < size - 4; py += 6) {
        const shift = ((py / 6) % 2) * 3;
        for (let px = 4 + shift; px < size - 4; px += 6) {
          c.fillStyle = "rgba(70, 20, 2, 0.24)";
          c.beginPath();
          c.arc(px, py, 1.35, 0, Math.PI * 2);
          c.fill();

          c.fillStyle = "rgba(255, 214, 155, 0.16)";
          c.beginPath();
          c.arc(px - 0.6, py - 0.6, 0.65, 0, Math.PI * 2);
          c.fill();
        }
      }

      // Recessed inner seam lip highlights
      c.strokeStyle = "rgba(255, 198, 128, 0.28)";
      c.lineWidth = 6.2;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(cx, 0);
      c.lineTo(cx, size);
      c.moveTo(0, cy);
      c.lineTo(size, cy);
      c.stroke();

      c.beginPath();
      c.arc(cx - r * 0.78, cy, r * 0.72, -Math.PI * 0.48, Math.PI * 0.48);
      c.stroke();
      c.beginPath();
      c.arc(cx + r * 0.78, cy, r * 0.72, Math.PI * 0.52, Math.PI * 1.48);
      c.stroke();

      // Main dark rubber basketball channels
      c.strokeStyle = "#2b1106";
      c.lineWidth = 3.8;
      c.beginPath();
      c.moveTo(cx, 0);
      c.lineTo(cx, size);
      c.moveTo(0, cy);
      c.lineTo(size, cy);
      c.stroke();

      c.beginPath();
      c.arc(cx - r * 0.78, cy, r * 0.72, -Math.PI * 0.48, Math.PI * 0.48);
      c.stroke();
      c.beginPath();
      c.arc(cx + r * 0.78, cy, r * 0.72, Math.PI * 0.52, Math.PI * 1.48);
      c.stroke();

      c.restore();

      // Outer leather edge rim
      c.strokeStyle = "rgba(38, 13, 2, 0.72)";
      c.lineWidth = 2.6;
      c.beginPath();
      c.arc(cx, cy, r - 0.5, 0, Math.PI * 2);
      c.stroke();

      return off;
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

      const hoops = Array.isArray(state.hoops) ? state.hoops : [state.hoop];
      const netWaves = state.netWaves || {};
      const rimFlashes = state.rimFlashes || {};
      const scoreFlashes = state.scoreFlashes || {};
      const targetSide = state.player ? state.player.targetSide : "right";
      const inThreeZone =
        state.player &&
        state.player.x >= CFG.THREE_PT_LEFT_X &&
        state.player.x <= CFG.THREE_PT_RIGHT_X;

      this.drawBackground(ctx, state.time);
      this.drawCourt(ctx, state.ball, state.player, inThreeZone);
      this.drawWalls(ctx);

      // Static & moving rebound obstacles (angled deflectors, round bumpers, moving blockers)
      if (state.obstacles && state.obstacles.length) {
        this.drawObstacles(ctx, state.obstacles, state.obstacleFlashes || {}, state.time);
      }

      // Active shooting hazards (pulsing red danger bars)
      if (state.hazards && state.hazards.length) {
        this.drawHazards(ctx, state.hazards, state.time);
      }

      // Draw back layer of all hoops (backboards, stanchions, scoring zones, rear nets)
      for (let i = 0; i < hoops.length; i++) {
        const h = hoops[i];
        const wave = netWaves[h.side] || state.netWave || { phase: 0, amp: 0 };
        const rimFlash = rimFlashes[h.side] != null ? rimFlashes[h.side] : state.rimFlash || 0;
        const scoreFlash = scoreFlashes[h.side] || 0;
        const isTarget = h.side === targetSide;
        this.drawHoopBack(ctx, h, wave, rimFlash, scoreFlash, isTarget, inThreeZone, state.time);
      }

      // Aim guide & shadows
      this.drawBallShadow(ctx, state.ball);
      if (state.player) {
        this.drawPlayerShadow(ctx, state.player);
      }

      // Draw basketball player character behind/alongside ball
      if (state.player) {
        this.drawPlayer(ctx, state.player, state.ball.ready, state.aiming);
      }

      if ((state.aiming || state.charging) && state.aimData) {
        this.drawAimGuide(ctx, state.ball, state.aimData);
      }

      // Subtle launch-spot marker when ready
      if (state.ball.ready && !state.aiming && !state.charging && state.phase === "playing") {
        this.drawReadyPulse(ctx, state.ball, state.time);
      }

      // Motion trail & ball
      this.drawTrail(ctx, state.trail, state.streak);
      this.drawBall(ctx, state.ball, state.streak);

      // Keyboard shot power bar next to player while charging
      if (state.player && state.player.charging) {
        this.drawPowerMeter(ctx, state.player);
      }

      // Front half of rims and nets so ball passes INSIDE each hoop
      for (let i = 0; i < hoops.length; i++) {
        const h = hoops[i];
        const wave = netWaves[h.side] || state.netWave || { phase: 0, amp: 0 };
        const rimFlash = rimFlashes[h.side] != null ? rimFlashes[h.side] : state.rimFlash || 0;
        const scoreFlash = scoreFlashes[h.side] || 0;
        this.drawHoopFront(ctx, h, wave, rimFlash, scoreFlash);
      }

      // Particles, shockwave rings & floating callouts
      this.drawParticles(ctx, state.particles);
      if (state.rings && state.rings.length) {
        this.drawRings(ctx, state.rings);
      }
      this.drawCallouts(ctx, state.callouts);

      // Optional Level 1 two-step rebound tutorial guide or Level 2 dual target HUD
      if (state.phase === "playing" && state.levelNumber === 2 && state.level2Targets) {
        this.drawLevel2Guide(ctx, state.hoops, state.level2Targets, state.time);
      } else if (state.phase === "playing" && state.levelStep && state.levelStep <= 2) {
        this.drawLevelGuide(ctx, state.levelStep, state.hoop, state.obstacles, state.time);
      }

      // Optional live physics vector & collision debug overlay (toggle with P)
      if (state.debugPhysics) {
        this.drawPhysicsDebug(ctx, state.ball);
      }

      ctx.restore();
    }

    drawBackground(ctx, time) {
      const innerX = CFG.WALL_LEFT;
      const innerW = CFG.WALL_RIGHT - CFG.WALL_LEFT;

      // Upper gym back wall gradient (warm twilight arena)
      const upperWall = ctx.createLinearGradient(0, CFG.CEILING_Y, 0, 360);
      upperWall.addColorStop(0, "#121a35");
      upperWall.addColorStop(0.55, "#1f2b4d");
      upperWall.addColorStop(1, "#2a3556");
      ctx.fillStyle = upperWall;
      ctx.fillRect(innerX, CFG.CEILING_Y, innerW, 352);

      // Subtle architectural vertical wall panels on back wall
      ctx.strokeStyle = "rgba(255, 255, 255, 0.045)";
      ctx.lineWidth = 2;
      for (let x = innerX + 64; x < CFG.WALL_RIGHT; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, CFG.CEILING_Y);
        ctx.lineTo(x, 368);
        ctx.stroke();
      }

      // Clerestory gym windows letting warm sunset light in
      const winY = 66;
      const winH = 66;
      const winW = 104;
      const winStarts = [78, 224, 632, 778];
      winStarts.forEach(function (wx) {
        const sky = ctx.createLinearGradient(wx, winY, wx, winY + winH);
        sky.addColorStop(0, "rgba(255, 198, 128, 0.28)");
        sky.addColorStop(0.65, "rgba(255, 132, 72, 0.16)");
        sky.addColorStop(1, "rgba(110, 75, 120, 0.12)");
        ctx.fillStyle = sky;
        ctx.fillRect(wx, winY, winW, winH);

        // Window frame & mullions
        ctx.strokeStyle = "rgba(15, 22, 42, 0.72)";
        ctx.lineWidth = 3;
        ctx.strokeRect(wx, winY, winW, winH);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(wx + winW * 0.5, winY);
        ctx.lineTo(wx + winW * 0.5, winY + winH);
        ctx.moveTo(wx, winY + winH * 0.5);
        ctx.lineTo(wx + winW, winY + winH * 0.5);
        ctx.stroke();
      });

      // Overhead steel roof trusses / rafters
      ctx.strokeStyle = "rgba(10, 15, 30, 0.55)";
      ctx.lineWidth = 5;
      for (let x = innerX; x < CFG.WALL_RIGHT; x += 152) {
        ctx.beginPath();
        ctx.moveTo(x, CFG.CEILING_Y);
        ctx.lineTo(x + 76, 54);
        ctx.lineTo(x + 152, CFG.CEILING_Y);
        ctx.stroke();
      }

      // Arena spotlights & soft volumetric cones
      const fixtures = [190, 480, 770];
      fixtures.forEach(function (fx) {
        const cone = ctx.createLinearGradient(fx, CFG.CEILING_Y + 8, fx, 340);
        cone.addColorStop(0, "rgba(255, 228, 175, 0.12)");
        cone.addColorStop(1, "rgba(255, 228, 175, 0)");
        ctx.fillStyle = cone;
        ctx.beginPath();
        ctx.moveTo(fx - 20, CFG.CEILING_Y + 8);
        ctx.lineTo(fx + 20, CFG.CEILING_Y + 8);
        ctx.lineTo(fx + 148, 360);
        ctx.lineTo(fx - 148, 360);
        ctx.closePath();
        ctx.fill();

        // Fixture housing mounted below ceiling
        ctx.fillStyle = "#2b3556";
        ctx.fillRect(fx - 26, CFG.CEILING_Y, 52, 8);
        ctx.fillStyle = "#ffe8b6";
        ctx.fillRect(fx - 19, CFG.CEILING_Y + 8, 38, 3.5);
      });

      // Back wall mounted center scoreboard panel (decorative)
      const sbX = 404;
      const sbY = 66;
      const sbW = 152;
      const sbH = 54;
      ctx.fillStyle = "#0e1326";
      ctx.fillRect(sbX, sbY, sbW, sbH);
      ctx.strokeStyle = "rgba(255, 179, 71, 0.45)";
      ctx.lineWidth = 2;
      ctx.strokeRect(sbX, sbY, sbW, sbH);
      ctx.fillStyle = "rgba(255, 195, 110, 0.8)";
      ctx.font = "800 11px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("COURT 01", sbX + sbW * 0.5, sbY + 20);
      ctx.fillStyle = "rgba(255, 107, 53, 0.85)";
      ctx.font = "800 17px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText("ARENA", sbX + sbW * 0.5, sbY + 41);

      // Large subtle basketball emblem painted on the back wall
      ctx.save();
      ctx.translate(480, 250);
      ctx.strokeStyle = "rgba(255, 200, 130, 0.065)";
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, 86, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 42, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-86, 0);
      ctx.lineTo(86, 0);
      ctx.stroke();
      ctx.restore();

      // Lower gym wainscot / bleachers wall strip
      const wainscotY = 368;
      const wainscotH = CFG.FLOOR_Y - wainscotY;
      ctx.fillStyle = "#171f38";
      ctx.fillRect(innerX, wainscotY, innerW, wainscotH);

      // Warm accent horizontal trim stripe
      const pulse = 0.22 + 0.08 * Math.sin(time * 2.2);
      ctx.fillStyle = "rgba(255, 122, 24, " + pulse.toFixed(3) + ")";
      ctx.fillRect(innerX, wainscotY - 4, innerW, 4);
      ctx.fillStyle = "rgba(255, 232, 195, 0.16)";
      ctx.fillRect(innerX, wainscotY, innerW, 2);

      // Recessed bleacher tiers on lower back wall
      for (let row = 0; row < 4; row++) {
        const y = wainscotY + 14 + row * 32;
        ctx.fillStyle = row % 2 === 0 ? "rgba(255, 255, 255, 0.04)" : "rgba(0, 0, 0, 0.2)";
        ctx.fillRect(innerX + 12, y, innerW - 24, 20);
        ctx.fillStyle = "rgba(255, 205, 145, 0.05)";
        ctx.fillRect(innerX + 12, y, innerW - 24, 2);
      }

      // Baseboard trim meeting the court floor
      ctx.fillStyle = "#0e1324";
      ctx.fillRect(innerX, CFG.FLOOR_Y - 12, innerW, 12);
      ctx.fillStyle = "rgba(255, 179, 71, 0.28)";
      ctx.fillRect(innerX, CFG.FLOOR_Y - 12, innerW, 2);
    }

    drawCourt(ctx, ball, player, inThreeZone) {
      const floorY = CFG.FLOOR_Y;
      const floorH = CFG.HEIGHT - floorY;

      // Rich polished maple hardwood base
      const wood = ctx.createLinearGradient(0, floorY, 0, CFG.HEIGHT);
      wood.addColorStop(0, "#d78c43");
      wood.addColorStop(0.22, "#c2742f");
      wood.addColorStop(0.65, "#a65b22");
      wood.addColorStop(1, "#7b3f15");
      ctx.fillStyle = wood;
      ctx.fillRect(CFG.WALL_LEFT, floorY, CFG.WALL_RIGHT - CFG.WALL_LEFT, floorH);

      // Staggered wood plank seams with subtle tone variations
      const plankRows = 5;
      const rowH = floorH / plankRows;
      for (let r = 0; r < plankRows; r++) {
        const y = floorY + r * rowH;
        const offset = (r % 2) * 44;

        // Alternate subtle plank brightness
        for (let x = CFG.WALL_LEFT - 44; x < CFG.WALL_RIGHT; x += 88) {
          const px = Math.max(CFG.WALL_LEFT, x + offset);
          const pw = Math.min(CFG.WALL_RIGHT, x + offset + 88) - px;
          if (pw <= 0) continue;

          const tone = ((r * 7 + Math.round(x / 88) * 3) % 4) * 0.025;
          ctx.fillStyle =
            tone > 0.04
              ? "rgba(255, 224, 178, " + (tone - 0.02).toFixed(3) + ")"
              : "rgba(58, 26, 6, " + (0.04 + tone).toFixed(3) + ")";
          ctx.fillRect(px, y, pw, rowH);

          // Vertical plank butt joint
          ctx.strokeStyle = "rgba(65, 28, 6, 0.28)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(px, y);
          ctx.lineTo(px, y + rowH);
          ctx.stroke();
        }

        // Horizontal plank line
        ctx.strokeStyle = "rgba(65, 28, 6, 0.3)";
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(CFG.WALL_LEFT, y);
        ctx.lineTo(CFG.WALL_RIGHT, y);
        ctx.stroke();
      }

      // Glossy court sheen reflection from overhead lights
      const sheen = ctx.createLinearGradient(0, floorY, 0, floorY + 34);
      sheen.addColorStop(0, "rgba(255, 238, 204, 0.24)");
      sheen.addColorStop(1, "rgba(255, 238, 204, 0)");
      ctx.fillStyle = sheen;
      ctx.fillRect(CFG.WALL_LEFT, floorY, CFG.WALL_RIGHT - CFG.WALL_LEFT, 34);

      // Painted scoring zones: Left & Right 2PT paint areas
      const leftPaintX = CFG.WALL_LEFT + 12;
      const rightPaintX = CFG.WALL_RIGHT - 12 - CFG.PAINT_WIDTH;
      ctx.fillStyle = "rgba(204, 62, 18, 0.48)";
      ctx.fillRect(leftPaintX, floorY + 3, CFG.PAINT_WIDTH, 44);
      ctx.fillRect(rightPaintX, floorY + 3, CFG.PAINT_WIDTH, 44);
      ctx.strokeStyle = "rgba(255, 248, 234, 0.85)";
      ctx.lineWidth = 3;
      ctx.strokeRect(leftPaintX, floorY + 3, CFG.PAINT_WIDTH, 44);
      ctx.strokeRect(rightPaintX, floorY + 3, CFG.PAINT_WIDTH, 44);

      // Center 3PT long-range scoring zone strip
      const tLeft = CFG.THREE_PT_LEFT_X;
      const tRight = CFG.THREE_PT_RIGHT_X;
      ctx.fillStyle = inThreeZone
        ? "rgba(255, 198, 70, 0.38)"
        : "rgba(30, 58, 110, 0.36)";
      ctx.fillRect(tLeft, floorY + 3, tRight - tLeft, 44);
      ctx.strokeStyle = inThreeZone
        ? "rgba(255, 230, 130, 0.95)"
        : "rgba(255, 224, 155, 0.65)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(tLeft, floorY + 3);
      ctx.lineTo(tLeft, floorY + 47);
      ctx.moveTo(tRight, floorY + 3);
      ctx.lineTo(tRight, floorY + 47);
      ctx.stroke();

      // Scoring zone labels painted directly into the hardwood floor
      ctx.save();
      ctx.font = "900 13px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(255, 248, 232, 0.82)";
      ctx.fillText("2PT ZONE", leftPaintX + CFG.PAINT_WIDTH * 0.5, floorY + 26);
      ctx.fillText("2PT ZONE", rightPaintX + CFG.PAINT_WIDTH * 0.5, floorY + 26);
      ctx.fillStyle = inThreeZone ? "#fff6cc" : "rgba(255, 226, 155, 0.9)";
      ctx.fillText("3PT BONUS ZONE", (tLeft + tRight) * 0.5, floorY + 26);
      ctx.restore();

      // Crisp white top baseline / court edge line
      ctx.fillStyle = "rgba(255, 248, 232, 0.92)";
      ctx.fillRect(CFG.WALL_LEFT, floorY, CFG.WALL_RIGHT - CFG.WALL_LEFT, 4);

      // Center court line tick
      ctx.fillStyle = "rgba(255, 248, 232, 0.72)";
      ctx.fillRect(478, floorY, 4, 10);

      // Subtle painted center-court ellipse around 3PT label
      ctx.strokeStyle = "rgba(255, 248, 232, 0.35)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(480, floorY + 26, 74, 14, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Floor front-edge trim (bottom border)
      ctx.fillStyle = "#3a1e0b";
      ctx.fillRect(0, CFG.HEIGHT - 12, CFG.WIDTH, 12);
      ctx.fillStyle = "rgba(255, 195, 125, 0.2)";
      ctx.fillRect(0, CFG.HEIGHT - 12, CFG.WIDTH, 2);

      // Soft ambient light reflection of ball near floor
      const dist = Math.max(0, floorY - (ball.y + ball.r));
      if (dist < 190) {
        const alpha = (1 - dist / 190) * 0.22;
        const refl = ctx.createRadialGradient(
          ball.x,
          floorY + 18,
          4,
          ball.x,
          floorY + 18,
          52
        );
        refl.addColorStop(0, "rgba(255, 165, 75, " + alpha.toFixed(3) + ")");
        refl.addColorStop(1, "rgba(255, 165, 75, 0)");
        ctx.fillStyle = refl;
        ctx.fillRect(ball.x - 56, floorY, 112, 38);
      }
    }

    drawWalls(ctx) {
      // Top ceiling structural beam
      const ceilGrad = ctx.createLinearGradient(0, 0, 0, CFG.CEILING_Y);
      ceilGrad.addColorStop(0, "#0b0f1e");
      ceilGrad.addColorStop(1, "#1e2744");
      ctx.fillStyle = ceilGrad;
      ctx.fillRect(0, 0, CFG.WIDTH, CFG.CEILING_Y);
      ctx.fillStyle = "rgba(255, 200, 130, 0.22)";
      ctx.fillRect(CFG.WALL_LEFT, CFG.CEILING_Y - 2, CFG.WALL_RIGHT - CFG.WALL_LEFT, 2);

      // Left solid gym wall + protective padding strip
      const leftGrad = ctx.createLinearGradient(0, 0, CFG.WALL_LEFT, 0);
      leftGrad.addColorStop(0, "#0a0e1c");
      leftGrad.addColorStop(0.7, "#1a233d");
      leftGrad.addColorStop(1, "#2d3a5e");
      ctx.fillStyle = leftGrad;
      ctx.fillRect(0, 0, CFG.WALL_LEFT, CFG.HEIGHT - 12);

      // Right solid gym wall + protective padding strip
      const rightGrad = ctx.createLinearGradient(CFG.WALL_RIGHT, 0, CFG.WIDTH, 0);
      rightGrad.addColorStop(0, "#2d3a5e");
      rightGrad.addColorStop(0.3, "#1a233d");
      rightGrad.addColorStop(1, "#0a0e1c");
      ctx.fillStyle = rightGrad;
      ctx.fillRect(CFG.WALL_RIGHT, 0, CFG.WIDTH - CFG.WALL_RIGHT, CFG.HEIGHT - 12);

      // Segmented orange-navy wall pads near player/hoop bounce height
      const padTop = 300;
      const padBottom = CFG.FLOOR_Y;
      const padCount = 4;
      const padH = (padBottom - padTop) / padCount;
      for (let i = 0; i < padCount; i++) {
        const y = padTop + i * padH;
        const padColor = i % 2 === 0 ? "#c84b18" : "#223156";
        // Left pad
        ctx.fillStyle = padColor;
        ctx.fillRect(4, y + 2, CFG.WALL_LEFT - 6, padH - 4);
        // Right pad
        ctx.fillRect(CFG.WALL_RIGHT + 2, y + 2, CFG.WIDTH - CFG.WALL_RIGHT - 6, padH - 4);
      }

      // Crisp inner wall edge highlights showing bounce boundary
      ctx.fillStyle = "rgba(255, 214, 158, 0.35)";
      ctx.fillRect(CFG.WALL_LEFT - 2, CFG.CEILING_Y, 2, CFG.FLOOR_Y - CFG.CEILING_Y);
      ctx.fillRect(CFG.WALL_RIGHT, CFG.CEILING_Y, 2, CFG.FLOOR_Y - CFG.CEILING_Y);
    }

    drawObstacles(ctx, obstacles, flashes, time) {
      for (let i = 0; i < obstacles.length; i++) {
        const obs = obstacles[i];
        const flash = flashes[obs.id] || 0;
        const glow = flash > 0 ? Math.min(1, flash / 0.28) : 0;

        ctx.save();
        ctx.translate(obs.x, obs.y);

        if (obs.type === "bumper") {
          // Subtle pulsing halo around round rebound bumper
          const pulse = 0.14 + 0.06 * Math.sin((time || 0) * 3.5 + i);
          ctx.fillStyle =
            glow > 0
              ? "rgba(80, 240, 255, " + (0.25 + glow * 0.4).toFixed(3) + ")"
              : "rgba(69, 200, 255, " + pulse.toFixed(3) + ")";
          ctx.beginPath();
          ctx.arc(0, 0, obs.r + 7 + glow * 6, 0, Math.PI * 2);
          ctx.fill();

          // Outer rubber bumper ring
          const ringGrad = ctx.createRadialGradient(-obs.r * 0.3, -obs.r * 0.3, 2, 0, 0, obs.r);
          ringGrad.addColorStop(0, glow > 0 ? "#c8fbff" : "#56d6ff");
          ringGrad.addColorStop(0.55, glow > 0 ? "#24d3ee" : "#1c80b8");
          ringGrad.addColorStop(1, "#103252");
          ctx.fillStyle = ringGrad;
          ctx.strokeStyle = glow > 0 ? "#ffffff" : "#98ecff";
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.arc(0, 0, obs.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Inner recessed concentric chevron ring
          ctx.strokeStyle = "rgba(11, 24, 42, 0.72)";
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(0, 0, obs.r * 0.56, 0, Math.PI * 2);
          ctx.stroke();

          // Center rebound cap
          ctx.fillStyle = glow > 0 ? "#ffe066" : "#ff8c28";
          ctx.beginPath();
          ctx.arc(0, 0, obs.r * 0.3, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Angled rectangular rebound deflector panel
          ctx.rotate(obs.angle || 0);
          const hw = obs.w * 0.5;
          const hh = obs.h * 0.5;

          // Subtle mounting bolt glow
          if (glow > 0) {
            ctx.shadowColor = "#4ce8ff";
            ctx.shadowBlur = 16 * glow;
          }

          // Steel frame body
          const panelGrad = ctx.createLinearGradient(0, -hh, 0, hh);
          panelGrad.addColorStop(0, glow > 0 ? "#b8f7ff" : "#44c2e8");
          panelGrad.addColorStop(0.42, "#1c3658");
          panelGrad.addColorStop(1, glow > 0 ? "#7fefff" : "#ff8c28");
          ctx.fillStyle = panelGrad;
          ctx.strokeStyle = glow > 0 ? "#ffffff" : "#111a2e";
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.roundRect(-hw, -hh, obs.w, obs.h, 6);
          ctx.fill();
          ctx.stroke();

          ctx.shadowBlur = 0;

          // Directional hazard / rebound stripes along panel center
          ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
          for (let sx = -hw + 14; sx < hw - 12; sx += 18) {
            ctx.fillRect(sx, -2.5, 9, 5);
          }

          // Corner mounting bolts
          ctx.fillStyle = "#dbeafe";
          [-hw + 8, hw - 8].forEach(function (bx) {
            ctx.beginPath();
            ctx.arc(bx, 0, 2.6, 0, Math.PI * 2);
            ctx.fill();
          });
        }

        ctx.restore();
      }
    }

    drawHoopBack(ctx, hoop, netWave, rimFlash, scoreFlash, isTarget, inThreeZone, time) {
      const board = hoop.board;
      const isLeft = hoop.side === "left";
      const armY = hoop.rimY - 12;

      // Support stanchion arm anchored to nearest side wall
      const armX = isLeft ? CFG.WALL_LEFT - 6 : board.x + board.w;
      const armW = isLeft ? board.x - (CFG.WALL_LEFT - 6) : CFG.WALL_RIGHT - (board.x + board.w) + 6;
      ctx.fillStyle = "#262f47";
      ctx.fillRect(armX, armY, armW, 18);
      ctx.fillStyle = "#3a4666";
      ctx.fillRect(armX, armY + 2, armW, 5);

      // Angled steel support brace
      ctx.strokeStyle = "#20283d";
      ctx.lineWidth = 8;
      ctx.beginPath();
      if (isLeft) {
        ctx.moveTo(board.x - 6, board.y + 34);
        ctx.lineTo(CFG.WALL_LEFT + 4, armY + 4);
      } else {
        ctx.moveTo(board.x + board.w + 8, board.y + 34);
        ctx.lineTo(CFG.WALL_RIGHT - 4, armY + 4);
      }
      ctx.stroke();

      // Backboard vertical glass panel
      const glassGrad = ctx.createLinearGradient(board.x, board.y, board.x + board.w, board.bottom);
      glassGrad.addColorStop(0, "#eef5ff");
      glassGrad.addColorStop(0.5, "#d8e6f8");
      glassGrad.addColorStop(1, "#b8cbe6");
      ctx.fillStyle = glassGrad;
      ctx.fillRect(board.x, board.y, board.w, board.h);

      // Backboard outer trim (glows warm on active target or green on score)
      ctx.strokeStyle = scoreFlash > 0 ? "#39d98a" : isTarget ? "#ffbe5c" : "#1b243b";
      ctx.lineWidth = scoreFlash > 0 || isTarget ? 3 : 2.5;
      ctx.strokeRect(board.x, board.y, board.w, board.h);

      // Orange shooter's square marker on court-facing face of backboard
      ctx.fillStyle = "#ff5b1f";
      if (isLeft) {
        ctx.fillRect(board.x + board.w - 4, hoop.rimY - 40, 4, 38);
      } else {
        ctx.fillRect(board.x, hoop.rimY - 40, 4, 38);
      }

      // Rim mounting bracket connecting rim to backboard
      ctx.fillStyle = "#b93300";
      if (isLeft) {
        ctx.fillRect(board.x + board.w - 2, hoop.rimY - 5, CFG.BOARD_OFFSET_X + 4, 10);
      } else {
        ctx.fillRect(hoop.rimRightX - 2, hoop.rimY - 5, CFG.BOARD_OFFSET_X + 4, 10);
      }

      // Glowing rim scoring zone band & value indicator
      const zone = hoop.scoringZone;
      const pulse = 0.2 + 0.1 * Math.sin((time || 0) * 4.5);
      ctx.save();
      if (scoreFlash > 0) {
        ctx.fillStyle = "rgba(57, 217, 138, 0.45)";
        ctx.strokeStyle = "#39d98a";
      } else if (isTarget) {
        ctx.fillStyle = inThreeZone
          ? "rgba(255, 214, 70, " + (pulse + 0.08).toFixed(3) + ")"
          : "rgba(255, 165, 50, " + pulse.toFixed(3) + ")";
        ctx.strokeStyle = inThreeZone ? "rgba(255, 232, 128, 0.9)" : "rgba(255, 192, 92, 0.72)";
      } else {
        ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
        ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
      }
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 4]);
      ctx.fillRect(zone.x, zone.y, zone.w, zone.h);
      ctx.strokeRect(zone.x, zone.y, zone.w, zone.h);
      ctx.restore();

      // Compact floating zone tag above target hoop
      if (isTarget || scoreFlash > 0) {
        const tagText = scoreFlash > 0 ? "SCORE!" : inThreeZone ? "+3 ZONE" : "+2 ZONE";
        const tagY = hoop.rimY - 26;
        ctx.save();
        ctx.font = "800 11px 'Segoe UI', system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const tw = ctx.measureText(tagText).width + 14;
        ctx.fillStyle = scoreFlash > 0 ? "rgba(20, 120, 72, 0.9)" : "rgba(14, 20, 38, 0.82)";
        ctx.strokeStyle = scoreFlash > 0 ? "#5ef0aa" : inThreeZone ? "#ffe066" : "#ffb347";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(hoop.centerX - tw * 0.5, tagY - 9, tw, 18, 9);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = scoreFlash > 0 ? "#e8fff3" : inThreeZone ? "#fff2a8" : "#ffd694";
        ctx.fillText(tagText, hoop.centerX, tagY + 0.5);
        ctx.restore();
      }

      // Rear net mesh strands
      this.drawNetLayer(ctx, hoop, netWave, "back");

      // Back rim lip shadow/ellipse
      ctx.strokeStyle = scoreFlash > 0 ? "#39d98a" : rimFlash > 0 ? "#ffd166" : "#d93d0b";
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(hoop.rimLeftX, hoop.rimY);
      ctx.lineTo(hoop.rimRightX, hoop.rimY);
      ctx.stroke();
    }

    drawHoopFront(ctx, hoop, netWave, rimFlash, scoreFlash) {
      // Front net strands
      this.drawNetLayer(ctx, hoop, netWave, "front");

      // Front rim bar
      const rimColor = scoreFlash > 0 ? "#4bf0a4" : rimFlash > 0 ? "#ffe066" : "#ff5a1f";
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
        ctx.fillStyle = scoreFlash > 0 ? "#b8ffdb" : rimFlash > 0 ? "#fff3b0" : "#ff7338";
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

    drawPlayerShadow(ctx, player) {
      const height = Math.max(0, CFG.FLOOR_Y - player.y);
      const factor = Math.max(0.35, 1 - height / 260);
      ctx.fillStyle = "rgba(24, 10, 0, " + (0.42 * factor).toFixed(3) + ")";
      ctx.beginPath();
      ctx.ellipse(player.x, CFG.FLOOR_Y + 4, 28 * factor, 7 * factor + 1.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    drawPlayer(ctx, player, hasBall, isAiming) {
      const facing = player.facing || 1;
      const runSpeed = Math.min(1, Math.abs(player.vx) / CFG.PLAYER_SPEED);
      const swing = Math.sin(player.runCycle) * runSpeed;
      const airPose = !player.grounded;
      const shooting = player.charging || isAiming || player.shootPoseTimer > 0;
      const followThrough = player.shootPoseTimer > 0;

      ctx.save();
      ctx.translate(player.x, player.y);
      ctx.scale(facing, 1);

      // Subtle lean while running or shooting
      const lean = airPose ? 0.08 : runSpeed * 0.07 + (followThrough ? 0.06 : 0);
      ctx.rotate(lean);

      // Subtle squash/stretch anchored at feet
      const scaleY = player.squash;
      const scaleX = 1 / Math.sqrt(scaleY);
      ctx.scale(scaleX, scaleY);

      const skin = "#c8875b";
      const skinDark = "#9f623a";
      const jerseyMain = "#1e3a6e";
      const jerseyAccent = "#ff7a18";
      const shortsColor = "#162a52";

      function drawLeg(hipX, angle, isBack) {
        ctx.save();
        ctx.translate(hipX, -38);
        ctx.rotate(angle);

        // Thigh / upper leg
        ctx.fillStyle = isBack ? skinDark : skin;
        ctx.fillRect(-6, 0, 12, 20);

        // Calf + sock
        ctx.fillStyle = isBack ? "#d7dce6" : "#f5f7fb";
        ctx.fillRect(-5.5, 19, 11, 12);

        // High-top sneaker
        ctx.fillStyle = isBack ? "#b64010" : "#ff6a1a";
        ctx.beginPath();
        ctx.moveTo(-7, 29);
        ctx.lineTo(13, 29);
        ctx.quadraticCurveTo(17, 29, 17, 34);
        ctx.lineTo(17, 37);
        ctx.lineTo(-8, 37);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "#161925";
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // White sneaker sole
        ctx.fillStyle = "#f4f6fa";
        ctx.fillRect(-8, 35, 25, 3);
        ctx.restore();
      }

      const backLegAngle = airPose ? 0.34 : -swing * 0.58;
      const frontLegAngle = airPose ? -0.26 : swing * 0.58;

      // Back leg
      drawLeg(-6, backLegAngle, true);

      // Back arm
      ctx.save();
      ctx.translate(-8, -73);
      const backArmAngle = shooting ? -2.35 : 0.35 + swing * 0.55;
      ctx.rotate(backArmAngle);
      ctx.fillStyle = skinDark;
      ctx.fillRect(-4.5, 0, 9, 26);
      ctx.restore();

      // Front leg
      drawLeg(6, frontLegAngle, false);

      // Basketball shorts
      ctx.fillStyle = shortsColor;
      ctx.strokeStyle = "#0e1526";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-16, -48);
      ctx.lineTo(16, -48);
      ctx.lineTo(19, -28);
      ctx.lineTo(2, -28);
      ctx.lineTo(0, -37);
      ctx.lineTo(-2, -28);
      ctx.lineTo(-19, -28);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Orange stripe down side of shorts
      ctx.fillStyle = jerseyAccent;
      ctx.fillRect(10, -47, 4, 18);

      // Torso / Jersey
      ctx.fillStyle = jerseyMain;
      ctx.strokeStyle = "#0e1526";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-16, -80, 32, 34, 6);
      ctx.fill();
      ctx.stroke();

      // Orange collar & side jersey trim
      ctx.fillStyle = jerseyAccent;
      ctx.fillRect(-15, -80, 30, 5);
      ctx.fillRect(-15, -51, 30, 3.5);
      ctx.fillRect(11, -76, 4, 26);

      // Jersey number (kept legible even when flipped)
      ctx.save();
      ctx.translate(-1, -62);
      if (facing < 0) ctx.scale(-1, 1);
      ctx.fillStyle = "#ffffff";
      ctx.font = "900 17px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(player.jerseyNumber, 0, 0);
      ctx.restore();

      // Head
      ctx.fillStyle = skin;
      ctx.strokeStyle = "#161925";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(1, -93, 14.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Short dark hair cap
      ctx.fillStyle = "#1b1d26";
      ctx.beginPath();
      ctx.arc(0, -96, 14.8, Math.PI * 0.98, Math.PI * 2.02);
      ctx.lineTo(13, -97);
      ctx.lineTo(-14, -97);
      ctx.closePath();
      ctx.fill();

      // Sport headband
      ctx.fillStyle = jerseyAccent;
      ctx.fillRect(-13.5, -100, 28, 5.5);
      ctx.fillStyle = "#fff5e4";
      ctx.fillRect(-13.5, -98, 28, 1.5);

      // Eye + determined brow facing hoop/movement
      ctx.fillStyle = "#141418";
      ctx.beginPath();
      ctx.arc(8, -91, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(8.7, -91.7, 0.8, 0, Math.PI * 2);
      ctx.fill();

      // Slight smile
      ctx.strokeStyle = "#5a2f16";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(7, -86, 3.6, 0.15, Math.PI * 0.6);
      ctx.stroke();

      // Front arm (dribbling, charging jump shot, or follow-through)
      ctx.save();
      ctx.translate(9, -73);
      let frontArmAngle = -0.35 - swing * 0.5;
      if (shooting) {
        frontArmAngle = followThrough ? -2.25 : -2.65;
      } else if (hasBall) {
        const dribbleLift = Math.abs(Math.sin(player.dribblePhase));
        frontArmAngle = -0.68 + (1 - dribbleLift) * 0.45;
      }
      ctx.rotate(frontArmAngle);
      ctx.fillStyle = skin;
      ctx.strokeStyle = "#161925";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-4.5, 0, 9.5, 28, 4.5);
      ctx.fill();
      ctx.stroke();

      // Orange wristband
      ctx.fillStyle = jerseyAccent;
      ctx.fillRect(-4.5, 18, 9.5, 4);

      // Hand
      ctx.fillStyle = skin;
      ctx.beginPath();
      ctx.arc(0.5, 28, 4.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.restore();
    }

    drawPowerMeter(ctx, player) {
      const barW = 10;
      const barH = 74;
      const x = player.x - 44;
      const y = player.y - 102;
      const p = player.shootPower;

      ctx.save();
      // Background capsule
      ctx.fillStyle = "rgba(10, 15, 32, 0.78)";
      ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x, y, barW, barH, 5);
      ctx.fill();
      ctx.stroke();

      // Fill gradient based on closeness to 0.72 sweet spot
      const dist = Math.abs(p - 0.72);
      const fillColor = dist < 0.08 ? "#39d98a" : dist < 0.18 ? "#ffd166" : "#ff6b35";
      const fillH = Math.max(4, (barH - 4) * p);
      ctx.fillStyle = fillColor;
      ctx.beginPath();
      ctx.roundRect(x + 2, y + barH - 2 - fillH, barW - 4, fillH, 3);
      ctx.fill();

      // Sweet-spot tick at 72%
      const sweetY = y + barH - 2 - (barH - 4) * 0.72;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(x - 3, sweetY - 1.5, barW + 6, 3);

      // Live power percentage label above meter
      const pct = Math.round(p * 100) + "%";
      ctx.font = "800 11px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(10, 14, 28, 0.9)";
      ctx.strokeText(pct, x + barW * 0.5, y - 4);
      ctx.fillStyle = dist < 0.08 ? "#5ef0aa" : "#ffe08a";
      ctx.fillText(pct, x + barW * 0.5, y - 4);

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

      // Pull-back elastic line only when dragging with mouse/touch
      if (aimData.pullX != null && aimData.pullY != null) {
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

        // Compact power percentage badge near drag handle
        const pctText = Math.round(powerRatio * 100) + "%";
        ctx.save();
        ctx.font = "800 11px 'Segoe UI', system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const badgeX = aimData.pullX;
        const badgeY = aimData.pullY + 20;
        ctx.fillStyle = "rgba(11, 16, 33, 0.84)";
        ctx.strokeStyle = powerRatio > 0.85 ? "#ff7846" : "#ffc86b";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(badgeX - 18, badgeY - 9, 36, 18, 9);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#fff5df";
        ctx.fillText(pctText, badgeX, badgeY + 0.5);
        ctx.restore();
      }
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

      // Directional squash & stretch along collision normal on impact
      const sq = ball.squash != null ? ball.squash : 0;
      if (sq > 0.005) {
        ctx.rotate(ball.squashAngle || 0);
        const sx = 1 - sq;
        const sy = 1 / Math.sqrt(Math.max(0.55, sx));
        ctx.scale(sx, sy);
        ctx.rotate(-(ball.squashAngle || 0));
      }

      // Rotate the pebbled leather sprite according to spin angle
      const spriteSize = (ball.r / 0.48);
      ctx.save();
      ctx.rotate(ball.angle);
      if (this.ballSprite) {
        ctx.drawImage(
          this.ballSprite,
          -spriteSize * 0.5,
          -spriteSize * 0.5,
          spriteSize,
          spriteSize
        );
      } else {
        ctx.fillStyle = "#f26b16";
        ctx.beginPath();
        ctx.arc(0, 0, ball.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Fixed world-space overhead spotlight sheen & bottom shadow (stays stationary as seams spin)
      const light = ctx.createRadialGradient(
        -ball.r * 0.34,
        -ball.r * 0.36,
        ball.r * 0.08,
        0,
        0,
        ball.r
      );
      light.addColorStop(0, "rgba(255, 240, 200, 0.46)");
      light.addColorStop(0.32, "rgba(255, 205, 140, 0.08)");
      light.addColorStop(0.76, "rgba(0, 0, 0, 0.06)");
      light.addColorStop(1, "rgba(38, 12, 0, 0.5)");

      ctx.fillStyle = light;
      ctx.beginPath();
      ctx.arc(0, 0, ball.r, 0, Math.PI * 2);
      ctx.fill();

      // Subtle warm bounce-light reflection on lower edge near court floor
      const floorDist = Math.max(0, CFG.FLOOR_Y - (ball.y + ball.r));
      if (floorDist < 120) {
        const bounceAlpha = (1 - floorDist / 120) * 0.24;
        const rimGlow = ctx.createRadialGradient(0, ball.r * 0.72, 2, 0, ball.r * 0.65, ball.r * 0.9);
        rimGlow.addColorStop(0, "rgba(255, 198, 120, " + bounceAlpha.toFixed(3) + ")");
        rimGlow.addColorStop(1, "rgba(255, 198, 120, 0)");
        ctx.fillStyle = rimGlow;
        ctx.beginPath();
        ctx.arc(0, 0, ball.r, 0, Math.PI * 2);
        ctx.fill();
      }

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

    drawRings(ctx, rings) {
      for (let i = 0; i < rings.length; i++) {
        const rg = rings[i];
        const alpha = Math.max(0, rg.life / rg.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha * 0.85;
        ctx.strokeStyle = rg.color;
        ctx.lineWidth = 1.5 + alpha * 3;
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2);
        ctx.stroke();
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

    drawHazards(ctx, hazards, time) {
      const pulse = 0.65 + 0.35 * Math.sin((time || 0) * 7.5);
      for (let i = 0; i < hazards.length; i++) {
        const hz = hazards[i];
        const hw = hz.w * 0.5;
        const hh = hz.h * 0.5;

        ctx.save();
        ctx.translate(hz.x, hz.y);

        // Subtle danger halo
        ctx.fillStyle = "rgba(255, 62, 76, " + (0.2 + pulse * 0.22).toFixed(3) + ")";
        ctx.beginPath();
        ctx.roundRect(-hw - 6, -hh - 6, hz.w + 12, hz.h + 12, 9);
        ctx.fill();

        // Main hazard bar
        ctx.fillStyle = "#c91e34";
        ctx.strokeStyle = "#ff8594";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-hw, -hh, hz.w, hz.h, 5);
        ctx.fill();
        ctx.stroke();

        // Diagonal warning stripes
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(-hw + 2, -hh + 2, hz.w - 4, hz.h - 4, 4);
        ctx.clip();
        ctx.fillStyle = "rgba(255, 224, 130, 0.42)";
        for (let sx = -hw - 12; sx < hw + 12; sx += 16) {
          ctx.beginPath();
          ctx.moveTo(sx, -hh);
          ctx.lineTo(sx + 7, -hh);
          ctx.lineTo(sx + 2, hh);
          ctx.lineTo(sx - 5, hh);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();

        // Compact X label in center
        ctx.fillStyle = "#ffffff";
        ctx.font = "900 10px 'Segoe UI', system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("HAZARD", 0, 0.5);

        ctx.restore();
      }
    }

    drawLevel2Guide(ctx, hoops, targets, time) {
      const pulse = 0.55 + 0.45 * Math.sin((time || 0) * 5);
      const leftDone = !!targets.left;
      const rightDone = !!targets.right;
      const bothDone = leftDone && rightDone;

      ctx.save();
      // Top-center compact Level 2 dual-target banner
      const pillW = 368;
      const pillH = 44;
      const px = (CFG.WIDTH - pillW) * 0.5;
      const py = 104;

      ctx.fillStyle = "rgba(10, 16, 34, 0.86)";
      ctx.strokeStyle = bothDone ? "rgba(57, 217, 138, 0.9)" : "rgba(92, 242, 255, 0.8)";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(px, py, pillW, pillH, 12);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "900 11px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = bothDone ? "#5ef0aa" : "#70f2ff";
      ctx.fillText("LEVEL 2 · DUAL REBOUND TARGETS", CFG.WIDTH * 0.5, py + 15);

      ctx.font = "700 12px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = "rgba(245, 248, 255, 0.94)";
      const leftMark = leftDone ? "\u2713 LEFT" : "\u25CB LEFT";
      const rightMark = rightDone ? "\u2713 RIGHT" : "\u25CB RIGHT";
      ctx.fillText(leftMark + "    \u2022    " + rightMark + "  (Rebound shots)", CFG.WIDTH * 0.5, py + 31);

      // Highlight both hoops simultaneously as active rebound targets
      if (Array.isArray(hoops)) {
        for (let i = 0; i < hoops.length; i++) {
          const h = hoops[i];
          const done = h.side === "left" ? leftDone : rightDone;
          ctx.strokeStyle = done
            ? "rgba(57, 217, 138, 0.95)"
            : "rgba(92, 242, 255, " + pulse.toFixed(3) + ")";
          ctx.lineWidth = done ? 3 : 2.6;
          ctx.setLineDash(done ? [] : [6, 4]);
          ctx.strokeRect(h.rimLeftX - 8, h.rimY - 14, CFG.RIM_WIDTH + 16, 36);
        }
      }

      ctx.restore();
    }

    drawLevelGuide(ctx, step, hoop, obstacles, time) {
      const cfg = CFG.LEVEL_1 && CFG.LEVEL_1.steps[step - 1];
      if (!cfg) return;

      const pulse = 0.55 + 0.45 * Math.sin((time || 0) * 5);

      ctx.save();
      // Top-center compact step badge
      const pillW = 340;
      const pillH = 44;
      const px = (CFG.WIDTH - pillW) * 0.5;
      const py = 104;

      ctx.fillStyle = "rgba(10, 16, 34, 0.84)";
      ctx.strokeStyle = step === 1 ? "rgba(255, 190, 92, 0.8)" : "rgba(92, 242, 255, 0.8)";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(px, py, pillW, pillH, 12);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "900 11px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = step === 1 ? "#ffd080" : "#70f2ff";
      ctx.fillText(cfg.title, CFG.WIDTH * 0.5, py + 15);

      ctx.font = "600 12px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = "rgba(245, 248, 255, 0.9)";
      ctx.fillText(cfg.hint, CFG.WIDTH * 0.5, py + 31);

      // Step 1: highlight active backboard rebound square & short arrow into hoop
      if (step === 1 && hoop) {
        const isLeft = hoop.side === "left";
        const sqX = isLeft ? hoop.board.x + hoop.board.w - 4 : hoop.board.x;
        const sqY = hoop.rimY - 40;
        ctx.strokeStyle = "rgba(255, 210, 100, " + pulse.toFixed(3) + ")";
        ctx.lineWidth = 3;
        ctx.strokeRect(sqX - 6, sqY - 6, 16, 50);

        // Dashed rebound arrow from square down into rim center
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(sqX + (isLeft ? 8 : -4), sqY + 19);
        ctx.lineTo(hoop.centerX, hoop.rimY - 4);
        ctx.stroke();
      }

      // Step 2: highlight rebound obstacles (top_center panel & bumper on target side)
      if (step === 2 && obstacles) {
        ctx.strokeStyle = "rgba(92, 242, 255, " + pulse.toFixed(3) + ")";
        ctx.lineWidth = 2.6;
        ctx.setLineDash([6, 4]);
        const targetBumperId = hoop && hoop.side === "left" ? "bumper_left" : "bumper_right";
        for (let i = 0; i < obstacles.length; i++) {
          const obs = obstacles[i];
          if (obs.id === "top_center") {
            ctx.strokeRect(obs.x - obs.w * 0.5 - 6, obs.y - obs.h * 0.5 - 6, obs.w + 12, obs.h + 12);
          } else if (obs.id === targetBumperId) {
            ctx.beginPath();
            ctx.arc(obs.x, obs.y, obs.r + 10, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      }

      ctx.restore();
    }

    drawPhysicsDebug(ctx, ball) {
      function drawArrow(x1, y1, dx, dy, color) {
        const len = Math.hypot(dx, dy);
        if (len < 6) return;
        const x2 = x1 + dx;
        const y2 = y1 + dy;
        const ang = Math.atan2(dy, dx);
        ctx.save();
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - 9 * Math.cos(ang - 0.45), y2 - 9 * Math.sin(ang - 0.45));
        ctx.lineTo(x2 - 9 * Math.cos(ang + 0.45), y2 - 9 * Math.sin(ang + 0.45));
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Gravity vector (downward red)
      drawArrow(ball.x, ball.y, 0, 52, "#ff6b78");
      // Velocity vector (cyan)
      drawArrow(ball.x, ball.y, ball.vx * 0.085, ball.vy * 0.085, "#45e3ff");

      // Last collision contact point & normal (emerald green)
      if (ball.lastCollision) {
        const lc = ball.lastCollision;
        ctx.save();
        ctx.fillStyle = "#39d98a";
        ctx.beginPath();
        ctx.arc(lc.x, lc.y, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        drawArrow(lc.x, lc.y, lc.nx * 36, lc.ny * 36, "#39d98a");
      }

      // Compact live telemetry card
      const speed = Math.round(Math.hypot(ball.vx, ball.vy));
      const lines = [
        "g: " + CFG.GRAVITY + " px/s\u00B2",
        "v: (" + Math.round(ball.vx) + ", " + Math.round(ball.vy) + ")  |" + speed + "|",
        "spin: " + ball.spin.toFixed(1) + " rad/s",
        "bounces: " + (ball.bounceCount || 0) + (ball.rolling ? "  [ROLLING]" : "")
      ];

      ctx.save();
      ctx.fillStyle = "rgba(8, 13, 28, 0.82)";
      ctx.strokeStyle = "rgba(69, 227, 255, 0.45)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(CFG.WALL_LEFT + 12, CFG.CEILING_Y + 12, 236, 78, 8);
      ctx.fill();
      ctx.stroke();

      ctx.font = "700 12px Consolas, 'Courier New', monospace";
      ctx.fillStyle = "#d9f7ff";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      lines.forEach(function (line, i) {
        ctx.fillText(line, CFG.WALL_LEFT + 22, CFG.CEILING_Y + 20 + i * 16);
      });
      ctx.restore();
    }
  }

  BasketBounce.Renderer = Renderer;
})(window);
