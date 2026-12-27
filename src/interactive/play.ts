import type { HavokPhysicsWithBindings } from "@babylonjs/havok";
import { readVehicle, rider, type Ride, type RideState, type Vehicle } from "./bicycle";
import { buildBodies, hasBodies, type GltfJson } from "./bodies";
import type { Vec } from "./glb";
import { sandbox, type Drive } from "./sandbox";

// A scene's physics as a person plays it, with nothing drawn: `player-stage.ts` shows where the bodies are. Kept apart
// so that riding and pushing are tested without a GPU.

/** The physics could not be started, which says nothing about the scene's file. */
export class PhysicsError extends Error {}

/** Havok's compiled module, as `@babylonjs/havok` hands it out. */
export type Havok = unknown;

export type Play = Awaited<ReturnType<typeof playScene>>;

/**
 * Builds what a file's physics needs, or null: for a vehicle somebody can ride, or when the caller asks to play, so a
 * scene looked at without either never loads Havok.
 */
export async function playScene(
  bytes: Uint8Array,
  json: GltfJson,
  havok: (() => Promise<Havok>) | undefined,
  playable: boolean,
) {
  const vehicle: Vehicle | null = readVehicle(json.scenes?.[0]?.extras?.strata?.vehicle);
  if (!(vehicle || playable) || !havok || !hasBodies(json)) return null;
  let built;
  let made: ReturnType<typeof buildBodies> | null = null;
  try {
    const hk = (await havok()) as HavokPhysicsWithBindings;
    const world = (made = buildBodies(bytes, json, hk));
    const hand = sandbox(world, !vehicle, hk);
    built = { world, hand, drive: vehicle ? rider(world, vehicle) : null };
  } catch (failed) {
    made?.dispose();
    throw new PhysicsError("The scene's physics could not be started.", { cause: failed });
  }
  const { world, hand, drive } = built;
  let want: Ride = { pedal: false, brake: false, turn: 0 };
  let ridden = false; // still until asked, as everything here is
  let owing = 0;
  return {
    vehicle: vehicle?.kind ?? null,
    rolls: hand.rolls,
    movables: hand.movables,
    floor: world.floor,
    bodies: world.bodies,
    ride(next: Ride) {
      want = next;
      ridden ||= next.pedal || next.brake || next.turn !== 0;
    },
    advance(seconds: number) {
      if (!ridden) return;
      for (owing += seconds; owing >= world.dt; owing -= world.dt) {
        // One step of the hand, then one of the world: the rider steps the world itself.
        hand.step(want);
        if (drive) drive.step(want);
        else world.step();
      }
    },
    drive(part: string, way: Drive) {
      hand.drive(part, way);
      ridden = true;
    },
    grab(part: string, at: Vec): boolean {
      if (!hand.grab(part, at)) return false;
      ridden = true;
      return true;
    },
    move: (at: Vec) => hand.move(at),
    release: () => hand.release(),
    holding: () => !!hand.holding(),
    toss(size: number) {
      hand.toss(size);
      ridden = true;
    },
    state: (): RideState | null => drive?.state() ?? null,
    moving(): boolean {
      if (!ridden) return false;
      const pushed = want.pedal || want.brake || want.turn !== 0;
      if (!drive) return hand.moving() || (hand.rolls && pushed);
      const s = drive.state();
      return !!hand.holding() || pushed || (!s.fallen && s.speed > 0.05);
    },
    dispose: world.dispose,
  };
}
