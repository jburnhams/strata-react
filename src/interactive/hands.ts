import type { HavokPhysicsWithBindings } from "@babylonjs/havok";
import type { Bodies, Body } from "./bodies";
import { classifyKhrJoint } from "./khr-physics";
import { add, cross, inverse, scale, sub, turned, type Vec } from "./glb";

// `sandbox.ts` on Havok's own API (`bodies.ts`); takes over from it when the player draws with Babylon Lite.
// What a person can do to any file with bodies, with nothing written for that file (Jonathan, 2026-12-25): take hold of
// it and drag or throw it, toss it, and work each joint. The controls come from the joints' own limits, so a drawer
// pulls, a lid opens and a rotor spins because the file says they slide, hinge and spin. Havok's constraint motors do
// the work: held at no speed with a little force they are the friction that keeps a drawer from gliding and a laptop's
// screen where it was put; asked for a speed they open and close. What joints cannot say (a pedal that lifts a lid, a
// fan's motor) is not here.
//
// **Anything on wheels is pushed** (Jonathan, 2026-12-25: a general vehicle mode): a joint that spins about a level axle
// with its wheel on the floor says so. The push is a second hand on the far end from the wheels, which lifts it when the
// wheels are all at one end (a barrow comes up off its legs) and walks it on, so steering is where the handles go. It
// holds with both hands, side by side: one would let a single wheel roll over.

const length = (v: Vec) => Math.hypot(...v);
const level = (v: Vec): Vec => {
  const flat: Vec = [v[0], 0, v[2]];
  return scale(flat, 1 / (length(flat) || 1));
};
const mean = (all: Vec[]) => scale(all.reduce(add, [0, 0, 0]), 1 / (all.length || 1));

/** -1 back towards rest (close, push), 1 away from it (open, pull, spin), 0 let it be. */
export type Drive = -1 | 0 | 1;

/** A moving part a person can work. */
export type Movable = { part: string; label: string; kind: "slide" | "hinge" | "turn" | "spin" };

const SPIN = 12; // radians a second
const G = 9.81;
const PACE = 1.6; // lengths of the thing a second, at most a walk
const WALK = 1.2; // metres a second
const TURNING = 0.8; // radians a second
const GRIP = 8; // how hard a heading is held, a second
const PULL = 7; // what the hand's spring makes of a lead: its stiffness over its damping, a second
const REST = 10; // seconds after the last touch at which a still-wobbling thing is left be

const words = (name: string) => {
  const said = name.replace(/[_-]+/g, " ").trim();
  return said.charAt(0).toUpperCase() + said.slice(1);
};

/** What a person pushing wants: on or back, and left (-1) or right (1). */
export type Push = { pedal: boolean; brake: boolean; turn: number };

/** The joints that are wheels: spinning about a level axle, with the wheel's underside at the floor. */
function wheelsOf(world: Bodies) {
  return world.joints.filter((j) => {
    if (classify(j).kind !== "spin" || Math.abs(j.axis[1]) > 0.3) return false;
    const { min, max } = world.bodies.get(j.child)!.bounds();
    return min[1] - world.floor < 0.1 * (max[1] - min[1]) + 0.01;
  });
}

type Joint = Bodies["joints"][number];
/** What a joint lets move, about or along its own first axis. */
const classify = (j: Joint) => {
  const { kind, min, max } = classifyKhrJoint(j.limits, [0]); // not its `axis`: ours is the direction
  return { kind, min, max };
};

