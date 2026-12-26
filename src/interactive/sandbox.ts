import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import type { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody.js";
import { PhysicsConstraintAxis, PhysicsConstraintMotorType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin.js";
import type { Joint, World } from "./physics";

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
function wheelsOf(world: World) {
  return world.joints.filter((j) => {
    const node = world.bodies.get(j.child)!.node;
    if (j.kind !== "spin" || Math.abs(j.axis.y) > 0.3) return false;
    const { min, max } = node.getHierarchyBoundingVectors(true);
    return min.y - world.floor < 0.1 * (max.y - min.y) + 0.01;
  });
}

/** `driven` is false for a vehicle's file: its joints are the rider's to work, and friction would fight them. */
export function sandbox(world: World, driven: boolean) {
  const joints = new Map<string, Joint>();
  if (driven) for (const j of world.joints) if (j.kind !== "fixed") joints.set(j.child, j);
  const bodies = [...world.bodies.values()];
  const mass = bodies.reduce((sum, b) => sum + b.mass, 0);
  const axisOf = (j: Joint) => (j.kind === "slide" ? PhysicsConstraintAxis.LINEAR_X : PhysicsConstraintAxis.ANGULAR_X);
  // What holds a joint still: a little more than gravity can pull it with, so it stays where it is put.
  const friction = (j: Joint) => {
    const m = world.bodies.get(j.child)!.mass;
    if (j.kind === "spin") return 0.002 * m;
    return j.kind === "slide" ? m * G * 1.1 : m * G * Math.max(j.arm, 0.02) * 1.2;
  };
  const motor = (j: Joint, speed: number, force: number) => {
    j.constraint.setAxisMotorType(axisOf(j), PhysicsConstraintMotorType.VELOCITY);
    j.constraint.setAxisMotorTarget(axisOf(j), speed);
    j.constraint.setAxisMotorMaxForce(axisOf(j), force);
  };
  // A little drag, as air and bearings give, so that a tossed or nudged thing comes to rest.
  if (driven)
    for (const b of bodies) {
      b.body.setLinearDamping(0.05);
      b.body.setAngularDamping(0.3);
    }
  let quiet = 0;
  const drives = new Map<string, Drive>();
  for (const j of joints.values()) motor(j, 0, friction(j));

  type Hold = { body: PhysicsBody; mass: number; local: Vector3 };
  let held: Hold | null = null;
  let to = Vector3.Zero();

  const wheels = driven ? wheelsOf(world) : [];
  // What is pushed: the part nothing is jointed under (a chair's base, not its heavier seat), else the heaviest.
  const hung = new Set(world.joints.filter((j) => j.kind !== "fixed").map((j) => j.child));
  const chassis = [...world.bodies]
    .filter(([name]) => !wheels.some((w) => w.child === name))
    .sort(([a, x], [b, y]) => Number(hung.has(a)) - Number(hung.has(b)) || y.mass - x.mass)[0]?.[1];
  const rolls = !!wheels.length && !!chassis?.mass;
  // What turns freely about an upright axis and carries no wheel (a chair's seat): taken round with the push, or the
  // base turns under it and the thing seen stays where it was. A castor, which carries wheels, is left to trail.
  const carries = (part: string): boolean =>
    wheels.some((w) => w.child === part) || world.joints.some((j) => j.parent === part && carries(j.child));
  const swivels = world.joints
    .filter((j) => j.kind !== "slide" && j.kind !== "fixed" && Math.abs(j.axis.y) > 0.9 && !carries(j.child))
    .map((j) => world.bodies.get(j.child)!);
  /** Where `way`, a direction kept in a body's own terms, points along the ground, as an angle. */
  const headingOf = ({ node }: { node: PhysicsBody["transformNode"] }, way: Vector3) => {
    const now = Vector3.TransformNormal(way, node.computeWorldMatrix(true));
    return Math.atan2(now.x, now.z);
  };
  const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
  const where = (grip: Hold) =>
    Vector3.TransformCoordinates(grip.local, grip.body.transformNode.computeWorldMatrix(true));
  /** A spring from the held point to `goal`, no stronger than a few times the thing's weight. */
  const pull = ({ body, mass: own, local }: Hold, goal: Vector3, share = 1) => {
    const node = body.transformNode;
    const at = where({ body, mass: own, local });
    const spin = body.getAngularVelocity();
    const velocity = body.getLinearVelocity().add(Vector3.Cross(spin, at.subtract(node.absolutePosition)));
    // Damping is capped by the held part's own mass, or a light key on a heavy base would shake itself apart.
    const damping = Math.min(28 * mass, (0.3 * own) / world.dt) * share;
    const force = goal
      .subtract(at)
      .scale(200 * mass * share)
      .subtract(velocity.scale(damping));
    const most = 4 * G * mass * share;
    if (force.length() > most) force.normalize().scaleInPlace(most);
    body.applyImpulse(force.scale(world.dt), at);
  };

  type Pusher = { grips: Hold[]; ahead: Vector3; height: number; long: number; apart: number; oneEnd: boolean };
  /** Each swivel, and the way ahead in its own terms when hands were laid on. */
  type Swivel = { part: (typeof swivels)[number]; ahead: Vector3 };
  let pusher: (Pusher & { yaw: number; swivels: Swivel[] }) | null = null;
  /** Takes hold of the end away from the wheels, or one end across the axles when the wheels are all round. */
  const takeHandles = () => {
    const { min, max } = chassis!.node.getHierarchyBoundingVectors(true);
    const middle = min.add(max).scale(0.5);
    const size = max.subtract(min);
    const long = Math.max(size.x, size.z);
    const axles = wheels
      .reduce((sum, w) => sum.addInPlace(world.bodies.get(w.child)!.node.absolutePosition), Vector3.Zero())
      .scaleInPlace(1 / wheels.length);
    let ahead = new Vector3(axles.x - middle.x, 0, axles.z - middle.z);
    const oneEnd = ahead.length() > 0.15 * long;
    if (!oneEnd) ahead = Vector3.Cross(wheels[0]!.axis, Vector3.Up());
    ahead.normalize();
    const half = (Math.abs(ahead.x) * size.x + Math.abs(ahead.z) * size.z) / 2;
    const at = middle.subtract(ahead.scale(half));
    const across = (Math.abs(ahead.z) * size.x + Math.abs(ahead.x) * size.z) / 2;
    const apart = 0.8 * across;
    const side = Vector3.Cross(Vector3.Up(), ahead);
    const into = chassis!.node.computeWorldMatrix(true).clone().invert();
    const grips = [1, -1].map((way): Hold => ({
      body: chassis!.body,
      mass: chassis!.mass,
      local: Vector3.TransformCoordinates(at.add(side.scale(way * apart)), into),
    }));
    // The way ahead is kept as the chassis's own direction, so the hands turn with it and never twist it.
    const forward = Vector3.TransformNormal(ahead, into);
    const height = at.y + (oneEnd ? 0.15 * long : 0);
    const turned = swivels.map((part) => ({
      part,
      ahead: Vector3.TransformNormal(ahead, part.node.computeWorldMatrix(true).clone().invert()),
    }));
    return { grips, ahead: forward, height, long, apart, oneEnd, yaw: Math.atan2(ahead.x, ahead.z), swivels: turned };
  };
  const walk = (want: Push) => {
    const speed = want.pedal ? 1 : want.brake ? -0.6 : 0;
    if (!speed && !want.turn) {
      pusher = null;
      return;
    }
    const p = (pusher ??= takeHandles());
    const at = where(p.grips[0]!).addInPlace(where(p.grips[1]!)).scaleInPlace(0.5);
    const ahead = Vector3.TransformNormal(p.ahead, chassis!.node.computeWorldMatrix(true));
    ahead.y = 0;
    ahead.normalize();
    const across = Vector3.Cross(Vector3.Up(), ahead);
    // Held a little way on from where the handles are: the spring turns that lead into a walk. Wheels at one end are
    // steered by where the handles go (to the left, to turn right); wheels all round are turned where they stand
    // and held to that heading, or a chair's castors walk it round in an arc.
    const pace = Math.min(WALK, PACE * p.long);
    const goal = at.add(ahead.scale((speed * pace) / PULL));
    if (p.oneEnd) goal.addInPlace(across.scale((want.turn * TURNING * p.long) / PULL));
    else {
      const heading = Math.atan2(ahead.x, ahead.z);
      const wanted = p.yaw - want.turn * TURNING * world.dt - heading;
      // Never more than a little ahead of a thing that is stuck.
      const off = Math.max(-0.4, Math.min(0.4, wrap(wanted)));
      p.yaw = heading + off;
      const spin = chassis!.body.getAngularVelocity();
      chassis!.body.setAngularVelocity(new Vector3(spin.x, off * GRIP, spin.z));
    }
    const rate = chassis!.body.getAngularVelocity().y;
    for (const { part, ahead: way } of p.swivels) {
      const off = wrap(Math.atan2(ahead.x, ahead.z) - headingOf(part, way));
      const spin = part.body.getAngularVelocity();
      part.body.setAngularVelocity(new Vector3(spin.x, rate + off * GRIP, spin.z));
    }
    goal.y = p.height;
    p.grips.forEach((grip, k) => pull(grip, goal.add(across.scale((k ? -1 : 1) * p.apart)), 0.5));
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
    grab(part: string, at: Vector3): boolean {
      const found = world.bodies.get(part);
      // A part fixed to the world holds its place.
      if (!found?.mass) return false;
      const local = Vector3.TransformCoordinates(at, found.node.computeWorldMatrix(true).clone().invert());
      held = { body: found.body, mass: found.mass, local };
      to = at.clone();
      return true;
    },
    move(at: Vector3) {
      if (held) to = at.clone();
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
        b.body.setLinearVelocity(new Vector3(0.15 * up, up, 0.1 * up));
        b.body.setAngularVelocity(new Vector3(1.5, 0.5, 1));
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
      (quiet < REST &&
        bodies.some(
          (b) =>
            b.mass > 0 && (b.body.getLinearVelocity().length() > 0.03 || b.body.getAngularVelocity().length() > 0.1),
        )),
  };
}
