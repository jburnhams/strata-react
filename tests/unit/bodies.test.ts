// @vitest-environment node
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import HavokPhysics from "@babylonjs/havok";
import { expect, test } from "vite-plus/test";
import { buildBodies, type GltfJson } from "../../src/interactive/bodies";

const wasm = readFileSync(createRequire(import.meta.url).resolve("@babylonjs/havok/lib/esm/HavokPhysics.wasm"));
const hk = await HavokPhysics({
  wasmBinary: wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength) as ArrayBuffer,
});

test.each(["play-chest", "play-wheelbarrow", "play-office-chair", "play-crate", "ride-bicycle"])(
  "%s is built from its file and rests on the floor",
  (name) => {
    const bytes = new Uint8Array(readFileSync(`stories/fixtures/models/${name}.glb`));
    const length = new DataView(bytes.buffer, bytes.byteOffset).getUint32(12, true);
    const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + length))) as GltfJson;
    const world = buildBodies(bytes, json, hk);
    expect(world.bodies.size).toBeGreaterThan(0);
    const before = new Map([...world.bodies].map(([n, b]) => [n, world.at(b.id)[0]]));
    for (let i = 0; i < 300; i++) world.step(); // half a second
    for (const [n, b] of world.bodies) {
      const [x, y, z] = world.at(b.id)[0];
      const [x0, y0, z0] = before.get(n)!;
      // Nothing flies apart or blows up. A heavy seat on light castors sags a few centimetres (it did under
      // Babylon.js too), and a bicycle with no rider may start to topple.
      expect(Math.hypot(x - x0, y - y0, z - z0), n).toBeLessThan(0.3);
      expect(y - y0, `${n} from ${y0} on floor ${world.floor}`).toBeGreaterThan(-0.1);
    }
    world.dispose();
  },
);

test("a ball's box is the same however its body is turned", () => {
  const json = {
    nodes: [
      {
        name: "ball",
        translation: [0, 1, 0],
        rotation: [0, 0, -Math.sin(Math.PI / 8), Math.cos(Math.PI / 8)],
        extensions: { KHR_physics_rigid_bodies: { motion: { mass: 1 }, collider: { geometry: { shape: 0 } } } },
      },
    ],
    extensions: { KHR_implicit_shapes: { shapes: [{ sphere: { radius: 1 } }] } },
  };
  const text = new TextEncoder().encode(JSON.stringify(json));
  const bytes = new Uint8Array(20 + text.length);
  new DataView(bytes.buffer).setUint32(12, text.length, true);
  bytes.set(text, 20);
  const world = buildBodies(bytes, json as GltfJson, hk);
  const { min, max } = world.bodies.get("ball")!.bounds();
  expect(min[1]).toBeCloseTo(0);
  expect(max[1]).toBeCloseTo(2);
  world.dispose();
});