/** `driven` is false for a vehicle's file: its joints are the rider's to work, and friction would fight them. */
export function sandbox(world: Bodies, driven: boolean, hk: HavokPhysicsWithBindings) {
  const all = world.joints.map((j) => ({ ...j, ...classify(j) }));
  const joints = new Map<string, (typeof all)[number]>();
  if (driven) for (const j of all) if (j.kind !== "fixed") joints.set(j.child, j);
  const bodies = [...world.bodies.values()];
  const mass = bodies.reduce((sum, b) => sum + b.mass, 0);
  const axisOf = (j: (typeof all)[number]) =>
    j.kind === "slide" ? hk.ConstraintAxis.LINEAR_X : hk.ConstraintAxis.ANGULAR_X;
  // What holds a joint still: a little more than gravity can pull it with, so it stays where it is put.
  const friction = (j: (typeof all)[number]) => {
    const m = world.bodies.get(j.child)!.mass;
    if (j.kind === "spin") return 0.002 * m;
    return j.kind === "slide" ? m * G * 1.1 : m * G * Math.max(j.arm, 0.02) * 1.2;
  };
  const motor = (j: (typeof all)[number], speed: number, force: number) => j.motor(axisOf(j), speed, force);
  // A little drag, as air and bearings give, so that a tossed or nudged thing comes to rest.
  if (driven) for (const b of bodies) b.damping(0.05, 0.3);
  let quiet = 0;
  const drives = new Map<string, Drive>();
  for (const j of joints.values()) motor(j, 0, friction(j));

  type Hold = { body: Body; local: Vec };
  let held: Hold | null = null;
  let to: Vec = [0, 0, 0];

  const wheels = driven ? wheelsOf(world) : [];
  // What is pushed: the part nothing is jointed under (a chair's base, not its heavier seat), else the heaviest.
  const hung = new Set(all.filter((j) => j.kind !== "fixed").map((j) => j.child));
  const chassis = [...world.bodies]
    .filter(([name]) => !wheels.some((w) => w.child === name))
    .sort(([a, x], [b, y]) => Number(hung.has(a)) - Number(hung.has(b)) || y.mass - x.mass)[0]?.[1];
  const rolls = !!wheels.length && !!chassis?.mass;
  // What turns freely about an upright axis and carries no wheel (a chair's seat): taken round with the push, or the
  // base turns under it and the thing seen stays where it was. A castor, which carries wheels, is left to trail.
  const carries = (part: string): boolean =>
    wheels.some((w) => w.child === part) || all.some((j) => j.parent === part && carries(j.child));
  const swivels = all
    .filter((j) => j.kind !== "slide" && j.kind !== "fixed" && Math.abs(j.axis[1]) > 0.9 && !carries(j.child))
    .map((j) => world.bodies.get(j.child)!);
  /** Where `way`, a direction kept in a body's own terms, points along the ground, as an angle. */
  const headingOf = (body: Body, way: Vec) => {
    const now = turned(way, body.turn());
    return Math.atan2(now[0], now[2]);
  };
  const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
  const where = (grip: Hold) => grip.body.out(grip.local);
  /** A spring from the held point to `goal`, no stronger than a few times the thing's weight. */
  const pull = (grip: Hold, goal: Vec, share = 1) => {
    const { body } = grip;
    const at = where(grip);
    const velocity = add(body.velocity(), cross(body.spin(), sub(at, body.at())));
    // Damping is capped by the held part's own mass, or a light key on a heavy base would shake itself apart.
    const damping = Math.min(28 * mass, (0.3 * body.mass) / world.dt) * share;
    let force = sub(scale(sub(goal, at), 200 * mass * share), scale(velocity, damping));
    const most = 4 * G * mass * share;
    if (length(force) > most) force = scale(force, most / length(force));
    body.impulse(scale(force, world.dt), at);
  };

  type Pusher = { grips: Hold[]; ahead: Vec; height: number; long: number; apart: number; oneEnd: boolean };
  /** Each swivel, and the way ahead in its own terms when hands were laid on. */
  type Swivel = { part: Body; ahead: Vec };
  let pusher: (Pusher & { yaw: number; swivels: Swivel[] }) | null = null;
  /** Takes hold of the end away from the wheels, or one end across the axles when the wheels are all round. */
  const takeHandles = () => {
    const { min, max } = chassis!.bounds();
    const middle = scale(add(min, max), 0.5);
    const size = sub(max, min);
    const long = Math.max(size[0], size[2]);
    const axles = mean(wheels.map((w) => world.bodies.get(w.child)!.at()));
    let ahead: Vec = [axles[0] - middle[0], 0, axles[2] - middle[2]];
    const oneEnd = length(ahead) > 0.15 * long;
    if (!oneEnd) ahead = cross(wheels[0]!.axis, [0, 1, 0]);
    ahead = level(ahead);
    const half = (Math.abs(ahead[0]) * size[0] + Math.abs(ahead[2]) * size[2]) / 2;
    const at = sub(middle, scale(ahead, half));
    const across = (Math.abs(ahead[2]) * size[0] + Math.abs(ahead[0]) * size[2]) / 2;
    const apart = 0.8 * across;
    const side = cross([0, 1, 0], ahead);
    const grips = [1, -1].map((way): Hold => ({
      body: chassis!,
      local: chassis!.into(add(at, scale(side, way * apart))),
    }));
    // The way ahead is kept as the chassis's own direction, so the hands turn with it and never twist it.
    const forward = turned(ahead, inverse(chassis!.turn()));
    const height = at[1] + (oneEnd ? 0.15 * long : 0);
    const round = swivels.map((part) => ({ part, ahead: turned(ahead, inverse(part.turn())) }));
    return { grips, ahead: forward, height, long, apart, oneEnd, yaw: Math.atan2(ahead[0], ahead[2]), swivels: round };
  };
  const walk = (want: Push) => {
    const speed = want.pedal ? 1 : want.brake ? -0.6 : 0;
    if (!speed && !want.turn) {
      pusher = null;
      return;
    }
    const p = (pusher ??= takeHandles());
    const at = mean(p.grips.map(where));
    const ahead = level(turned(p.ahead, chassis!.turn()));
    const across = cross([0, 1, 0], ahead);
    // Held a little way on from where the handles are: the spring turns that lead into a walk. Wheels at one end are
    // steered by where the handles go (to the left, to turn right); wheels all round are turned where they stand
    // and held to that heading, or a chair's castors walk it round in an arc.
    const pace = Math.min(WALK, PACE * p.long);
    let goal = add(at, scale(ahead, (speed * pace) / PULL));
    if (p.oneEnd) goal = add(goal, scale(across, (want.turn * TURNING * p.long) / PULL));
    else {
      const heading = Math.atan2(ahead[0], ahead[2]);
      const wanted = p.yaw - want.turn * TURNING * world.dt - heading;
      // Never more than a little ahead of a thing that is stuck.
      const off = Math.max(-0.4, Math.min(0.4, wrap(wanted)));
      p.yaw = heading + off;
      const spin = chassis!.spin();
      chassis!.setSpin([spin[0], off * GRIP, spin[2]]);
    }
    const rate = chassis!.spin()[1];
    for (const { part, ahead: way } of p.swivels) {
      const off = wrap(Math.atan2(ahead[0], ahead[2]) - headingOf(part, way));
      const spin = part.spin();
      part.setSpin([spin[0], rate + off * GRIP, spin[2]]);
    }
    goal = [goal[0], p.height, goal[2]];
    p.grips.forEach((grip, k) => pull(grip, add(goal, scale(across, (k ? -1 : 1) * p.apart)), 0.5));
  };

  return {
    /** Whether it has wheels on the floor to be pushed on. */
    rolls,
    movables: [...joints.values()].map((j): Movable => ({
      part: j.child,
      label: words(j.child),
      // A hinge that goes both ways from rest is turned, not opened.
      kind: j.kind === "hinge" && j.min < 0 && j.max > 0 ? "turn" : (j.kind as Movable["kind"]),
    })),
    drive(part: string, way: Drive) {
      const j = joints.get(part);
      if (!j) return;
      quiet = 0;
      drives.set(part, way);
      const range = Number.isFinite(j.max - j.min) ? j.max - j.min : 0;
      // The whole travel in about half a second; a spin keeps going.
      const speed = j.kind === "spin" ? SPIN * (way > 0 ? 1 : 0) : way * range * 2;
      const force = way === 0 ? friction(j) : friction(j) * 3 + (j.kind === "spin" ? 0.5 : 2);
      motor(j, speed, force);
    },
    /** Takes hold of a part at a point in the world; false for a part that cannot move. */
    grab(part: string, at: Vec): boolean {
      const found = world.bodies.get(part);
      // A part fixed to the world holds its place.
      if (!found?.mass) return false;
      held = { body: found, local: found.into(at) };
      to = at;
      return true;
    },
    move(at: Vec) {
      if (held) to = at;
    },
    release() {
      held = null;
    },
    holding: () => !!held,
    /** Throws everything up to about its own size, with a turn to it. */
    toss(height: number) {
      quiet = 0;
      const up = Math.sqrt(2 * G * height);
      for (const b of bodies) {
        if (!b.mass) continue;
        b.setVelocity([0.15 * up, up, 0.1 * up]);
        b.setSpin([1.5, 0.5, 1]);
      }
    },
    /** Before each step: the pull of the hand, a spring from the held point to where the pointer is, and of a push. */
    step(want?: Push) {
      quiet = held || pusher ? 0 : quiet + world.dt;
      if (rolls && want) walk(want);
      if (held) pull(held, to);
    },
    /** Whether something is still under way. */
    moving: () =>
      !!held ||
      [...drives].some(([part, way]) => way !== 0 && joints.get(part)!.kind === "spin") ||
      (quiet < REST && bodies.some((b) => b.mass > 0 && (length(b.velocity()) > 0.03 || length(b.spin()) > 0.1))),
  };
}
