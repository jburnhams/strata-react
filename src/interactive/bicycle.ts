import type { Bodies } from "./bodies";
import { cross, dot, inverse, scale, sub, times, turned as spun, type Vec } from "./glb";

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
const UP: Vec = [0, 1, 0];
const clamp = (v: number, limit: number) => Math.max(-limit, Math.min(limit, v));
const unit = (v: Vec) => scale(v, 1 / (Math.hypot(...v) || 1));

export function rider(world: Bodies, vehicle: Vehicle) {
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
  const local = (name: string, v: Vec) => spun(v, inverse(part(name).turn()));
  const turned = (name: string, v: Vec) => spun(v, part(name).turn());
  const forward = unit(vehicle.forward ?? [0, 0, 1]);
  const left = cross(UP, forward);
  const frame = part(vehicle.frame);
  const names = [vehicle.frame, vehicle.steer, vehicle.crank, vehicle.rearWheel, ...(vehicle.pedals ?? [])];
  const forwards = new Map(names.map((n) => [n, local(n, forward)]));
  const lefts = new Map(names.map((n) => [n, local(n, left)]));
  const frameUp = local(vehicle.frame, UP);
  const head = joint(vehicle.steer).axis;
  const headAxis = local(vehicle.frame, head[1] < 0 ? scale(head, -1) : head);
  const lever = vehicle.brakeLever ? local(vehicle.steer, joint(vehicle.brakeLever).axis) : null;
  const rest = lever ? times(inverse(part(vehicle.steer).turn()), part(vehicle.brakeLever!).turn()) : null;

  const speedOf = (name: string) => part(name).spin();
  const within = (child: string, axis: Vec) => dot(sub(speedOf(child), speedOf(joint(child).parent)), axis);
  const push = (name: string, axis: Vec, torque: number) => part(name).twist(scale(axis, torque * dt));
  const between = (child: string, axis: Vec, torque: number) => {
    push(child, axis, torque);
    push(joint(child).parent, axis, -torque);
  };

  function state() {
    const ahead = turned(vehicle.frame, forwards.get(vehicle.frame)!);
    const flat = unit([ahead[0], 0, ahead[2]]);
    const lean = Math.asin(clamp(dot(turned(vehicle.frame, frameUp), cross(UP, flat)), 1));
    const velocity = frame.velocity();
    return {
      speed: Math.hypot(velocity[0], velocity[2]),
      lean, // positive to the left
      heading: Math.atan2(flat[0], flat[2]),
      fallen: Math.abs(lean) > 1,
    };
  }

  let before: number | null = null;
  function step(want: Ride) {
    const s = state();
    const across = turned(vehicle.frame, lefts.get(vehicle.frame)!);
    const axis = turned(vehicle.frame, headAxis);
    const barred = turned(vehicle.steer, lefts.get(vehicle.steer)!);
    const steer = Math.atan2(dot(cross(across, barred), axis), dot(across, barred));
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
      const now = times(inverse(part(vehicle.steer).turn()), part(vehicle.brakeLever!).turn());
      const moved = times(now, inverse(rest));
      const angle = 2 * Math.asin(clamp(dot([moved[0], moved[1], moved[2]], lever), 1));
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
        -dot(toe, turned(vehicle.frame, frameUp)),
        dot(toe, turned(vehicle.frame, forwards.get(vehicle.frame)!)),
      );
      const torque = -0.08 * tilt - 0.006 * dot(sub(speedOf(pedal), speedOf(vehicle.frame)), across);
      push(pedal, across, torque);
      push(vehicle.frame, across, -torque);
    }
    // A rider who is braking puts it down sooner: the steering catches little at that pace.
    if (s.speed < (want.brake ? 2 : 0.8) && Math.abs(s.lean) < 0.6) {
      const ahead = turned(vehicle.frame, forwards.get(vehicle.frame)!);
      const roll = dot(speedOf(vehicle.frame), ahead);
      // Leaning left is a turn about the forward axis, negative: the foot pushes it back up.
      push(vehicle.frame, ahead, FOOT * s.lean - 12 * roll);
    }
    world.step();
  }
  return { step, state };
}
