(function (global) {
  "use strict";

  const BasketBounce = (global.BasketBounce = global.BasketBounce || {});
  const CFG = BasketBounce.CONFIG;

  class Player {
    constructor(x) {
      this.x = x != null ? x : CFG.PLAYER_SPAWN_X;
      this.y = CFG.FLOOR_Y; // Feet Y coordinate
      this.vx = 0;
      this.vy = 0;
      this.grounded = true;
      this.facing = 1; // 1 = right, -1 = left
      this.targetSide = "right"; // active hoop side for keyboard shots
      this.runCycle = 0;
      this.dribblePhase = 0;
      this.shootPoseTimer = 0;
      this.shootPower = 0;
      this.chargeDir = 1;
      this.charging = false;
      this.squash = 1; // subtle landing/jump squash & stretch
      this.jerseyNumber = "7";
    }

    reset(x) {
      this.x = x != null ? x : CFG.PLAYER_SPAWN_X;
      this.y = CFG.FLOOR_Y;
      this.vx = 0;
      this.vy = 0;
      this.grounded = true;
      this.facing = 1;
      this.targetSide = "right";
      this.runCycle = 0;
      this.shootPoseTimer = 0;
      this.shootPower = 0;
      this.chargeDir = 1;
      this.charging = false;
      this.squash = 1;
    }

    jump() {
      if (!this.grounded) return false;
      this.vy = CFG.PLAYER_JUMP_SPEED;
      this.grounded = false;
      this.squash = 1.14;
      return true;
    }

    triggerShootPose() {
      this.facing = this.targetSide === "left" ? -1 : 1;
      this.shootPoseTimer = 0.48;
      this.charging = false;
      this.shootPower = 0;
      this.chargeDir = 1;
    }

    /**
     * Updates player movement, gravity, dribble cycle, and shot charge.
     */
    update(dt, input, isPlaying, hasBall, isAiming) {
      let moveDir = 0;
      if (isPlaying) {
        if (input.left) moveDir -= 1;
        if (input.right) moveDir += 1;
      }

      // Slightly slower footwork while charging a shot
      const speedMult = this.charging || isAiming ? 0.45 : 1;
      const targetVx = moveDir * CFG.PLAYER_SPEED * speedMult;
      const accel = this.grounded ? 16 : 9;
      this.vx += (targetVx - this.vx) * Math.min(1, accel * dt);

      if (Math.abs(this.vx) < 4 && moveDir === 0) {
        this.vx = 0;
      }

      this.x += this.vx * dt;
      if (this.x < CFG.PLAYER_MIN_X) {
        this.x = CFG.PLAYER_MIN_X;
        this.vx = 0;
      } else if (this.x > CFG.PLAYER_MAX_X) {
        this.x = CFG.PLAYER_MAX_X;
        this.vx = 0;
      }

      // Vertical jump & gravity
      const wasGrounded = this.grounded;
      if (!this.grounded) {
        this.vy += CFG.PLAYER_GRAVITY * dt;
        this.y += this.vy * dt;
        if (this.y >= CFG.FLOOR_Y) {
          this.y = CFG.FLOOR_Y;
          this.vy = 0;
          this.grounded = true;
          if (!wasGrounded) {
            this.squash = 0.88;
          }
        }
      }

      // Ease squash/stretch back to 1
      this.squash += (1 - this.squash) * Math.min(1, dt * 12);

      // Facing direction follows target hoop when charging/shooting or movement direction when running
      if (this.charging || isAiming || this.shootPoseTimer > 0) {
        this.facing = this.targetSide === "left" ? -1 : 1;
      } else if (moveDir !== 0) {
        this.facing = moveDir;
        this.targetSide = moveDir < 0 ? "left" : "right";
      } else {
        this.facing = this.targetSide === "left" ? -1 : 1;
      }

      // Running leg cycle
      if (this.grounded && Math.abs(this.vx) > 20) {
        this.runCycle += Math.abs(this.vx) * dt * 0.042;
      } else {
        this.runCycle += (0 - Math.sin(this.runCycle)) * Math.min(1, dt * 6);
      }

      // Dribble rhythm when holding ball on floor
      if (hasBall && !this.charging && !isAiming) {
        const dribbleSpeed = Math.abs(this.vx) > 25 ? 9.2 : 6.4;
        this.dribblePhase = (this.dribblePhase + dt * dribbleSpeed) % (Math.PI * 2);
      }

      // Follow-through pose countdown
      if (this.shootPoseTimer > 0) {
        this.shootPoseTimer = Math.max(0, this.shootPoseTimer - dt);
      }

      // Keyboard shot power charge (oscillates cleanly between 0.18 and 1.0)
      if (this.charging && hasBall) {
        this.shootPower += this.chargeDir * CFG.PLAYER_CHARGE_RATE * dt;
        if (this.shootPower >= 1) {
          this.shootPower = 1;
          this.chargeDir = -1;
        } else if (this.shootPower <= 0.18) {
          this.shootPower = 0.18;
          this.chargeDir = 1;
        }
      }
    }

    /**
     * Returns the world coordinates where the ball sits while held/dribbled.
     */
    getBallAnchor(isAiming) {
      const topY = this.y - CFG.PLAYER_HEIGHT * this.squash;

      // Shooting / aiming stance: hold ball high above brow toward hoop
      if (this.charging || isAiming || !this.grounded) {
        return {
          x: this.x + 14 * this.facing,
          y: topY + 6
        };
      }

      // Idle/running dribble bob down toward the hardwood floor
      const bounceWave = Math.abs(Math.sin(this.dribblePhase)); // 0 at ground, 1 at hand
      const handX = this.x + 26 * this.facing;
      const handY = this.y - 54;
      const floorContactY = CFG.FLOOR_Y - CFG.BALL_RADIUS;
      return {
        x: handX,
        y: floorContactY - (floorContactY - handY) * bounceWave
      };
    }

    /**
     * Computes a realistic parabolic launch velocity toward the hoop for keyboard shots.
     * Around 0.68–0.76 power hits the rim center for a smooth swish from any court spot.
     */
    computeKeyboardShot(hoop, power, arcMode) {
      const anchor = this.getBallAnchor(false);
      const rawDx = hoop.centerX - anchor.x;
      const dir = rawDx >= 0 ? 1 : -1;
      const dist = Math.max(115, Math.abs(rawDx));
      const dx = dir * dist;
      const dy = hoop.rimY - anchor.y; // negative (hoop is above ball)

      // Choose flight time by shooting angle:
      // low arc (true / "low"): faster flatter line shot
      // standard (false / "standard"): balanced parabolic arc
      // high arc ("high"): tall rainbow lob shot that clears blockers/hazards
      let arcScale = 1.0;
      if (arcMode === true || arcMode === "low") arcScale = 0.89;
      else if (arcMode === "high") arcScale = 1.24;

      const baseFlightTime = Math.max(0.58, Math.min(1.58, (0.54 + dist / 840) * arcScale));
      // Solve ballistic velocity compensating for linear air drag (k = CFG.AIR_DRAG)
      const k = CFG.AIR_DRAG;
      const damp = (1 - Math.exp(-k * baseFlightTime)) / k;
      const idealVx = dx / damp;
      const idealVy = (dy - (CFG.GRAVITY / k) * (baseFlightTime - damp)) / damp;

      // Map power (0..1) so 0.72 is the exact sweet spot (short -> under, high -> over)
      const scale = 0.64 + (power / 0.72) * 0.36;
      let vx = idealVx * scale;
      let vy = idealVy * (0.72 + (power / 0.72) * 0.28);

      const speed = Math.hypot(vx, vy);
      if (speed > CFG.MAX_LAUNCH_SPEED) {
        const s = CFG.MAX_LAUNCH_SPEED / speed;
        vx *= s;
        vy *= s;
      }

      return {
        x: anchor.x,
        y: anchor.y,
        vx: vx,
        vy: vy,
        lowArc: arcMode === true || arcMode === "low",
        arcMode: arcMode === true ? "low" : arcMode || "standard"
      };
    }
  }

  BasketBounce.Player = Player;
})(window);
