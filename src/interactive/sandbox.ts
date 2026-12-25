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

/** -1 back towards rest (close, push), 1 away from it (open, pull, spin), 0 let it be. */
export type Drive = -1 | 0 | 1;

/** A moving part a person can work. */
export type Movable = { part: string; label: string; kind: "slide" | "hinge" | "turn" | "spin" };

const SPIN = 12; // radians a second
const G = 9.81;
const REST = 10; // seconds after the last touch at which a still-wobbling thing is left be

const words = (name: string) => {
  const said = name.replace(/[_-]+/g, " ").trim();
  return said.charAt(0).toUpperCase() + said.slice(1);
};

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

  let held: { body: PhysicsBody; mass: number; local: Vector3 } | null = null;
  let to = Vector3.Zero();

  return {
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
    /** Before each step: the pull of the hand, a spring from the held point to where the pointer is. */
    step() {
      quiet = held ? 0 : quiet + world.dt;
      if (!held) return;
      const { body, local } = held;
      const node = body.transformNode;
      const at = Vector3.TransformCoordinates(local, node.computeWorldMatrix(true));
      const spin = body.getAngularVelocity();
      const velocity = body.getLinearVelocity().add(Vector3.Cross(spin, at.subtract(node.absolutePosition)));
      // Damping is capped by the held part's own mass, or a light key on a heavy base would shake itself apart.
      const damping = Math.min(28 * mass, (0.3 * held.mass) / world.dt);
      const force = to
        .subtract(at)
        .scale(200 * mass)
        .subtract(velocity.scale(damping));
      const most = 4 * G * mass;
      if (force.length() > most) force.normalize().scaleInPlace(most);
      body.applyImpulse(force.scale(world.dt), at);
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
