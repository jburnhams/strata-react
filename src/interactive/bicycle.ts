import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { World } from "./physics";

// The rider of a bicycle: the muscles and balance a file cannot hold. The file says which body is which
// (`scenes[].extras.strata.vehicle`) and this turns a person's wishes (pedal, brake, lean left or right) into torques:
// legs on the crank, a chain that drives the rear wheel only forwards, a lever that drags the rear wheel, and steering
// that catches the lean and so turns (a bicycle turns by leaning). Below walking pace a foot goes down. The gains were
// found by riding the USDCraft bicycle in Havok (the threedee USDCraft trial).

export type Vehicle = {
  kind: "bicycle";
  forward?: [number, number, number];
  frame: string;
  steer: string;
  crank: string;
  rearWheel: string;
  pedals?: string[];
  brakeLever?: string;
  chainRatio?: number;
  brakeTorque?: number;
};

/** What the rider wants now. `turn` is -1 (left) to 1 (right). */
export type Ride = { pedal: boolean; brake: boolean; turn: number };

export type RideState = { speed: number; lean: number; heading: number; fallen: boolean };

export function readVehicle(value: unknown): Vehicle | null {
  const v = value as Partial<Vehicle> | undefined;
  return v?.kind === "bicycle" && v.frame && v.steer && v.crank && v.rearWheel ? (v as Vehicle) : null;
}

const CADENCE = 4.6; // radians a second of crank
const LEAN = 0.11;
const FOOT = 150;
const UP = Vector3.Up();
const clamp = (v: number, limit: number) => Math.max(-limit, Math.min(limit, v));

