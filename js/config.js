(function (global) {
  "use strict";

  const BasketBounce = (global.BasketBounce = global.BasketBounce || {});

  BasketBounce.CONFIG = {
    // Virtual canvas dimensions (rendered crisply at devicePixelRatio)
    WIDTH: 960,
    HEIGHT: 600,
    FLOOR_Y: 516,
    WALL_LEFT: 24,
    WALL_RIGHT: 936,
    CEILING_Y: 18,

    // Basketball properties
    BALL_RADIUS: 21,
    BALL_SPAWN_X: 195,
    BALL_SPAWN_Y: 392,
    BALL_MIN_X: 135,
    BALL_MAX_X: 360,
    BALL_MIN_Y: 330,
    BALL_MAX_Y: 445,

    // Physics
    GRAVITY: 1380,          // px/s^2
    AIR_DRAG: 0.14,         // velocity damping per second
    BALL_MASS: 0.62,        // kg (regulation size 7 basketball)
    FLOOR_BOUNCE: 0.76,
    WALL_BOUNCE: 0.78,
    BOARD_BOUNCE: 0.68,
    RIM_BOUNCE: 0.72,
    PLAYER_BOUNCE: 0.72,
    FLOOR_FRICTION: 0.9,
    BALL_SPIN_GRIP: 0.34,   // spin-to-horizontal impulse transfer on bounce
    ROLLING_DECEL: 190,     // px/s^2 rolling resistance on hardwood floor
    MAX_BALL_SPEED: 1650,   // safety velocity clamp (prevents tunneling / corner pinch explosions)
    SUBSTEPS: 8,
    MAX_DT: 0.05,

    // Slingshot launch tuning
    POWER_SCALE: 5.9,
    MIN_DRAG: 22,
    MAX_DRAG: 175,
    MAX_LAUNCH_SPEED: 1220,

    // Hoop geometry (dual full-court hoops)
    HOOP_BASE_X: 828,
    HOOP_LEFT_X: 132,
    HOOP_RIGHT_X: 828,
    HOOP_BASE_Y: 268,

    // Court floor scoring zones
    THREE_PT_LEFT_X: 340,
    THREE_PT_RIGHT_X: 620,
    PAINT_WIDTH: 212,

    // Player character properties
    PLAYER_SPAWN_X: 300,
    PLAYER_MIN_X: 108,
    PLAYER_MAX_X: 852,
    PLAYER_SPEED: 305,
    PLAYER_JUMP_SPEED: -545,
    PLAYER_GRAVITY: 1480,
    PLAYER_HEIGHT: 102,
    PLAYER_CHARGE_RATE: 1.08,   // full charge in ~0.92s
    RIM_WIDTH: 84,
    RIM_RADIUS: 6,
    BOARD_OFFSET_X: 12,
    BOARD_WIDTH: 12,
    BOARD_HEIGHT: 130,
    BOARD_TOP_OFFSET: 100,  // above rimY
    NET_HEIGHT: 60,

    // Shot timeout & rules
    SHOT_MAX_DURATION: 5.8,
    SHOT_SETTLE_DELAY: 0.65,
    ARCADE_TIME: 60,
    CLASSIC_LIVES: 5,
    LEVEL_MAX_SHOTS: 10,
    LEVEL_2_TIME: 30,
    LEVEL_2_SHOTS: 8,

    // Scoring
    SCORE_BASE: 2,
    SCORE_SWISH_BONUS: 1,
    SCORE_BANK_BONUS: 1,
    SCORE_BOUNCE_BONUS: 2,
    SCORE_OBSTACLE_BONUS: 2,

    // Static rebound obstacles (angled deflectors & round bumpers for trick shots)
    OBSTACLES: [
      {
        id: "corner_left",
        type: "panel",
        x: 112,
        y: 88,
        w: 96,
        h: 16,
        angle: -0.52,       // angled to deflect high shots down toward left hoop
        restitution: 0.9
      },
      {
        id: "corner_right",
        type: "panel",
        x: 848,
        y: 88,
        w: 96,
        h: 16,
        angle: 0.52,        // angled to deflect high shots down toward right hoop
        restitution: 0.9
      },
      {
        id: "top_center",
        type: "panel",
        x: 480,
        y: 44,
        w: 116,
        h: 16,
        angle: 0,           // overhead bank board for high-arc trick shots
        restitution: 0.92
      },
      {
        id: "bumper_left",
        type: "bumper",
        x: 248,
        y: 428,
        r: 20,
        restitution: 1.05   // lively pinball-style rebound bumper
      },
      {
        id: "bumper_right",
        type: "bumper",
        x: 712,
        y: 428,
        r: 20,
        restitution: 1.05
      }
    ],

    // Moving obstacles (rebound blockers that challenge shot timing)
    MOVING_OBSTACLES: [
      {
        id: "mover_left",
        type: "panel",
        baseX: 350,
        baseY: 255,
        x: 350,
        y: 255,
        w: 18,
        h: 72,
        angle: 0,
        ampX: 0,
        ampY: 78,
        speed: 1.55,
        phase: 0,
        restitution: 0.94
      },
      {
        id: "mover_right",
        type: "panel",
        baseX: 610,
        baseY: 255,
        x: 610,
        y: 255,
        w: 18,
        h: 72,
        angle: 0,
        ampX: 0,
        ampY: 78,
        speed: 1.55,
        phase: Math.PI,
        restitution: 0.94
      }
    ],

    // Hazards (touching resets the shot, breaks streak, and costs a life in Classic)
    HAZARDS: [
      {
        id: "hazard_center",
        baseX: 480,
        baseY: 195,
        x: 480,
        y: 195,
        w: 76,
        h: 14,
        ampX: 52,
        ampY: 0,
        speed: 1.25,
        phase: 0
      }
    ],

    // Level 1: Two-step rebound tutorial layout
    LEVEL_1: {
      steps: [
        {
          id: 1,
          title: "STEP 1 / 2 · BANK REBOUND",
          hint: "Bounce off the backboard square into the hoop",
          targetType: "backboard"
        },
        {
          id: 2,
          title: "STEP 2 / 2 · OBSTACLE REBOUND",
          hint: "Redirect the ball off a cyan panel or bumper",
          targetType: "obstacle"
        }
      ]
    },

    // Modes
    MODES: {
      arcade: { id: "arcade", label: "Arcade" },
      classic: { id: "classic", label: "Classic" },
      free: { id: "free", label: "Free Play" }
    },

    STORAGE_PREFIX: "basket_bounce_best_"
  };
})(window);
