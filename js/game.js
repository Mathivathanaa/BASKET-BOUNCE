(function (global) {
  "use strict";

  const BasketBounce = (global.BasketBounce = global.BasketBounce || {});
  const CFG = BasketBounce.CONFIG;
  const Physics = BasketBounce.Physics;

  class Game {
    constructor() {
      this.canvas = document.getElementById("gameCanvas");
      this.renderer = new BasketBounce.Renderer(this.canvas);
      this.sound = new BasketBounce.SoundEngine();

      // UI references
      this.ui = {
        scoreValue: document.getElementById("scoreValue"),
        bestValue: document.getElementById("bestValue"),
        levelValue: document.getElementById("levelValue"),
        shotsLeftValue: document.getElementById("shotsLeftValue"),
        gameStatusValue: document.getElementById("gameStatusValue"),
        timerCard: document.getElementById("timerCard"),
        statusLabel: document.getElementById("statusLabel"),
        statusValue: document.getElementById("statusValue"),
        streakCard: document.getElementById("streakCard"),
        streakValue: document.getElementById("streakValue"),
        modeBtn: document.getElementById("modeBtn"),
        pauseBtn: document.getElementById("pauseBtn"),
        soundBtn: document.getElementById("soundBtn"),
        soundIcon: document.getElementById("soundIcon"),
        titleSoundBtn: document.getElementById("titleSoundBtn"),
        titleSoundIcon: document.getElementById("titleSoundIcon"),
        titleBestValue: document.getElementById("titleBestValue"),
        resetBtn: document.getElementById("resetBtn"),
        startOverlay: document.getElementById("startOverlay"),
        pauseOverlay: document.getElementById("pauseOverlay"),
        resumeBtn: document.getElementById("resumeBtn"),
        pauseRestartBtn: document.getElementById("pauseRestartBtn"),
        pauseMenuBtn: document.getElementById("pauseMenuBtn"),
        gameOverOverlay: document.getElementById("gameOverOverlay"),
        gameOverBadge: document.getElementById("gameOverBadge"),
        gameOverTitle: document.getElementById("gameOverTitle"),
        playBtn: document.getElementById("playBtn"),
        playAgainBtn: document.getElementById("playAgainBtn"),
        menuBtn: document.getElementById("menuBtn"),
        modeOptions: Array.prototype.slice.call(document.querySelectorAll(".mode-option")),
        finalScore: document.getElementById("finalScore"),
        newBestTag: document.getElementById("newBestTag"),
        summaryAccuracy: document.getElementById("summaryAccuracy"),
        summarySwishes: document.getElementById("summarySwishes"),
        summaryBounces: document.getElementById("summaryBounces"),
        summaryStreak: document.getElementById("summaryStreak"),
        stageHint: document.getElementById("stageHint")
      };

      // Game state
      this.mode = "arcade";
      this.phase = "menu"; // menu | playing | gameover
      this.time = 0;
      this.lastFrame = 0;

      this.score = 0;
      this.bestScore = this.loadBest(this.mode);
      this.timeLeft = CFG.ARCADE_TIME;
      this.lastWholeSecond = CFG.ARCADE_TIME;
      this.lives = CFG.CLASSIC_LIVES;

      this.streak = 0;
      this.bestStreak = 0;
      this.shotsTaken = 0;
      this.shotsMade = 0;
      this.swishes = 0;
      this.bounceShots = 0;

      this.hoopY = CFG.HOOP_BASE_Y;
      this.hoopTargetY = CFG.HOOP_BASE_Y;
      this.hoopMoving = false;
      this.hoopPhase = 0;
      this.hoopLeft = Physics.buildHoopGeometry(CFG.HOOP_LEFT_X, this.hoopY, "left");
      this.hoopRight = Physics.buildHoopGeometry(CFG.HOOP_RIGHT_X, this.hoopY, "right");
      this.hoops = [this.hoopLeft, this.hoopRight];
      this.hoop = this.hoopRight;

      this.netWaves = {
        left: { phase: 0, amp: 0 },
        right: { phase: 0, amp: 0 }
      };
      this.rimFlashes = { left: 0, right: 0 };
      this.scoreFlashes = { left: 0, right: 0 };
      this.obstacles = CFG.OBSTACLES;
      this.movingObstacles = (CFG.MOVING_OBSTACLES || []).map(function (o) {
        return Object.assign({}, o);
      });
      this.hazards = (CFG.HAZARDS || []).map(function (h) {
        return Object.assign({}, h);
      });
      this.obstacleFlashes = {};
      this.shotOriginX = CFG.PLAYER_SPAWN_X;
      this.shakeTime = 0;
      this.shakePower = 0;

      this.player = new BasketBounce.Player(CFG.PLAYER_SPAWN_X);
      this.input = { left: false, right: false, lowArc: false, highArc: false };

      this.ball = this.createBall(CFG.PLAYER_SPAWN_X + 26, CFG.BALL_SPAWN_Y);
      this.trail = [];
      this.particles = [];
      this.callouts = [];
      this.rings = [];

      // Pointer drag aiming state
      this.aiming = false;
      this.activePointerId = null;
      this.dragStart = { x: 0, y: 0 };
      this.dragCurrent = { x: 0, y: 0 };
      this.aimData = null;

      this.hasShotOnce = false;
      this.levelNumber = 1;
      this.shotsRemaining = CFG.LEVEL_MAX_SHOTS;
      this.levelStep = 1; // Level 1 two-step rebound tutorial: 1 -> 2 -> 3 (done)
      this.level2Targets = { left: false, right: false };
      this.debugPhysics = false; // Toggle live vectors with P key

      this.bindEvents();
      this.syncUI();
      this.lastFrame = performance.now();
      requestAnimationFrame(this.loop.bind(this));
    }

    createBall(x, y) {
      return {
        x: x,
        y: y,
        vx: 0,
        vy: 0,
        r: CFG.BALL_RADIUS,
        mass: CFG.BALL_MASS,
        restitution: CFG.FLOOR_BOUNCE,
        friction: CFG.BALL_SPIN_GRIP,
        angle: 0,
        spin: 0,
        squash: 0,
        squashAngle: 0,
        rolling: false,
        bounceCount: 0,
        ready: true,
        inFlight: false,
        flightTime: 0,
        settleTimer: 0,
        scoredThisShot: false,
        hitRim: false,
        hitBoard: false,
        hitFloor: false,
        hitWall: false,
        hitObstacle: false
      };
    }

    loadBest(mode) {
      try {
        const raw = localStorage.getItem(CFG.STORAGE_PREFIX + mode);
        return raw ? parseInt(raw, 10) || 0 : 0;
      } catch (e) {
        return 0;
      }
    }

    saveBest(mode, value) {
      try {
        localStorage.setItem(CFG.STORAGE_PREFIX + mode, String(value));
      } catch (e) {
        // Ignore storage errors (private browsing, etc.)
      }
    }

    setMode(mode) {
      if (!CFG.MODES[mode]) return;
      this.mode = mode;
      this.bestScore = this.loadBest(mode);
      this.ui.modeOptions.forEach(function (btn) {
        btn.classList.toggle("is-active", btn.getAttribute("data-mode") === mode);
      });
      this.ui.modeBtn.textContent = CFG.MODES[mode].label;
      this.syncUI();
    }

    cycleMode() {
      const order = ["arcade", "classic", "free"];
      const idx = order.indexOf(this.mode);
      const next = order[(idx + 1) % order.length];
      this.setMode(next);
      this.sound.playClick();
      if (this.phase === "playing") {
        this.startGame();
      }
    }

    startGame() {
      this.sound.ensureContext();
      this.phase = "playing";
      this.score = 0;
      this.bestScore = this.loadBest(this.mode);
      this.timeLeft = CFG.ARCADE_TIME;
      this.lastWholeSecond = CFG.ARCADE_TIME;
      this.lives = CFG.CLASSIC_LIVES;

      this.streak = 0;
      this.bestStreak = 0;
      this.shotsTaken = 0;
      this.shotsMade = 0;
      this.swishes = 0;
      this.bounceShots = 0;

      this.hoopY = CFG.HOOP_BASE_Y;
      this.hoopTargetY = CFG.HOOP_BASE_Y;
      this.hoopMoving = false;
      this.hoopPhase = 0;
      this.hoopLeft = Physics.buildHoopGeometry(CFG.HOOP_LEFT_X, this.hoopY, "left");
      this.hoopRight = Physics.buildHoopGeometry(CFG.HOOP_RIGHT_X, this.hoopY, "right");
      this.hoops = [this.hoopLeft, this.hoopRight];
      this.hoop = this.hoopRight;
      this.netWaves = {
        left: { phase: 0, amp: 0 },
        right: { phase: 0, amp: 0 }
      };
      this.rimFlashes = { left: 0, right: 0 };
      this.scoreFlashes = { left: 0, right: 0 };
      this.obstacleFlashes = {};
      this.levelNumber = 1;
      this.shotsRemaining = CFG.LEVEL_MAX_SHOTS;
      this.levelStep = 1;
      this.level2Targets = { left: false, right: false };

      this.particles = [];
      this.callouts = [];
      this.rings = [];
      this.trail = [];
      this.aiming = false;
      this.aimData = null;
      this.input.left = false;
      this.input.right = false;
      this.input.lowArc = false;
      this.player.reset(CFG.PLAYER_SPAWN_X);

      this.resetBall(false);

      this.ui.startOverlay.hidden = true;
      if (this.ui.pauseOverlay) this.ui.pauseOverlay.hidden = true;
      this.ui.gameOverOverlay.hidden = true;
      document.body.classList.remove("is-menu");
      this.renderer.resize();
      this.ui.stageHint.classList.toggle("is-hidden", this.hasShotOnce);
      this.syncUI();
    }

    endGame(reason, isWin) {
      if (this.phase === "gameover") return;
      this.phase = "gameover";
      this.aiming = false;
      this.aimData = null;

      const isNewBest = this.score > this.bestScore && this.score > 0;
      if (isNewBest) {
        this.bestScore = this.score;
        this.saveBest(this.mode, this.bestScore);
      }

      if (isWin) {
        this.sound.playScore(true);
      } else {
        this.sound.playBuzzer();
      }

      if (this.ui.pauseOverlay) this.ui.pauseOverlay.hidden = true;
      this.ui.gameOverBadge.textContent = reason || (isWin ? "Victory!" : "Final Buzzer");
      if (this.ui.gameOverTitle) {
        this.ui.gameOverTitle.textContent = isWin ? "You Win!" : "Game Over";
      }
      this.ui.finalScore.textContent = String(this.score);
      this.ui.newBestTag.hidden = !isNewBest;
      this.ui.summaryAccuracy.textContent = this.shotsMade + " / " + this.shotsTaken;
      this.ui.summarySwishes.textContent = String(this.swishes);
      this.ui.summaryBounces.textContent = String(this.bounceShots);
      this.ui.summaryStreak.textContent = String(this.bestStreak);
      this.ui.gameOverOverlay.hidden = false;
      this.syncUI();
    }

    winGame(reason) {
      this.endGame(reason || "Level 2 Complete!", true);
    }

    pauseGame() {
      if (this.phase !== "playing") return;
      this.phase = "paused";
      this.cancelShotInput();
      if (this.ui.pauseOverlay) this.ui.pauseOverlay.hidden = false;
      this.syncUI();
    }

    resumeGame() {
      if (this.phase !== "paused") return;
      this.phase = "playing";
      if (this.ui.pauseOverlay) this.ui.pauseOverlay.hidden = true;
      this.lastFrame = performance.now();
      this.syncUI();
    }

    togglePause() {
      if (this.phase === "playing") this.pauseGame();
      else if (this.phase === "paused") this.resumeGame();
    }

    showMenu() {
      this.phase = "menu";
      this.aiming = false;
      this.aimData = null;
      if (this.ui.pauseOverlay) this.ui.pauseOverlay.hidden = true;
      this.ui.gameOverOverlay.hidden = true;
      this.ui.startOverlay.hidden = false;
      document.body.classList.add("is-menu");
      this.renderer.resize();
      this.syncUI();
    }

    resetBall(randomize) {
      if (randomize && this.shotsMade > 0) {
        // Keep player grounded near their spot; just nudge slightly for fresh angles only when very far
        this.player.facing = 1;
      }
      const anchor = this.player.getBallAnchor(false);
      this.ball = this.createBall(anchor.x, anchor.y);
      this.trail = [];
    }

    bindEvents() {
      const self = this;

      window.addEventListener("resize", function () {
        self.renderer.resize();
      });

      this.canvas.addEventListener("pointerdown", function (e) {
        self.onPointerDown(e);
      });
      window.addEventListener("pointermove", function (e) {
        self.onPointerMove(e);
      });
      window.addEventListener("pointerup", function (e) {
        self.onPointerUp(e);
      });
      window.addEventListener("pointercancel", function (e) {
        self.onPointerUp(e);
      });

      this.canvas.addEventListener("contextmenu", function (e) {
        if (self.aiming) {
          e.preventDefault();
          self.cancelShotInput();
        }
      });

      // UI controls
      this.ui.modeOptions.forEach(function (btn) {
        btn.addEventListener("click", function () {
          self.setMode(btn.getAttribute("data-mode"));
          self.sound.playClick();
        });
      });

      this.ui.playBtn.addEventListener("click", function () {
        self.startGame();
      });

      this.ui.playAgainBtn.addEventListener("click", function () {
        self.startGame();
      });

      this.ui.menuBtn.addEventListener("click", function () {
        self.sound.playClick();
        self.showMenu();
      });

      this.ui.modeBtn.addEventListener("click", function () {
        self.cycleMode();
      });

      if (this.ui.pauseBtn) {
        this.ui.pauseBtn.addEventListener("click", function () {
          self.sound.playClick();
          self.togglePause();
        });
      }
      if (this.ui.resumeBtn) {
        this.ui.resumeBtn.addEventListener("click", function () {
          self.sound.playClick();
          self.resumeGame();
        });
      }
      if (this.ui.pauseRestartBtn) {
        this.ui.pauseRestartBtn.addEventListener("click", function () {
          self.sound.playClick();
          self.startGame();
        });
      }
      if (this.ui.pauseMenuBtn) {
        this.ui.pauseMenuBtn.addEventListener("click", function () {
          self.sound.playClick();
          self.showMenu();
        });
      }

      function handleSoundToggle() {
        const enabled = self.sound.toggle();
        const icon = enabled ? "&#128266;" : "&#128263;";
        self.ui.soundBtn.setAttribute("aria-pressed", String(enabled));
        self.ui.soundIcon.innerHTML = icon;
        if (self.ui.titleSoundBtn) {
          self.ui.titleSoundBtn.setAttribute("aria-pressed", String(enabled));
        }
        if (self.ui.titleSoundIcon) {
          self.ui.titleSoundIcon.innerHTML = icon;
        }
      }

      this.ui.soundBtn.addEventListener("click", handleSoundToggle);
      if (this.ui.titleSoundBtn) {
        this.ui.titleSoundBtn.addEventListener("click", handleSoundToggle);
      }

      this.ui.resetBtn.addEventListener("click", function () {
        self.sound.playClick();
        self.startGame();
      });

      window.addEventListener("keydown", function (e) {
        const key = e.key;
        if (key === "ArrowLeft" || key === "a" || key === "A") {
          self.input.left = true;
          if (self.phase === "playing") e.preventDefault();
        } else if (key === "ArrowRight" || key === "d" || key === "D") {
          self.input.right = true;
          if (self.phase === "playing") e.preventDefault();
        } else if (key === "ArrowUp" || key === "w" || key === "W") {
          if (self.phase === "playing") {
            e.preventDefault();
            self.player.jump();
          }
        } else if (key === "ArrowDown" || key === "s" || key === "S") {
          self.input.lowArc = true;
          if (self.phase === "playing") e.preventDefault();
        } else if (key === "Shift") {
          self.input.highArc = true;
        } else if (key === "q" || key === "Q") {
          if (self.phase === "playing") {
            self.player.targetSide = "left";
            self.player.facing = -1;
            self.sound.playClick();
          }
        } else if (key === "e" || key === "E") {
          if (self.phase === "playing") {
            self.player.targetSide = "right";
            self.player.facing = 1;
            self.sound.playClick();
          }
        } else if (key === "Tab") {
          if (self.phase === "playing") {
            e.preventDefault();
            self.player.targetSide = self.player.targetSide === "left" ? "right" : "left";
            self.player.facing = self.player.targetSide === "left" ? -1 : 1;
            self.sound.playClick();
          }
        } else if (key === "Escape") {
          self.cancelShotInput();
        } else if (key === " " || key === "j" || key === "J" || key === "Enter") {
          if (self.phase !== "playing") {
            if (key === " ") {
              e.preventDefault();
              self.startGame();
            }
          } else if (self.ball.ready && !self.player.charging && !self.aiming && !e.repeat) {
            e.preventDefault();
            self.sound.ensureContext();
            self.player.charging = true;
            self.player.shootPower = 0.2;
            self.player.chargeDir = 1;
          } else if (key === " ") {
            e.preventDefault();
          }
        } else if (key === "r" || key === "R") {
          self.startGame();
        } else if (key === "p" || key === "P") {
          self.debugPhysics = !self.debugPhysics;
          self.sound.playClick();
        } else if (key === "m" || key === "M") {
          self.ui.soundBtn.click();
        }
      });

      window.addEventListener("keyup", function (e) {
        const key = e.key;
        if (key === "ArrowLeft" || key === "a" || key === "A") {
          self.input.left = false;
        } else if (key === "ArrowRight" || key === "d" || key === "D") {
          self.input.right = false;
        } else if (key === "ArrowDown" || key === "s" || key === "S") {
          self.input.lowArc = false;
        } else if (key === "Shift") {
          self.input.highArc = false;
        } else if (
          (key === " " || key === "j" || key === "J" || key === "Enter") &&
          self.player.charging
        ) {
          if (self.phase === "playing" && self.ball.ready) {
            const arcMode = self.input.lowArc ? "low" : self.input.highArc ? "high" : "standard";
            const shot = self.player.computeKeyboardShot(
              self.hoop,
              self.player.shootPower,
              arcMode
            );
            self.ball.x = shot.x;
            self.ball.y = shot.y;
            self.launchBall(shot.vx, shot.vy);
          } else {
            self.player.charging = false;
            self.player.shootPower = 0;
          }
        }
      });

      window.addEventListener("blur", function () {
        self.input.left = false;
        self.input.right = false;
        self.input.lowArc = false;
        self.cancelShotInput();
      });
    }

    cancelShotInput() {
      this.aiming = false;
      this.activePointerId = null;
      this.aimData = null;
      this.player.charging = false;
      this.player.shootPower = 0;
    }

    toWorldCoords(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: ((clientX - rect.left) / rect.width) * CFG.WIDTH,
        y: ((clientY - rect.top) / rect.height) * CFG.HEIGHT
      };
    }

    onPointerDown(e) {
      if (e.button === 2) {
        this.cancelShotInput();
        return;
      }
      if (this.phase !== "playing" || !this.ball.ready) return;
      this.sound.ensureContext();
      this.player.charging = false;
      this.player.shootPower = 0;

      this.aiming = true;
      this.activePointerId = e.pointerId;
      const pos = this.toWorldCoords(e.clientX, e.clientY);
      this.dragStart = pos;
      this.dragCurrent = pos;
      this.updateAimData();

      if (this.canvas.setPointerCapture) {
        try {
          this.canvas.setPointerCapture(e.pointerId);
        } catch (err) {
          // Ignore capture failures
        }
      }
    }

    onPointerMove(e) {
      if (!this.aiming || e.pointerId !== this.activePointerId) return;
      this.dragCurrent = this.toWorldCoords(e.clientX, e.clientY);
      this.updateAimData();
    }

    onPointerUp(e) {
      if (!this.aiming || e.pointerId !== this.activePointerId) return;
      this.aiming = false;
      this.activePointerId = null;

      if (this.aimData && this.aimData.canShoot) {
        this.launchBall(this.aimData.vx, this.aimData.vy);
      }
      this.aimData = null;
    }

    updateAimData() {
      // Pull back slingshot vector
      let dx = this.dragStart.x - this.dragCurrent.x;
      let dy = this.dragStart.y - this.dragCurrent.y;
      const dist = Math.hypot(dx, dy);

      if (dist < CFG.MIN_DRAG) {
        this.aimData = null;
        return;
      }

      const clampedDist = Math.min(dist, CFG.MAX_DRAG);
      const nx = dx / dist;
      const ny = dy / dist;

      let vx = nx * clampedDist * CFG.POWER_SCALE;
      let vy = ny * clampedDist * CFG.POWER_SCALE;

      const speed = Math.hypot(vx, vy);
      if (speed > CFG.MAX_LAUNCH_SPEED) {
        const s = CFG.MAX_LAUNCH_SPEED / speed;
        vx *= s;
        vy *= s;
      }

      const powerRatio = clampedDist / CFG.MAX_DRAG;
      const pullX = this.ball.x - nx * Math.min(clampedDist * 0.55, 76);
      const pullY = this.ball.y - ny * Math.min(clampedDist * 0.55, 76);

      // Face player smoothly toward manual mouse aim direction
      this.player.targetSide = vx >= 0 ? "right" : "left";
      this.player.facing = vx >= 0 ? 1 : -1;

      this.aimData = {
        vx: vx,
        vy: vy,
        pullX: pullX,
        pullY: pullY,
        powerRatio: powerRatio,
        canShoot: true,
        points: Physics.predictTrajectory(this.ball.x, this.ball.y, vx, vy, 54)
      };
    }

    launchBall(vx, vy) {
      this.ball.ready = false;
      this.ball.inFlight = true;
      this.ball.flightTime = 0;
      this.ball.settleTimer = 0;
      this.ball.vx = vx;
      this.ball.vy = vy;
      this.ball.spin = vx > 0 ? -5.8 : 5.8; // Natural backspin
      this.shotOriginX = this.player.x;
      this.trail = [];
      this.player.triggerShootPose();

      this.shotsTaken += 1;
      if (this.mode !== "free") {
        this.shotsRemaining = Math.max(0, this.shotsRemaining - 1);
      }
      if (!this.hasShotOnce) {
        this.hasShotOnce = true;
        this.ui.stageHint.classList.add("is-hidden");
      }

      this.sound.playRelease();
      this.syncUI();
    }

    handleScore(scoredSide) {
      const side = scoredSide === "left" ? "left" : "right";
      const scoredHoop = side === "left" ? this.hoopLeft : this.hoopRight;

      this.ball.scoredThisShot = true;
      this.shotsMade += 1;
      this.streak += 1;
      if (this.streak > this.bestStreak) {
        this.bestStreak = this.streak;
      }

      const isWall = this.ball.hitWall;
      const isSwish =
        !this.ball.hitRim && !this.ball.hitBoard && !this.ball.hitObstacle && !isWall;
      const isBounce = this.ball.hitFloor;
      const isObstacle = this.ball.hitObstacle;
      const isBank = (this.ball.hitBoard || isWall) && !isBounce && !isObstacle;
      const isThree =
        this.shotOriginX >= CFG.THREE_PT_LEFT_X && this.shotOriginX <= CFG.THREE_PT_RIGHT_X;

      let points = isThree ? 3 : CFG.SCORE_BASE;
      let label = isThree ? "THREE!" : "SCORE!";
      let color = isThree ? "#ffe066" : "#ffd080";
      const subParts = [];

      if (isObstacle) {
        points += CFG.SCORE_OBSTACLE_BONUS;
        label = isBounce ? "MEGA BOUNCE!" : "RICOCHET!";
        color = "#5cf2ff";
        this.bounceShots += 1;
      } else if (isBounce) {
        points += CFG.SCORE_BOUNCE_BONUS;
        label = "BOUNCE!";
        color = "#54f0b0";
        this.bounceShots += 1;
      } else if (isSwish) {
        points += CFG.SCORE_SWISH_BONUS;
        label = isThree ? "3PT SWISH!" : "SWISH!";
        color = "#ffb347";
        this.swishes += 1;
      } else if (isBank) {
        points += CFG.SCORE_BANK_BONUS;
        label = isWall ? "WALL BANK!" : isThree ? "3PT BANK!" : "BANK!";
        color = "#80d8ff";
        if (isWall) this.bounceShots += 1;
      }

      if (this.streak >= 3) {
        points += 1;
        subParts.push("Streak x" + this.streak);
      }
      subParts.unshift("+" + points);

      this.score += points;

      // Best score live update
      if (this.score > this.bestScore) {
        this.bestScore = this.score;
        this.saveBest(this.mode, this.bestScore);
      }

      // Visual & audio celebration on the specific hoop that scored
      this.netWaves[side].amp = 1.18;
      this.netWaves[side].phase = 0;
      this.rimFlashes[side] = 0.25;
      this.scoreFlashes[side] = 0.6;
      this.spawnRing(scoredHoop.centerX, scoredHoop.rimY + 6, 78, color, 0.45);
      this.triggerShake(isSwish || isBounce ? 5 : 2.5, 0.2);

      if (isSwish || isBounce) {
        this.sound.playSwish();
        this.sound.playScore(true);
        this.spawnConfetti(scoredHoop.centerX, scoredHoop.rimY + 12, isBounce ? 32 : 26);
      } else {
        this.sound.playSwish();
        this.sound.playScore(false);
        this.spawnConfetti(scoredHoop.centerX, scoredHoop.rimY + 12, 16);
      }

      this.addCallout(scoredHoop.centerX, scoredHoop.rimY - 56, label, subParts.join("  •  "), color);

      // Level 1 -> Level 2 progression (two simultaneous rebound targets)
      const isReboundShot = isBank || isObstacle || isBounce || isWall;
      if (this.levelNumber === 1) {
        if (this.levelStep === 1 && (isReboundShot || this.shotsMade >= 1)) {
          this.levelStep = 2;
          this.addCallout(CFG.WIDTH * 0.5, 168, "STEP 1 CLEAR!", "Now try an obstacle rebound", "#ffd080");
        } else if (this.levelStep === 2 && (isObstacle || isBounce || this.shotsMade >= 2)) {
          this.levelStep = 3;
          this.levelNumber = 2;
          this.level2Targets = { left: false, right: false };
          this.shotsRemaining = CFG.LEVEL_2_SHOTS;
          this.timeLeft = CFG.LEVEL_2_TIME;
          this.lastWholeSecond = CFG.LEVEL_2_TIME;
          this.challengeSpeedMult = 1.0;
          this.addCallout(CFG.WIDTH * 0.5, 168, "LEVEL 2 UNLOCKED!", "30s • 8 shots • Hit BOTH hoops", "#5cf2ff");
        }
      } else if (this.levelNumber === 2) {
        if (isReboundShot) {
          if (!this.level2Targets[side]) {
            this.level2Targets[side] = true;
            const doneCount = (this.level2Targets.left ? 1 : 0) + (this.level2Targets.right ? 1 : 0);
            if (doneCount === 1) {
              // Increase challenge speed & enable moving hoops for the final target
              this.challengeSpeedMult = 1.45;
              this.hoopMoving = true;
              this.addCallout(CFG.WIDTH * 0.5, 168, side.toUpperCase() + " TARGET HIT!", "Speed UP! Rebound the other hoop", "#5ef0aa");
            } else if (doneCount === 2) {
              this.spawnConfetti(CFG.WIDTH * 0.5, 220, 48);
              this.winGame("Dual Rebound Master!");
              return;
            }
          }
        } else if (!this.level2Targets[side]) {
          this.addCallout(CFG.WIDTH * 0.5, 168, "REBOUND NEEDED!", "Bank, wall, floor, or obstacle shot", "#ffb347");
        }
      }

      // Flip active target hoop to the opposite end for fun full-court action
      this.player.targetSide = side === "left" ? "right" : "left";

      // Dynamic hoop difficulty in Arcade & Classic
      if (this.mode !== "free") {
        if (this.shotsMade >= 4) {
          this.hoopMoving = true;
        } else {
          this.hoopTargetY = CFG.HOOP_BASE_Y + (Math.random() - 0.5) * 56;
        }
      }

      this.bumpScoreUI();
      this.syncUI();
    }

    handleMiss() {
      this.streak = 0;
      if (this.mode === "classic") {
        this.lives = Math.max(0, this.lives - 1);
        this.addCallout(this.ball.x, Math.min(this.ball.y - 36, 420), "MISS!", this.lives + " left", "#ff6b78");
        this.syncUI();
        if (this.lives <= 0) {
          this.endGame("Out of Lives");
          return;
        }
      }
      this.syncUI();
    }

    addCallout(x, y, text, subText, color) {
      this.callouts.push({
        x: Math.max(110, Math.min(CFG.WIDTH - 110, x)),
        y: Math.max(70, y),
        text: text,
        subText: subText,
        color: color,
        life: 1.05,
        maxLife: 1.05
      });
    }

    spawnDust(x, y, count) {
      for (let i = 0; i < count; i++) {
        const angle = Math.PI + (Math.random() - 0.5) * Math.PI;
        const speed = 35 + Math.random() * 90;
        this.particles.push({
          x: x + (Math.random() - 0.5) * 14,
          y: y,
          vx: Math.cos(angle) * speed,
          vy: -Math.abs(Math.sin(angle) * speed) * 0.55 - 15,
          size: 2.5 + Math.random() * 3.5,
          color: "rgba(255, 224, 180, 0.7)",
          life: 0.35 + Math.random() * 0.25,
          maxLife: 0.6,
          gravity: 180,
          shape: "circle"
        });
      }
    }

    spawnConfetti(x, y, count) {
      const palette = ["#ffb347", "#ff6b35", "#39d98a", "#ffe066", "#74c0fc", "#ffffff"];
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 90 + Math.random() * 230;
        this.particles.push({
          x: x + (Math.random() - 0.5) * 40,
          y: y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 90,
          size: 5 + Math.random() * 5,
          color: palette[i % palette.length],
          life: 0.75 + Math.random() * 0.55,
          maxLife: 1.3,
          gravity: 520,
          rot: Math.random() * Math.PI,
          rotSpeed: (Math.random() - 0.5) * 12,
          shape: "rect"
        });
      }
    }

    spawnSparks(x, y, nx, ny, count, color) {
      const baseAngle = Math.atan2(ny, nx);
      for (let i = 0; i < count; i++) {
        const angle = baseAngle + (Math.random() - 0.5) * 1.4;
        const speed = 70 + Math.random() * 140;
        this.particles.push({
          x: x,
          y: y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 2 + Math.random() * 2.5,
          color: color || "#ffe08a",
          life: 0.18 + Math.random() * 0.16,
          maxLife: 0.34,
          gravity: 340,
          shape: "circle"
        });
      }
    }

    spawnRing(x, y, maxRadius, color, duration) {
      this.rings.push({
        x: x,
        y: y,
        r: 8,
        maxR: maxRadius || 46,
        color: color || "#ffe08a",
        life: duration || 0.32,
        maxLife: duration || 0.32
      });
    }

    triggerShake(power, duration) {
      this.shakePower = Math.max(this.shakePower, power);
      this.shakeTime = Math.max(this.shakeTime, duration);
    }

    bumpScoreUI() {
      const el = this.ui.scoreValue;
      el.classList.remove("bump");
      // Force reflow to restart animation
      void el.offsetWidth;
      el.classList.add("bump");
    }

    syncUI() {
      this.ui.scoreValue.textContent = String(this.score);
      this.ui.bestValue.textContent = String(this.bestScore);
      if (this.ui.levelValue) {
        this.ui.levelValue.textContent = String(this.levelNumber);
      }
      if (this.ui.shotsLeftValue) {
        this.ui.shotsLeftValue.textContent =
          this.mode === "free" ? "\u221E" : String(this.shotsRemaining);
      }
      if (this.ui.gameStatusValue) {
        let statusText = "READY";
        if (this.phase === "menu") {
          statusText = "MENU";
        } else if (this.phase === "paused") {
          statusText = "PAUSED";
        } else if (this.phase === "gameover") {
          statusText = this.ui.gameOverTitle && this.ui.gameOverTitle.textContent === "You Win!"
            ? "YOU WIN!"
            : "GAME OVER";
        } else if (this.ball.inFlight) {
          statusText = "SHOT!";
        } else if (this.levelNumber === 2) {
          const hit = (this.level2Targets.left ? 1 : 0) + (this.level2Targets.right ? 1 : 0);
          statusText = hit >= 2 ? "LVL 2 DONE" : "LVL 2 " + hit + "/2";
        } else if (this.levelStep === 1) {
          statusText = "STEP 1/2";
        } else if (this.levelStep === 2) {
          statusText = "STEP 2/2";
        } else {
          statusText = "PLAYING";
        }
        this.ui.gameStatusValue.textContent = statusText;
      }
      if (this.ui.titleBestValue) {
        this.ui.titleBestValue.textContent = String(this.bestScore);
      }

      if (this.mode === "arcade") {
        this.ui.statusLabel.textContent = "Time";
        const secs = Math.max(0, Math.ceil(this.timeLeft));
        this.ui.statusValue.textContent = String(secs);
        this.ui.timerCard.classList.toggle("is-warning", this.phase === "playing" && secs <= 8);
      } else if (this.mode === "classic") {
        this.ui.statusLabel.textContent = "Lives";
        this.ui.statusValue.textContent = "\u25CF".repeat(this.lives) + "\u25CB".repeat(CFG.CLASSIC_LIVES - this.lives);
        this.ui.timerCard.classList.toggle("is-warning", this.phase === "playing" && this.lives <= 1);
      } else {
        this.ui.statusLabel.textContent = "Mode";
        this.ui.statusValue.textContent = "\u221E";
        this.ui.timerCard.classList.remove("is-warning");
      }

      if (this.streak >= 2) {
        this.ui.streakCard.hidden = false;
        this.ui.streakValue.textContent = "x" + this.streak;
      } else {
        this.ui.streakCard.hidden = true;
      }
    }

    update(dt) {
      if (this.phase === "paused") return;
      this.time += dt;

      // Hoop movement / easing (active pair)
      if (this.hoopMoving && this.phase === "playing") {
        this.hoopPhase += dt * 1.15;
        this.hoopY = CFG.HOOP_BASE_Y + Math.sin(this.hoopPhase) * 52;
      } else {
        this.hoopY += (this.hoopTargetY - this.hoopY) * Math.min(1, dt * 4);
      }
      this.hoopLeft = Physics.buildHoopGeometry(CFG.HOOP_LEFT_X, this.hoopY, "left");
      this.hoopRight = Physics.buildHoopGeometry(CFG.HOOP_RIGHT_X, this.hoopY, "right");
      this.hoops = [this.hoopLeft, this.hoopRight];
      this.hoop = this.player.targetSide === "left" ? this.hoopLeft : this.hoopRight;

      // Net wave & flash decay for both hoops
      ["left", "right"].forEach(function (side) {
        const w = this.netWaves[side];
        if (w.amp > 0.005) {
          w.phase += dt * 18;
          w.amp *= Math.pow(0.08, dt);
        } else {
          w.amp = 0;
        }
        if (this.rimFlashes[side] > 0) {
          this.rimFlashes[side] = Math.max(0, this.rimFlashes[side] - dt);
        }
        if (this.scoreFlashes[side] > 0) {
          this.scoreFlashes[side] = Math.max(0, this.scoreFlashes[side] - dt);
        }
      }, this);

      Object.keys(this.obstacleFlashes).forEach(function (id) {
        this.obstacleFlashes[id] = Math.max(0, this.obstacleFlashes[id] - dt);
        if (this.obstacleFlashes[id] === 0) {
          delete this.obstacleFlashes[id];
        }
      }, this);

      // Update moving obstacles & hazards (active in Level 2 or after Level 1 tutorial)
      const moversActive = this.levelNumber >= 2 || this.levelStep >= 3;
      const spdMult = this.challengeSpeedMult || 1.0;
      if (moversActive) {
        for (let i = 0; i < this.movingObstacles.length; i++) {
          const m = this.movingObstacles[i];
          m.x = m.baseX + Math.sin(this.time * m.speed * spdMult + m.phase) * m.ampX;
          m.y = m.baseY + Math.sin(this.time * m.speed * spdMult + m.phase) * m.ampY;
        }
        for (let j = 0; j < this.hazards.length; j++) {
          const hz = this.hazards[j];
          hz.x = hz.baseX + Math.sin(this.time * hz.speed * spdMult + hz.phase) * hz.ampX;
          hz.y = hz.baseY + Math.sin(this.time * hz.speed * spdMult + hz.phase) * hz.ampY;
        }
      }

      if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);

      // Arcade or Level 2 countdown timer
      if (this.phase === "playing" && (this.mode === "arcade" || this.levelNumber === 2)) {
        this.timeLeft = Math.max(0, this.timeLeft - dt);
        const whole = Math.ceil(this.timeLeft);
        if (whole !== this.lastWholeSecond) {
          this.lastWholeSecond = whole;
          if (whole <= 5 && whole > 0) {
            this.sound.playTick();
          }
          this.syncUI();
        }
        if (this.timeLeft <= 0) {
          this.endGame(this.levelNumber === 2 ? "Time's Up!" : "Final Buzzer");
        }
      }

      // Update player character movement, jump, dribble, and shot charge
      this.player.update(dt, this.input, this.phase === "playing", this.ball.ready, this.aiming);

      // Keep ready ball attached to player's dribbling/shooting hand, strictly inside court bounds
      if (this.ball.ready) {
        const anchor = this.player.getBallAnchor(this.aiming);
        this.ball.x = Math.max(CFG.WALL_LEFT + this.ball.r, Math.min(CFG.WALL_RIGHT - this.ball.r, anchor.x));
        this.ball.y = Math.max(CFG.CEILING_Y + this.ball.r, Math.min(CFG.FLOOR_Y - this.ball.r, anchor.y));
        this.ball.angle += (this.player.vx * 0.04) * dt;
        // Subtle floor dribble bounce squash
        const nearFloor = Math.max(0, 1 - (CFG.FLOOR_Y - (this.ball.y + this.ball.r)) / 8);
        this.ball.squash = Math.max(0, nearFloor * 0.12);
        this.ball.squashAngle = Math.PI * 0.5;

        // Live trajectory preview while holding keyboard shoot key
        if (this.player.charging) {
          const arcMode = this.input.lowArc ? "low" : this.input.highArc ? "high" : "standard";
          const shot = this.player.computeKeyboardShot(
            this.hoop,
            this.player.shootPower,
            arcMode
          );
          this.aimData = {
            vx: shot.vx,
            vy: shot.vy,
            pullX: null,
            pullY: null,
            powerRatio: this.player.shootPower,
            lowArc: shot.lowArc,
            canShoot: true,
            points: Physics.predictTrajectory(shot.x, shot.y, shot.vx, shot.vy, 54)
          };
        } else if (!this.aiming) {
          this.aimData = null;
        }
      }

      // Ball physics update
      if (this.ball.inFlight) {
        this.ball.flightTime += dt;
        const activeObstacles =
          this.levelNumber >= 2 || this.levelStep >= 3
            ? this.obstacles.concat(this.movingObstacles)
            : this.obstacles;
        const events = Physics.stepBall(this.ball, this.hoops, dt, this.player, activeObstacles);

        // Check hazard collisions when active
        if ((this.levelNumber >= 2 || this.levelStep >= 3) && !this.ball.scoredThisShot) {
          for (let h = 0; h < this.hazards.length; h++) {
            const hz = this.hazards[h];
            const hw = hz.w * 0.5;
            const hh = hz.h * 0.5;
            const cx = Math.max(hz.x - hw, Math.min(this.ball.x, hz.x + hw));
            const cy = Math.max(hz.y - hh, Math.min(this.ball.y, hz.y + hh));
            const dx = this.ball.x - cx;
            const dy = this.ball.y - cy;
            if (dx * dx + dy * dy <= this.ball.r * this.ball.r) {
              this.triggerShake(4.5, 0.22);
              this.sound.playRim(1);
              this.spawnSparks(cx, cy, 0, -1, 10, "#ff5b6b");
              this.addCallout(this.ball.x, this.ball.y - 30, "HAZARD!", "Shot reset", "#ff6b78");
              this.handleMiss();
              if (this.phase === "playing") {
                this.resetBall(false);
              }
              break;
            }
          }
        }

        // Smooth elastic spring recovery for impact squash & stretch
        if (this.ball.squash > 0.002) {
          this.ball.squash *= Math.pow(0.001, dt);
        } else {
          this.ball.squash = 0;
        }

        // Apply directional squash along strongest collision normal
        if (events.strongestImpact && events.strongestImpact.impact > 110) {
          const hit = events.strongestImpact;
          const sq = Math.min(0.24, hit.impact / 2100);
          if (sq > this.ball.squash) {
            this.ball.squash = sq;
            this.ball.squashAngle = Math.atan2(hit.ny, hit.nx);
          }
        }

        if (events.floorImpact > 0) {
          this.ball.hitFloor = true;
          this.ball.bounceCount += 1;
          const intensity = Math.min(1, events.floorImpact / 720);
          if (events.floorImpact > 140) {
            this.sound.playBounce(intensity);
            this.spawnDust(this.ball.x, CFG.FLOOR_Y, Math.round(3 + intensity * 5));
            this.spawnRing(this.ball.x, CFG.FLOOR_Y, 26 + intensity * 24, "#ffd59a", 0.28);
          }
        }
        if (events.wallImpact > 140) {
          this.ball.hitWall = true;
          this.ball.bounceCount += 1;
          this.sound.playBounce(Math.min(1, events.wallImpact / 820) * 0.8);
          if (events.strongestImpact) {
            this.spawnDust(events.strongestImpact.x, events.strongestImpact.y, 4);
          }
        }
        if (events.boardImpact > 0) {
          this.ball.hitBoard = true;
          this.ball.bounceCount += 1;
          this.sound.playBoard(Math.min(1, events.boardImpact / 620));
          if (events.strongestImpact && events.boardImpact > 180) {
            this.spawnSparks(
              events.strongestImpact.x,
              events.strongestImpact.y,
              events.strongestImpact.nx,
              events.strongestImpact.ny,
              5,
              "#ffffff"
            );
          }
        }
        if (events.rimImpact > 0) {
          this.ball.hitRim = true;
          this.ball.bounceCount += 1;
          const rimSide = events.hitHoopSide || this.player.targetSide || "right";
          this.rimFlashes[rimSide] = 0.14;
          this.sound.playRim(Math.min(1, events.rimImpact / 580));
          if (events.strongestImpact && events.rimImpact > 170) {
            this.spawnSparks(
              events.strongestImpact.x,
              events.strongestImpact.y,
              events.strongestImpact.nx,
              events.strongestImpact.ny,
              6,
              "#ffe08a"
            );
          }
          if (events.rimImpact > 280) {
            this.triggerShake(2.2, 0.12);
          }
        }
        if (events.obstacleImpact > 0) {
          this.ball.hitObstacle = true;
          this.ball.bounceCount += 1;
          if (events.hitObstacleId) {
            this.obstacleFlashes[events.hitObstacleId] = 0.28;
          }
          this.sound.playBumper(Math.min(1, events.obstacleImpact / 540));
          if (events.strongestImpact && events.obstacleImpact > 140) {
            this.spawnRing(events.strongestImpact.x, events.strongestImpact.y, 44, "#6ff4ff", 0.28);
            this.spawnSparks(
              events.strongestImpact.x,
              events.strongestImpact.y,
              events.strongestImpact.nx,
              events.strongestImpact.ny,
              8,
              "#6ff4ff"
            );
          }
          if (events.obstacleImpact > 340) {
            this.triggerShake(2.6, 0.14);
          }
        }
        if (events.playerImpact > 120) {
          this.ball.bounceCount += 1;
          this.sound.playBounce(Math.min(1, events.playerImpact / 720) * 0.72);
          if (events.strongestImpact) {
            this.spawnDust(events.strongestImpact.x, events.strongestImpact.y, 4);
          }
        }
        if (events.scored) {
          this.handleScore(events.scoredHoopSide);
        }

        // Record motion trail
        this.trail.push({ x: this.ball.x, y: this.ball.y });
        if (this.trail.length > 16) {
          this.trail.shift();
        }

        // Determine when shot finishes and spawn next ball
        const speed = Math.hypot(this.ball.vx, this.ball.vy);
        const onFloor = this.ball.y + this.ball.r >= CFG.FLOOR_Y - 2;
        if (this.ball.scoredThisShot) {
          this.ball.settleTimer += dt;
        } else if (onFloor && speed < 150) {
          this.ball.settleTimer += dt;
        } else if (this.ball.flightTime > CFG.SHOT_MAX_DURATION) {
          this.ball.settleTimer = CFG.SHOT_SETTLE_DELAY + 1;
        }

        if (this.ball.settleTimer >= (this.ball.scoredThisShot ? 0.65 : CFG.SHOT_SETTLE_DELAY)) {
          if (!this.ball.scoredThisShot && this.phase === "playing") {
            this.handleMiss();
          }
          if (
            this.phase === "playing" &&
            this.levelNumber === 2 &&
            this.shotsRemaining <= 0 &&
            !(this.level2Targets.left && this.level2Targets.right)
          ) {
            this.endGame("Out of Shots");
          } else if (this.phase === "playing") {
            this.resetBall(this.mode !== "free");
          }
        }
      }

      // Particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.rotSpeed) p.rot += p.rotSpeed * dt;
      }

      // Expanding shockwave rings
      for (let i = this.rings.length - 1; i >= 0; i--) {
        const rg = this.rings[i];
        rg.life -= dt;
        if (rg.life <= 0) {
          this.rings.splice(i, 1);
          continue;
        }
        const t = 1 - rg.life / rg.maxLife;
        rg.r = 8 + (rg.maxR - 8) * t;
      }

      // Floating callouts
      for (let i = this.callouts.length - 1; i >= 0; i--) {
        const c = this.callouts[i];
        c.life -= dt;
        c.y -= 36 * dt;
        if (c.life <= 0) {
          this.callouts.splice(i, 1);
        }
      }
    }

    loop(now) {
      const dt = Math.min(CFG.MAX_DT, Math.max(0.001, (now - this.lastFrame) / 1000));
      this.lastFrame = now;

      this.update(dt);
      this.renderer.render({
        time: this.time,
        phase: this.phase,
        player: this.player,
        ball: this.ball,
        hoop: this.hoop,
        hoops: this.hoops,
        obstacles:
          this.levelNumber >= 2 || this.levelStep >= 3
            ? this.obstacles.concat(this.movingObstacles)
            : this.obstacles,
        hazards: this.levelNumber >= 2 || this.levelStep >= 3 ? this.hazards : [],
        obstacleFlashes: this.obstacleFlashes,
        netWaves: this.netWaves,
        rimFlashes: this.rimFlashes,
        scoreFlashes: this.scoreFlashes,
        shakeTime: this.shakeTime,
        shakePower: this.shakePower,
        trail: this.trail,
        particles: this.particles,
        rings: this.rings,
        callouts: this.callouts,
        streak: this.streak,
        aiming: this.aiming,
        charging: this.player.charging,
        aimData: this.aimData,
        levelNumber: this.levelNumber,
        levelStep: this.levelStep,
        level2Targets: this.level2Targets,
        debugPhysics: this.debugPhysics
      });

      requestAnimationFrame(this.loop.bind(this));
    }
  }

  window.addEventListener("DOMContentLoaded", function () {
    BasketBounce.game = new Game();
  });
})(window);