export function rider(world: World, vehicle: Vehicle) {
  const { dt } = world;
  const part = (name: string) => {
    const found = world.bodies.get(name);
    if (!found) throw new Error(`The bicycle has no part called ${name}.`);
    return found;
  };
  const joint = (child: string) => {
    const found = world.joints.find((j) => j.child === child);
    if (!found) throw new Error(`The bicycle's ${child} has no joint.`);
    return found;
  };
  // Directions are held in each part's own frame, so the file may point the bicycle anywhere.
  const local = (name: string, v: Vector3) =>
    v.applyRotationQuaternion(Quaternion.Inverse(part(name).node.rotationQuaternion!));
  const turned = (name: string, v: Vector3) => v.applyRotationQuaternion(part(name).node.rotationQuaternion!);
  const forward = Vector3.FromArray(vehicle.forward ?? [0, 0, 1]).normalize();
  const left = Vector3.Cross(UP, forward);
  const frame = part(vehicle.frame).body;
  const names = [vehicle.frame, vehicle.steer, vehicle.crank, vehicle.rearWheel, ...(vehicle.pedals ?? [])];
  const forwards = new Map(names.map((n) => [n, local(n, forward)]));
  const lefts = new Map(names.map((n) => [n, local(n, left)]));
  const frameUp = local(vehicle.frame, UP);
  const head = joint(vehicle.steer).axis;
  const headAxis = local(vehicle.frame, head.y < 0 ? head.scale(-1) : head);
  const lever = vehicle.brakeLever ? local(vehicle.steer, joint(vehicle.brakeLever).axis) : null;
  const rest = lever
    ? Quaternion.Inverse(part(vehicle.steer).node.rotationQuaternion!).multiply(
        part(vehicle.brakeLever!).node.rotationQuaternion!,
      )
    : null;

  const speedOf = (name: string) => part(name).body.getAngularVelocity();
  const within = (child: string, axis: Vector3) =>
    Vector3.Dot(speedOf(child).subtract(speedOf(joint(child).parent)), axis);
  const push = (name: string, axis: Vector3, torque: number) =>
    part(name).body.applyAngularImpulse(axis.scale(torque * dt));
  const between = (child: string, axis: Vector3, torque: number) => {
    push(child, axis, torque);
    push(joint(child).parent, axis, -torque);
  };

  function state() {
    const ahead = turned(vehicle.frame, forwards.get(vehicle.frame)!);
    const flat = new Vector3(ahead.x, 0, ahead.z).normalize();
    const lean = Math.asin(clamp(Vector3.Dot(turned(vehicle.frame, frameUp), Vector3.Cross(UP, flat)), 1));
    const velocity = frame.getLinearVelocity();
    return {
      speed: Math.hypot(velocity.x, velocity.z),
      lean, // positive to the left
      heading: Math.atan2(flat.x, flat.z),
      fallen: Math.abs(lean) > 1,
    };
  }

  let before: number | null = null;
  function step(want: Ride) {
    const s = state();
    const across = turned(vehicle.frame, lefts.get(vehicle.frame)!);
    const axis = turned(vehicle.frame, headAxis);
    const straight = turned(vehicle.frame, lefts.get(vehicle.frame)!);
    const barred = turned(vehicle.steer, lefts.get(vehicle.steer)!);
    const steer = Math.atan2(Vector3.Dot(Vector3.Cross(straight, barred), axis), Vector3.Dot(straight, barred));
    const rate = before === null ? 0 : (s.lean - before) / dt;
    before = s.lean;
    const target = -LEAN * clamp(want.turn, 1);

    const crank = within(vehicle.crank, across);
    const wheel = within(vehicle.rearWheel, across);
    const ratio = vehicle.chainRatio ?? 2.4;
    const legs = want.pedal ? clamp(12 * (CADENCE - crank), 25) : clamp(-1.5 * crank, 3);
    const chain = 1.5 * Math.max(0, ratio * crank - wheel);
    between(vehicle.crank, across, legs - ratio * chain);
    let squeeze = want.brake ? 0.33 : 0;
    if (lever && rest) {
      const hinge = turned(vehicle.steer, lever);
      const now = Quaternion.Inverse(part(vehicle.steer).node.rotationQuaternion!).multiply(
        part(vehicle.brakeLever!).node.rotationQuaternion!,
      );
      const moved = now.multiply(Quaternion.Inverse(rest));
      const angle = 2 * Math.asin(clamp(moved.x * lever.x + moved.y * lever.y + moved.z * lever.z, 1));
      between(vehicle.brakeLever!, hinge, 0.5 * (squeeze - angle) - 0.01 * within(vehicle.brakeLever!, hinge));
      squeeze = Math.max(0, angle);
    }
    // The brake bites as hard as the lever is pulled.
    between(vehicle.rearWheel, across, chain - (vehicle.brakeTorque ?? 2.5) * (squeeze / 0.33) * Math.tanh(wheel));
    const catching = clamp(3.5 * (s.lean - target) + 0.5 * rate, 0.7);
    between(vehicle.steer, axis, 12 * (catching - steer) - 1.5 * within(vehicle.steer, axis));
    for (const pedal of vehicle.pedals ?? []) {
      const toe = turned(pedal, forwards.get(pedal)!);
      const tilt = Math.atan2(
        -Vector3.Dot(toe, turned(vehicle.frame, frameUp)),
        Vector3.Dot(toe, turned(vehicle.frame, forwards.get(vehicle.frame)!)),
      );
      const torque = -0.08 * tilt - 0.006 * Vector3.Dot(speedOf(pedal).subtract(speedOf(vehicle.frame)), across);
      push(pedal, across, torque);
      push(vehicle.frame, across, -torque);
    }
    // A rider who is braking puts it down sooner: the steering catches little at that pace.
    if (s.speed < (want.brake ? 2 : 0.8) && Math.abs(s.lean) < 0.6) {
      const ahead = turned(vehicle.frame, forwards.get(vehicle.frame)!);
      const roll = Vector3.Dot(speedOf(vehicle.frame), ahead);
      // Leaning left is a turn about the forward axis, negative: the foot pushes it back up.
      push(vehicle.frame, ahead, FOOT * s.lean - 12 * roll);
    }
    world.step();
  }
  return { step, state };
}
