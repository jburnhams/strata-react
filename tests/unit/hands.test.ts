// @vitest-environment node
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import HavokPhysics from "@babylonjs/havok";
import { expect, test } from "vite-plus/test";
import { readVehicle } from "../../src/interactive/bicycle";
import { buildBodies } from "../../src/interactive/bodies";
import { sandbox } from "../../src/interactive/hands";
import type { GltfJson } from "../../src/interactive/physics";
import { rider } from "../../src/interactive/rider";

const wasm = readFileSync(createRequire(import.meta.url).resolve("@babylonjs/havok/lib/esm/HavokPhysics.wasm"));
const hk = await HavokPhysics({
  wasmBinary: wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength) as ArrayBuffer,
});

function build(name: string) {
  const bytes = new Uint8Array(readFileSync(`stories/fixtures/models/${name}.glb`));
  const length = new DataView(bytes.buffer, bytes.byteOffset).getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + length))) as GltfJson;
  return { json, world: buildBodies(bytes, json, hk) };
}

test("the bicycle is ridden forward without falling, and stops", () => {
  const { json, world } = build("ride-bicycle");
  const vehicle = readVehicle(json.scenes?.[0]?.extras?.strata?.vehicle)!;
  const rides = rider(world, vehicle);
  const run = (seconds: number, pedal: boolean) => {
    for (let i = 0; i < seconds / world.dt; i++) rides.step({ pedal, brake: !pedal, turn: 0 });
  };
  run(4, true);
  expect(rides.state().fallen).toBe(false);
  expect(rides.state().speed).toBeGreaterThan(1.5);
  run(4, false);
  expect(rides.state().fallen).toBe(false);
  expect(rides.state().speed).toBeLessThan(0.3);
  world.dispose();
});

test.each(["play-wheelbarrow", "play-office-chair"])("%s is pushed along the ground", (name) => {
  const { world } = build(name);
  const hand = sandbox(world, true, hk);
  expect(hand.rolls).toBe(true);
  const middle = () => [...world.bodies.values()][0]!.at();
  const start = middle();
  for (let i = 0; i < 2 / world.dt; i++) {
    hand.step({ pedal: true, brake: false, turn: 0 });
    world.step();
  }
  const end = middle();
  expect(Math.hypot(end[0] - start[0], end[2] - start[2])).toBeGreaterThan(0.3);
  expect(Math.abs(end[1] - start[1])).toBeLessThan(0.5);
  world.dispose();
});

test("a chest's parts are worked by their joints", () => {
  const { world } = build("play-chest");
  const hand = sandbox(world, true, hk);
  expect(hand.movables.length).toBeGreaterThan(0);
  const { part } = hand.movables[0]!;
  const body = world.bodies.get(part)!;
  const before = body.bounds();
  hand.drive(part, 1);
  for (let i = 0; i < 1 / world.dt; i++) {
    hand.step();
    world.step();
  }
  const after = body.bounds();
  const moved = [0, 1, 2].reduce(
    (sum, i) => sum + Math.abs(after.min[i]! - before.min[i]!) + Math.abs(after.max[i]! - before.max[i]!),
    0,
  );
  expect(moved).toBeGreaterThan(0.05);
  world.dispose();
});
