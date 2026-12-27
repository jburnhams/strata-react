// @vitest-environment node
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import HavokPhysics from "@babylonjs/havok";
import { expect, test } from "vite-plus/test";
import { buildBodies } from "../../src/interactive/bodies";
import type { GltfJson } from "../../src/interactive/physics";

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
