import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createApp, createManualClock } from "@ignifx/core";
import { BoxCollider, physics, Rigidbody } from "@ignifx/physics";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import {
  attachGltfPhysics,
  createKinematicSlideDriver,
  type GltfPhysicsJson,
  parseGlbJson,
  parseGltfPhysics,
} from "../../src/game/physics-3d";

function buildGlb(json: object): ArrayBuffer {
  const encoded = new TextEncoder().encode(JSON.stringify(json));
  const paddedLen = Math.ceil(encoded.byteLength / 4) * 4;
  const buf = new ArrayBuffer(20 + paddedLen);
  const view = new DataView(buf);
  view.setUint32(0, 0x46546c67, true); // glTF
  view.setUint32(4, 2, true);
  view.setUint32(8, buf.byteLength, true);
  view.setUint32(12, paddedLen, true);
  view.setUint32(16, 0x4e4f534a, true); // JSON
  const bytes = new Uint8Array(buf);
  bytes.fill(0x20, 20);
  bytes.set(encoded, 20);
  return buf;
}

function loadHavokWasm(): ArrayBuffer {
  const req = createRequire(import.meta.url);
  const wasmBytes = readFileSync(req.resolve("@babylonjs/havok/lib/esm/HavokPhysics.wasm"));
  return wasmBytes.buffer.slice(wasmBytes.byteOffset, wasmBytes.byteOffset + wasmBytes.byteLength);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("physics-3d glTF bridge", () => {
  it("parses GLB JSON chunks and rejects invalid or truncated buffers", () => {
    const sample = { nodes: [{ name: "box" }] };
    expect(parseGlbJson(buildGlb(sample))).toEqual(sample);
    expect(parseGlbJson(new ArrayBuffer(8))).toBeNull();
    expect(parseGlbJson(new ArrayBuffer(24))).toBeNull();

    const badType = buildGlb(sample);
    new DataView(badType).setUint32(16, 0x004e4942, true);
    expect(parseGlbJson(badType)).toBeNull();

    const truncated = buildGlb(sample);
    new DataView(truncated).setUint32(12, 9999, true);
    expect(parseGlbJson(truncated)).toBeNull();

    const badJson = new ArrayBuffer(24);
    const dv = new DataView(badJson);
    dv.setUint32(0, 0x46546c67, true);
    dv.setUint32(4, 2, true);
    dv.setUint32(8, 24, true);
    dv.setUint32(12, 4, true);
    dv.setUint32(16, 0x4e4f534a, true);
    new Uint8Array(badJson).set(new TextEncoder().encode("{bad"), 20);
    expect(parseGlbJson(badJson)).toBeNull();

    const badVersion = buildGlb(sample);
    new DataView(badVersion).setUint32(4, 1, true);
    expect(parseGlbJson(badVersion)).toBeNull();

    const truncatedTotal = buildGlb(sample);
    new DataView(truncatedTotal).setUint32(8, truncatedTotal.byteLength + 16, true);
    expect(parseGlbJson(truncatedTotal)).toBeNull();
  });

  it("parses dynamic/kinematic/static bodies, ancestor TRS, implicit colliders, materials, skipped items, and joints", () => {
    const halfSqrt2 = Math.SQRT1_2;
    const doc: GltfPhysicsJson = {
      nodes: [
        {
          name: "group",
          translation: [1, 2, 0],
          rotation: [0, halfSqrt2, 0, halfSqrt2], // +90 deg around Y
          children: [1, 3, 4, 5, 6, 7, 14],
        },
        {
          name: "crate",
          translation: [0, 1, 2],
          children: [2],
          extensions: { KHR_physics_rigid_bodies: { motion: { mass: 3.5 } } },
        },
        {
          name: "crate-col",
          translation: [0, 0.25, 0],
          scale: [2, 1, 1],
          extensions: { KHR_physics_rigid_bodies: { collider: { geometry: { shape: 0 }, physicsMaterial: 0 } } },
        },
        {
          name: "ball",
          extensions: {
            KHR_physics_rigid_bodies: { collider: { geometry: { shape: 1 }, physicsMaterial: 1 } },
          },
        },
        {
          name: "drawer-body",
          translation: [0, 0.5, 0],
          extensions: {
            KHR_physics_rigid_bodies: {
              motion: { isKinematic: true, mass: 2 },
              collider: { geometry: { shape: 0 } },
            },
          },
        },
        {
          name: "mesh-wall",
          extensions: {
            KHR_physics_rigid_bodies: { collider: { geometry: { mesh: 0 } } },
          },
        },
        {
          name: "capsule-body",
          extensions: {
            KHR_physics_rigid_bodies: { collider: { geometry: { shape: 2 } } },
          },
        },
        {
          name: "matrix-node",
          matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
        },
        {
          name: "slide-joint",
          translation: [0, 0.5, 0],
          extensions: { KHR_physics_rigid_bodies: { joint: { connectedNode: 1, joint: 0 } } },
        },
        {
          name: "hinge-joint",
          extensions: { KHR_physics_rigid_bodies: { joint: { connectedNode: 1, joint: 1 } } },
        },
        {
          name: "spin-joint",
          extensions: { KHR_physics_rigid_bodies: { joint: { connectedNode: 1, joint: 2 } } },
        },
        {
          name: "fixed-joint",
          extensions: { KHR_physics_rigid_bodies: { joint: { connectedNode: 1, joint: 3 } } },
        },
        {
          name: "wheel-joint",
          extensions: { KHR_physics_rigid_bodies: { joint: { connectedNode: 1, joint: 4 } } },
        },
        {
          name: "x-locked-joint",
          extensions: { KHR_physics_rigid_bodies: { joint: { connectedNode: 1, joint: 5 } } },
        },
        {
          name: "tilted-body",
          children: [15],
          extensions: { KHR_physics_rigid_bodies: { motion: { mass: 1 } } },
        },
        {
          name: "tilted-col",
          rotation: [0, 0, Math.sin(Math.PI / 8), Math.cos(Math.PI / 8)], // 45 deg around Z
          extensions: { KHR_physics_rigid_bodies: { collider: { geometry: { shape: 0 } } } },
        },
      ],
      extensions: {
        KHR_implicit_shapes: {
          shapes: [
            { type: "box", box: { size: [0.6, 0.5, 0.4] } },
            { type: "sphere", sphere: { radius: 0.2 } },
            { type: "capsule" },
          ],
        },
        KHR_physics_rigid_bodies: {
          physicsMaterials: [
            { staticFriction: 0.7, dynamicFriction: 0.6, restitution: 0.1 },
            { dynamicFriction: 0.4, restitution: 0.8 },
          ],
          physicsJoints: [
            { limits: [{ linearAxes: [2], min: 0, max: 0.3 }] },
            { limits: [{ angularAxes: [0], min: -1.2, max: 1.2 }] },
            { limits: [] },
            { limits: [{ angularAxes: [0, 1, 2], min: 0, max: 0 }] },
            { limits: [{ angularAxes: [1, 2], min: 0, max: 0 }] },
            { limits: [{ angularAxes: [0], min: 0, max: 0 }] },
          ],
        },
      },
    };
    const parsed = parseGltfPhysics(doc);
    expect(parsed.bodies.map((b) => [b.name, b.bodyType, b.mass])).toEqual([
      ["crate", "dynamic", 3.5],
      ["ball", "static", 0],
      ["drawer-body", "kinematic", 0],
    ]);
    // Ancestor translation [1, 2, 0] + 90deg Y rotation transforms local [0, 1, 2] to [3, 3, 0].
    expect(parsed.bodies[0]!.translation.x).toBeCloseTo(3, 5);
    expect(parsed.bodies[0]!.translation.y).toBeCloseTo(3, 5);
    expect(parsed.bodies[0]!.translation.z).toBeCloseTo(0, 5);
    expect(parsed.bodies[0]!.rotation.y).toBeCloseTo(halfSqrt2, 5);
    expect(parsed.bodies[0]!.colliders[0]).toMatchObject({
      kind: "box",
      size: { x: 1.2, y: 0.5, z: 0.4 },
      friction: 0.6,
      staticFriction: 0.7,
      restitution: 0.1,
    });
    expect(parsed.bodies[0]!.colliders[0]!.center.y).toBeCloseTo(0.25, 5);
    expect(parsed.bodies[1]!.colliders[0]).toEqual({
      kind: "sphere",
      radius: 0.2,
      center: { x: 0, y: 0, z: 0 },
      friction: 0.4,
      staticFriction: 0.4,
      restitution: 0.8,
    });
    expect(parsed.skipped).toEqual(
      expect.arrayContaining([
        { name: "matrix-node", reason: "node matrix transforms are not supported" },
        { name: "mesh-wall", reason: "only KHR_implicit_shapes colliders are supported" },
        { name: "capsule-body", reason: "unsupported implicit shape type capsule" },
        { name: "mesh-wall", reason: "body has no supported colliders" },
        { name: "capsule-body", reason: "body has no supported colliders" },
        { name: "tilted-col", reason: "rotated box colliders are not supported" },
        { name: "tilted-body", reason: "body has no supported colliders" },
      ]),
    );
    expect(parsed.joints.map((j) => j.kind)).toEqual(["slide", "hinge", "spin", "fixed", "spin", "spin"]);
    expect(parsed.joints[0]).toMatchObject({ axis: 2, min: 0, max: 0.3, connectedName: "crate" });
    expect(parsed.joints[5]).toMatchObject({ name: "x-locked-joint", kind: "spin", axis: 1 });
  });

  it("attaches root bodies in headless Havok 3D, converts existing rigidbodies, and carries a pencil in a kinematic drawer", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    const clock = createManualClock();
    const app = await createApp({
      headless: true,
      clock,
      logLevel: "error",
      extensions: [physics({ wasmBinary: loadHavokWasm() })],
      settings: { physics: { gravity: { x: 0, y: -9.81, z: 0 } } },
    });

    const parsed = parseGltfPhysics({
      nodes: [
        {
          name: "floor",
          translation: [0, -0.25, 0],
          extensions: { KHR_physics_rigid_bodies: { collider: { geometry: { shape: 0 } } } },
        },
        {
          name: "block",
          translation: [1.5, 1.0, 0],
          extensions: {
            KHR_physics_rigid_bodies: {
              motion: { mass: 1.0 },
              collider: { geometry: { shape: 1 } },
            },
          },
        },
        {
          name: "slider",
          translation: [-1.5, 0.8, 0],
          extensions: {
            KHR_physics_rigid_bodies: {
              motion: { isKinematic: true, mass: 3.0 },
              collider: { geometry: { shape: 1 } },
            },
          },
        },
      ],
      extensions: {
        KHR_implicit_shapes: {
          shapes: [{ box: { size: [10, 0.5, 10] } }, { sphere: { radius: 0.2 } }],
        },
      },
    });
    const spawned = attachGltfPhysics(app, parsed, { namePrefix: "test" });
    expect(spawned.map((e) => e.name)).toEqual(["test-floor", "test-block", "test-slider"]);
    for (const entity of spawned) expect(entity.parent).toBeNull();
    expect(spawned[2]!.getComponent(Rigidbody)).toMatchObject({
      bodyType: "kinematic",
      kinematicSync: "velocity",
      interpolation: "none",
      mass: 0,
    });

    // Hollow 5-wall kinematic drawer sliding 0..0.30 m along +Z with PrestepMode.velocity.
    const drawer = app.world.createEntity("drawer");
    drawer.addComponent(BoxCollider, {
      size: { x: 0.5, y: 0.04, z: 0.4 },
      center: { x: 0, y: 0.02, z: 0 },
      inlineMaterial: { friction: 0.9, staticFriction: 0.9, restitution: 0 },
    });
    drawer.addComponent(BoxCollider, { size: { x: 0.5, y: 0.14, z: 0.03 }, center: { x: 0, y: 0.09, z: 0.185 } });
    drawer.addComponent(BoxCollider, { size: { x: 0.5, y: 0.14, z: 0.03 }, center: { x: 0, y: 0.09, z: -0.185 } });
    drawer.addComponent(BoxCollider, { size: { x: 0.03, y: 0.14, z: 0.4 }, center: { x: -0.235, y: 0.09, z: 0 } });
    drawer.addComponent(BoxCollider, { size: { x: 0.03, y: 0.14, z: 0.4 }, center: { x: 0.235, y: 0.09, z: 0 } });
    // Pre-attach a dynamic Rigidbody to exercise the existing-Rigidbody conversion path.
    drawer.addComponent(Rigidbody, { bodyType: "dynamic", mass: 5 });

    const driver = createKinematicSlideDriver(drawer, {
      origin: { x: 0, y: 0.4, z: 0 },
      axis: { x: 0, y: 0, z: 1 },
      min: 0,
      max: 0.3,
      speed: 0.45,
      initialProgress: 1,
    });
    expect(drawer.getComponent(Rigidbody)).toMatchObject({
      bodyType: "kinematic",
      kinematicSync: "velocity",
      interpolation: "none",
      mass: 0,
    });
    expect(drawer.transform.position.z).toBeCloseTo(0.3, 4);

    // Non-zero min places progress 0 at origin + axis * min, and small speeds are respected without clamping up.
    const offsetProbe = app.world.createEntity("offset-probe");
    offsetProbe.addComponent(BoxCollider, { size: { x: 0.1, y: 0.1, z: 0.1 } });
    const slow = createKinematicSlideDriver(offsetProbe, {
      origin: { x: 2, y: 1, z: 0 },
      axis: { x: 0, y: 0, z: 1 },
      min: -0.1,
      max: 0.3,
      speed: 0.01,
      initialProgress: 0,
    });
    expect(offsetProbe.transform.position.z).toBeCloseTo(-0.1, 4);
    slow.setTarget(1);
    slow.step(1);
    expect(offsetProbe.transform.position.z).toBeCloseTo(-0.09, 4);
    expect(() =>
      createKinematicSlideDriver(offsetProbe, {
        origin: { x: 0, y: 0, z: 0 },
        axis: { x: 0, y: 0, z: 1 },
        min: 0,
        max: 1,
        speed: -0.1,
      }),
    ).toThrow(RangeError);

    // Drop a dynamic pencil inside the open drawer (z = 0.30).
    const pencil = app.world.createEntity("pencil");
    pencil.transform.position = { x: 0, y: 0.55, z: 0.3 };
    pencil.addComponent(BoxCollider, {
      size: { x: 0.18, y: 0.03, z: 0.03 },
      inlineMaterial: { friction: 0.85, staticFriction: 0.85, restitution: 0.05 },
    });
    pencil.addComponent(Rigidbody, { bodyType: "dynamic", mass: 0.05 });

    await app.start();
    const step = (frames: number) => {
      for (let i = 0; i < frames; i += 1) {
        driver.step(1 / 60);
        clock.advance(1000 / 60);
        app.step(1 / 60);
      }
    };

    step(45);
    expect(drawer.transform.position.y).toBeCloseTo(0.4, 3);
    expect(pencil.transform.position.z).toBeGreaterThan(0.2);

    // Close drawer (0.30 -> 0.0) and confirm pencil travels along -Z inside it.
    driver.setTarget(0);
    step(70);
    expect(driver.getProgress()).toBe(0);
    expect(pencil.transform.position.z).toBeLessThan(0.12);
    expect(pencil.transform.position.y).toBeGreaterThan(0.38);

    // Verify snapTo teleports entity pose and holds across subsequent Havok steps.
    driver.snapTo(1);
    expect(drawer.transform.position.z).toBeCloseTo(0.3, 4);
    step(5);
    expect(drawer.transform.position.z).toBeCloseTo(0.3, 4);
    app.dispose();
  });
});
