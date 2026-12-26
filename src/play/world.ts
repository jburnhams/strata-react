import type Rapier from "@dimforge/rapier2d-deterministic-compat";

// One round body on a stage, run live in Rapier 2D. The step, the damping, the rule for what counts as a hit and the give on
// landing are those of strata-etch's baker, so what is thrown by hand behaves as the baked animation does.

/** The stage in the drawing's pixels, and where the thing starts, in metres from the left edge and up from the floor. */
export type LiveScene = {
  width: number;
  height: number;
  /** Pixels from the top. */
  floor: number;
  pixelsPerMetre: number;
  /** m/s². Default 9.81. */
  gravity?: number;
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  spin?: number;
};

/** A round thing: metres, kilograms. */
export type LiveBody = {
  radius: number;
  mass: number;
  friction?: number;
  restitution?: number;
  linearDamping?: number;
  angularDamping?: number;
  /** How far it flattens on landing. */
  squash?: { perMetrePerSecond: number; max: number; seconds: number } | null;
};

/** Where to draw it: stage pixels, degrees clockwise, and how flat (negative is stretched). */
export type Pose = { x: number; y: number; angle: number; squash: number };

const STEP = 1 / 240;
/** Slower than this into a surface is rolling or settling, not a hit. */
const IMPACT = 0.35;
/** The fastest a hand can move it, m/s. */
const FASTEST = 12;

const limit = (v: number) => Math.max(-FASTEST, Math.min(FASTEST, v));

export function createWorld(rapier: typeof Rapier, scene: LiveScene, body: LiveBody, onHit: (speed: number) => void) {
  const scale = scene.pixelsPerMetre;
  const width = scene.width / scale;
  const ceiling = scene.floor / scale;
  const radius = body.radius;
  const friction = body.friction ?? 0.6;
  const restitution = body.restitution ?? 0.8;
  const world = new rapier.World({ x: 0, y: -(scene.gravity ?? 9.81) });
  world.timestep = STEP;
  const wall = (x: number, y: number, hx: number, hy: number) =>
    world.createCollider(
      rapier.ColliderDesc.cuboid(hx, hy).setTranslation(x, y).setFriction(friction).setRestitution(restitution),
    );
  wall(width / 2, -0.5, width / 2 + 1, 0.5);
  wall(width / 2, ceiling + 0.5, width / 2 + 1, 0.5);
  wall(-0.5, ceiling / 2, 0.5, ceiling / 2 + 1);
  wall(width + 0.5, ceiling / 2, 0.5, ceiling / 2 + 1);
  const ball = world.createRigidBody(
    rapier.RigidBodyDesc.dynamic()
      .setLinearDamping(body.linearDamping ?? 0.4)
      .setAngularDamping(body.angularDamping ?? 0.8)
      .setCcdEnabled(true),
  );
  world.createCollider(
    rapier.ColliderDesc.ball(radius).setMass(body.mass).setFriction(friction).setRestitution(restitution),
    ball,
  );

  let angle = 0;
  let still = 0;
  let owed = 0;
  let before = { x: 0, y: 0 };
  // Where the hand is, while it holds the thing.
  let held: { x: number; y: number } | null = null;
  // Seconds into the give of the last landing: the world waits while it flattens and springs back.
  let give: { at: number; amount: number; seconds: number } | null = null;

  function reset() {
    ball.setTranslation({ x: scene.x, y: scene.y }, true);
    ball.setLinvel({ x: scene.vx ?? 0, y: scene.vy ?? 0 }, true);
    ball.setAngvel(scene.spin ?? 0, true);
    before = { x: scene.vx ?? 0, y: scene.vy ?? 0 };
    angle = 0;
    still = 0;
    held = null;
    give = null;
  }
  reset();

  function flatness() {
    if (!give) return 0;
    const { at, amount, seconds } = give;
    const points = [
      [0, 0],
      [seconds / 2, amount],
      [seconds, 0],
      [seconds + 0.07, -0.3 * amount],
      [seconds + 0.15, 0],
    ] as const;
    for (let i = 1; i < points.length; i++) {
      const [t, v] = points[i]!;
      const [s, u] = points[i - 1]!;
      if (at < t) return u + ((v - u) * (at - s)) / (t - s);
    }
    return 0;
  }

  function step() {
    if (give) {
      give.at += STEP;
      if (give.at < give.seconds) return;
      if (give.at > give.seconds + 0.15) give = null;
    }
    if (held) {
      const p = ball.translation();
      ball.setLinvel({ x: limit((held.x - p.x) * 25), y: limit((held.y - p.y) * 25) }, true);
    }
    angle += ball.angvel() * STEP;
    world.step();
    const v = ball.linvel();
    const p = ball.translation();
    if (!held) {
      // Stopped or turned round next to a surface it was moving into.
      const near = radius + 0.03;
      const into = (was: number, is: number, low: number, high: number) =>
        (was < -IMPACT && is > -0.05 && low < near) || (was > IMPACT && is < 0.05 && high < near) ? Math.abs(was) : 0;
      const down = into(before.y, v.y, p.y, ceiling - p.y);
      const across = into(before.x, v.x, p.x, width - p.x);
      const speed = Math.max(down, across);
      if (speed) {
        onHit(speed);
        const squash = body.squash;
        if (squash && before.y < 0 && down) {
          const amount = Math.min(squash.max, down * squash.perMetrePerSecond);
          give = { at: 0, amount, seconds: squash.seconds * (0.5 + (0.5 * amount) / (squash.max || 1)) };
        }
      }
    }
    before = { x: v.x, y: v.y };
    still = !held && !give && Math.hypot(v.x, v.y) < 0.03 && Math.abs(ball.angvel()) * radius < 0.03 ? still + 1 : 0;
  }

  const metres = (x: number, y: number) => ({ x: x / scale, y: (scene.floor - y) / scale });
  return {
    /** Runs `seconds` of the world, in whole steps. */
    advance(seconds: number) {
      owed += seconds;
      for (; owed >= STEP; owed -= STEP) step();
    },
    pose(): Pose {
      const p = ball.translation();
      return { x: p.x * scale, y: scene.floor - p.y * scale, angle: (-angle * 180) / Math.PI, squash: flatness() };
    },
    /** Nothing more will move until it is touched. */
    resting: () => still > 60,
    /** Takes hold at a point in stage pixels, if the point is on or just beside the thing. */
    grab(x: number, y: number) {
      const at = metres(x, y);
      const p = ball.translation();
      if (Math.hypot(at.x - p.x, at.y - p.y) > radius * 1.5) return false;
      held = at;
      give = null;
      still = 0;
      return true;
    },
    move(x: number, y: number) {
      if (held) held = metres(x, y);
    },
    release() {
      held = null;
    },
    /** Sends it off at `vx`, `vy` m/s (up is positive). */
    throw(vx: number, vy: number) {
      held = null;
      still = 0;
      ball.setLinvel({ x: vx, y: vy }, true);
      ball.setAngvel(-vx / radius / 2, true);
      before = { x: vx, y: vy };
    },
    reset,
    free: () => world.free(),
  };
}

export type World = ReturnType<typeof createWorld>;
