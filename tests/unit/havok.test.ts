// @vitest-environment node
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import HavokPhysics from "@babylonjs/havok";
import { expect, test } from "vite-plus/test";
import { havokWorld } from "../../src/interactive/havok";

const wasm = readFileSync(createRequire(import.meta.url).resolve("@babylonjs/havok/lib/esm/HavokPhysics.wasm"));
const hk = await HavokPhysics({
  wasmBinary: wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength) as ArrayBuffer,
});

test("a lid on a hinge stays put against gravity, and its motor opens it to its limit", () => {
  const world = havokWorld(hk);
  const base = world.body(world.box([0, 0, 0], [1, 0.2, 1]), 0, [0, 0, 0]);
  const lid = world.body(world.box([0, 0, 0], [1, 0.1, 1]), 1, [0, 0.3, 0]);
  const axes = hk.ConstraintAxis;
  const locked = [axes.LINEAR_X, axes.LINEAR_Y, axes.LINEAR_Z, axes.ANGULAR_Y, axes.ANGULAR_Z].map((axis) => ({
    axis,
    min: 0,
    max: 0,
  }));
  const hinge = world.joint(
    base,
    lid,
    { pivot: [0, 0.3, -0.5], axis: [1, 0, 0], perpendicular: [0, 1, 0] },
    { pivot: [0, 0, -0.5], axis: [1, 0, 0], perpendicular: [0, 1, 0] },
    [...locked, { axis: axes.ANGULAR_X, min: -1.5, max: 0 }],
  );
  const run = (seconds: number) => {
    for (let i = 0; i < seconds * 120; i++) world.step(1 / 120);
  };
  hinge.motor(axes.ANGULAR_X, 0, 20);
  run(1);
  expect(world.at(lid)[0][1]).toBeCloseTo(0.3, 1);
  hinge.motor(axes.ANGULAR_X, -2, 40);
  run(2);
  expect(world.at(lid)[0][1]).toBeGreaterThan(0.6);
  world.dispose();
});
