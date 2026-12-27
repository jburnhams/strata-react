import {
  addToScene,
  createDirectionalLight,
  createEngine,
  createFreeCamera,
  createHemisphericLight,
  createLineSystem,
  createSceneContext,
  dispatchFlowGraphPointerPick,
  disposeEngine,
  disposeScene,
  loadGltf,
  pickMeshesWithRayPrecise,
  playAnimation,
  registerScene,
  renderFrame,
  setEngineSize,
  setParent,
  stopAnimation,
  type Mesh,
  type PickingInfo,
  type SceneContext,
  type SceneNode,
} from "@babylonjs/lite";
import type { SceneFrame } from "../scene/camera";
import type { Ride, RideState } from "./bicycle";
import type { GltfJson } from "./bodies";
import { add, cross, readGlb, scale, sub, type Vec } from "./glb";
import { PhysicsError, playScene, type Havok, type Play } from "./play";
import type { Drive, Movable } from "./sandbox";

export { PhysicsError, type Havok } from "./play";

// The Babylon Lite (WebGPU) half of `ScenePlayer`, apart from React. Babylon Lite reads KHR_interactivity, so a file's
// own behaviour graph runs; a file's physics is Havok's (`play.ts`) and this moves the nodes to where the bodies are.
//
// Lite is left-handed and its glTF loader mirrors x. Everything outside this file is in glTF's own axes, so x is turned
// over on the way in and out: the camera, the pick ray, picked points and the lamps.

export type SceneFacts = {
  /** The names of the movements the file stores. */
  clips: string[];
  /** Whether the file's behaviour graph listens for a tap. */
  tappable: boolean;
  /** A vehicle the file says can be ridden, when its physics is loaded. */
  vehicle: "bicycle" | null;
  /** Whether the file's physics is running, so things can be held, tossed and driven. */
  physics: boolean;
  /** Whether it has wheels on the floor, so it is pushed and steered. */
  rolls: boolean;
  /** The parts a person can work, from the joints' limits. */
  movables: Movable[];
};

export type PlayerStage = {
  facts: SceneFacts;
  /** Draws the scene as the camera sees it, `seconds` after the last picture. */
  draw: (frame: SceneFrame, seconds?: number) => void;
  /** Taps the scene at a point of the canvas in its own pixels, or its first thing when no point is given. */
  tap: (at?: { x: number; y: number }) => void;
  play: (clip: string | null) => void;
  /** Whether something is moving, so the view keeps drawing. */
  moving: () => boolean;
  /** What a vehicle's rider wants from now on. */
  ride: (want: Ride) => void;
  /** Works a part: -1 back to rest, 1 away from it, 0 let it be. */
  drive: (part: string, way: Drive) => void;
  /** Takes hold of what is under a point of the canvas; the part's name, or null. */
  grab: (at: { x: number; y: number }) => string | null;
  /** Moves what is held to under another point. */
  drag: (at: { x: number; y: number }) => void;
  release: () => void;
  toss: () => void;
  /** Outlines a part, or nothing. */
  mark: (part: string | null) => void;
  /** Runs the physics on by `seconds`. */
  advance: (seconds: number) => void;
  state: () => RideState | null;
  dispose: () => void;
};

const flip = (v: readonly number[]) => ({ x: -v[0]!, y: v[1]!, z: v[2]! });
const unflip = (v: readonly number[]): Vec => [-v[0]!, v[1]!, v[2]!];
const unit = (v: Vec) => scale(v, 1 / (Math.hypot(...v) || 1));

/** Every node under `node`, itself first. */
const below = (node: SceneNode): SceneNode[] => [node, ...(node.children ?? []).flatMap(below)];

/** The box round what is drawn, in glTF's axes, from each mesh's own box carried into the world. */
function boundsOf(meshes: readonly Mesh[]) {
  const min: Vec = [Infinity, Infinity, Infinity];
  const max: Vec = [-Infinity, -Infinity, -Infinity];
  for (const mesh of meshes) {
    const { boundMin: a, boundMax: b, worldMatrix: m } = mesh;
    if (!a || !b) continue;
    for (let corner = 0; corner < 8; corner++) {
      const p = [corner & 1 ? b[0] : a[0], corner & 2 ? b[1] : a[1], corner & 4 ? b[2] : a[2]] as const;
      for (let i = 0; i < 3; i++) {
        const v = (i ? 1 : -1) * (m[i]! * p[0] + m[4 + i]! * p[1] + m[8 + i]! * p[2] + m[12 + i]!);
        min[i] = Math.min(min[i]!, v);
        max[i] = Math.max(max[i]!, v);
      }
    }
  }
  return { centre: scale(add(min, max), 0.5), min, max, radius: Math.hypot(...sub(max, min)) / 2 };
}

/** The twelve edges of a box, as lines. */
function edges(min: readonly number[], max: readonly number[]) {
  const corner = (k: number) => ({
    x: k & 1 ? max[0]! : min[0]!,
    y: k & 2 ? max[1]! : min[1]!,
    z: k & 4 ? max[2]! : min[2]!,
  });
  return [0, 1, 2, 3, 4, 5, 6, 7].flatMap((k) =>
    [1, 2, 4].filter((bit) => !(k & bit)).map((bit) => [corner(k), corner(k | bit)]),
  );
}

/** Reads a GLB onto `canvas`. The camera's target is measured from the middle of the scene, followed as things move. */
export async function loadScene(
  canvas: HTMLCanvasElement,
  bytes: Uint8Array,
  havok?: () => Promise<Havok>,
  { play: playable = false, signal }: { play?: boolean; signal?: AbortSignal } = {},
): Promise<PlayerStage> {
  const text = new TextDecoder().decode(
    bytes.subarray(20, 20 + new DataView(bytes.buffer, bytes.byteOffset).getUint32(12, true)),
  );
  const graph = text.includes('"event/onSelect"');
  const json = JSON.parse(text) as GltfJson;
  const engine = await createEngine(canvas, { alphaMode: "premultiplied" });
  let scene: SceneContext | null = null;
  let physics: Play | null = null;
  let ended = false;
  const end = () => {
    if (ended) return;
    ended = true;
    physics?.dispose();
    if (scene) disposeScene(scene);
    disposeEngine(engine);
  };
  // Given up on while loading (the view is gone): what has been made is released now, not when a slow load returns.
  signal?.addEventListener("abort", end);
  try {
    signal?.throwIfAborted();
    scene = createSceneContext(engine);
    scene.clearColor = { r: 0, g: 0, b: 0, a: 0 }; // the box behind shows through, light or dark
    addToScene(scene, createHemisphericLight([-0.3, 1, 0.2], 0.9));
    addToScene(scene, createDirectionalLight([0.4, -1, -0.6], 1.2));
    const asset = await loadGltf(engine, bytes.slice().buffer);
    addToScene(scene, asset);
    const meshes = [...scene.meshes];
    if (!meshes.length) throw new Error("The scene has nothing to draw.");
    const clips = scene.animationGroups;
    // Nothing moves until a person asks, as in `ModelViewer`. Lite starts a file's movements as it adds it; stopped
    // here, before the graph's runtime is ready, so what its `onStart` starts still runs.
    clips.forEach(stopAnimation);
    const built = await playScene(bytes, json, havok, playable);
    if (ended) built?.dispose();
    signal?.throwIfAborted();
    physics = built;

    // The file's nodes by name, and each body's node hung straight under the loader's root, so that the body's place in
    // glTF's axes is the node's own place.
    const root = asset.entities[0] as SceneNode;
    const named = new Map<string, SceneNode>();
    for (const node of below(root)) if (!named.has(node.name)) named.set(node.name, node);
    const places = readGlb(bytes).places;
    const posed = [...(physics?.bodies ?? [])].flatMap(([name, body]) => {
      const node = named.get(name);
      if (!body.mass) return [];
      // A part that moved in the physics and not in the picture would answer its buttons unseen.
      if (!node) throw new PhysicsError(`The scene's physics names a part that is not drawn (${name}).`);
      return [{ node, body, size: places[body.node]!.scale }];
    });
    const place = () => {
      for (const { node, body, size } of posed) {
        const at = body.at();
        const turn = body.turn();
        node.position.set(at[0], at[1], at[2]);
        node.rotationQuaternion.set(turn[0], turn[1], turn[2], turn[3]);
        node.scaling.set(size[0], size[1], size[2]);
      }
    };
    for (const { node } of posed) setParent(node, root);
    place();

    const start = boundsOf(meshes);
    const size = start.radius || 1;
    // Lines a metre apart for something ridden; closer for something small, so its moving is seen. Mid grey reads on a
    // light and a dark box.
    const spacing = physics?.vehicle ? 1 : Math.min(1, size / 2);
    let grid: Mesh | null = null;
    if (physics) {
      const lines = [];
      const far = 14;
      const height = physics.floor;
      // Drawn a metre at a time: a long line passing behind the camera is dropped whole by some renderers.
      for (let i = -far; i <= far; i++)
        for (let j = -far; j < far; j++) {
          const [a, b, c] = [i * spacing, j * spacing, (j + 1) * spacing];
          lines.push([
            { x: a, y: height, z: b },
            { x: a, y: height, z: c },
          ]);
          lines.push([
            { x: b, y: height, z: a },
            { x: c, y: height, z: a },
          ]);
        }
      grid = createLineSystem(engine, { name: "road", lines, color: { r: 0.62, g: 0.62, b: 0.62, a: 1 } });
      addToScene(scene, grid);
    }
    // A box round each part that can be chosen, hung on the part so that it goes where the part goes.
    const marks = new Map<string, Mesh>();
    for (const { part } of physics?.movables ?? []) {
      const node = named.get(part);
      const body = physics!.bodies.get(part);
      if (!node || !body) continue;
      const { min, max } = body.bounds();
      // Its corners in the body's own axes are the node's, but for the node's scale.
      const own = [0, 1, 2, 3, 4, 5, 6, 7].map((k) =>
        body.into([k & 1 ? max[0] : min[0], k & 2 ? max[1] : min[1], k & 4 ? max[2] : min[2]]),
      );
      const s = places[body.node]!.scale;
      const reach = (pick: (...of: number[]) => number) => [0, 1, 2].map((i) => pick(...own.map((p) => p[i]! / s[i]!)));
      const box = createLineSystem(engine, {
        name: `mark ${part}`,
        lines: edges(reach(Math.min), reach(Math.max)),
        color: { r: 0.95, g: 0.65, b: 0.1, a: 1 },
      });
      box.visible = false;
      addToScene(scene, box);
      setParent(box, node);
      box.position.set(0, 0, 0);
      box.rotationQuaternion.set(0, 0, 0, 1);
      box.scaling.set(1, 1, 1);
      marks.set(part, box);
    }

    const camera = createFreeCamera({ x: 0, y: 0, z: 4 }, { x: 0, y: 0, z: 0 });
    scene.camera = camera;
    await registerScene(scene);
    signal?.throwIfAborted();
    const ready = scene;

    let last: SceneFrame | null = null;
    let depth = 0; // how far from the eye the held point was taken
    let looked = start.centre;
    let eye: Vec = [0, 0, size * 4];
    let forward: Vec = [0, 0, -1];
    let up: Vec = [0, 1, 0];

    /** The ray under a point of the canvas, in glTF's axes. */
    const ray = (at: { x: number; y: number }) => {
      const { width, height } = last!;
      const tall = 1 / last!.projection[5]!;
      const right = unit(cross(forward, up));
      const above = cross(right, forward);
      const across = ((2 * at.x) / width - 1) * tall * (width / height);
      const down = (1 - (2 * at.y) / height) * tall;
      return { origin: eye, direction: unit(add(forward, add(scale(right, across), scale(above, down)))) };
    };
    const pick = (at: { x: number; y: number }): PickingInfo | null => {
      if (!last) return null;
      const { origin, direction } = ray(at);
      const hit = pickMeshesWithRayPrecise(meshes, {
        origin: [-origin[0], origin[1], origin[2]],
        direction: [-direction[0], direction[1], direction[2]],
        length: size * 100,
      });
      return hit.hit ? hit : null;
    };

    return {
      facts: {
        clips: clips.map((g) => g.name),
        tappable: graph,
        vehicle: physics?.vehicle ?? null,
        physics: !!physics,
        rolls: !!physics?.rolls,
        movables: physics?.movables ?? [],
      },
      ride: (want) => physics?.ride(want),
      advance(seconds) {
        physics?.advance(seconds);
        place();
      },
      drive: (part, way) => physics?.drive(part, way),
      grab(at) {
        const hit = physics && pick(at);
        if (!hit?.pickedPoint) return null;
        const point = unflip(hit.pickedPoint);
        for (let node = hit.pickedMesh as SceneNode | null; node; node = node.parent as SceneNode | null) {
          if (!physics!.grab(node.name, point)) continue;
          depth = Math.hypot(...sub(point, eye));
          return node.name;
        }
        return null;
      },
      drag(at) {
        // The hand keeps its distance from the eye: the pointer's ray, that far along.
        const { origin, direction } = ray(at);
        physics?.move(add(origin, scale(direction, depth)));
      },
      release: () => physics?.release(),
      toss: () => physics?.toss(size),
      mark(part) {
        for (const [name, box] of marks) box.visible = name === part;
      },
      state: () => physics?.state() ?? null,
      play(clip) {
        clips.forEach(stopAnimation);
        const chosen = clips.find((g) => g.name === clip);
        if (chosen) playAnimation(chosen);
      },
      moving: () => clips.some((g) => g.isPlaying) || !!physics?.moving(),
      tap(at) {
        let hit = at ? pick(at) : null;
        if (at && !hit) return;
        const { centre } = boundsOf(meshes);
        hit ??= {
          hit: true,
          distance: 0,
          pickedPoint: [-centre[0], centre[1], centre[2]],
          pickedMesh: meshes[0]!,
          pickedNormal: null,
          pickedNormalWorld: null,
          pickedFaceNormal: null,
          pickedFaceNormalWorld: null,
          faceId: 0,
          bu: 0,
          bv: 0,
          subMeshId: 0,
          thinInstanceIndex: -1,
          ray: null,
        };
        dispatchFlowGraphPointerPick(ready, hit);
      },
      draw(frame, seconds = 0) {
        last = frame;
        if (canvas.width !== frame.width || canvas.height !== frame.height)
          setEngineSize(engine, frame.width, frame.height);
        // Followed along the ground only: following height too would hold a hop still in the picture. While held, the
        // view stays put: following would move the thing under the pointer.
        const middle = boundsOf(meshes).centre;
        const centre: Vec = physics?.holding() ? looked : [middle[0], start.centre[1], middle[2]];
        looked = centre;
        // The road goes along a metre at a time, so it never ends and still reads as standing still.
        grid?.position.set(-Math.round(centre[0] / spacing) * spacing, 0, Math.round(centre[2] / spacing) * spacing);
        eye = add(scale([...frame.eye] as Vec, size), centre);
        const target = add(scale([...frame.camera.target] as Vec, size), centre);
        forward = unit(sub(target, eye));
        up = [...frame.up] as Vec;
        const at = flip(eye);
        const to = flip(target);
        camera.position.set(at.x, at.y, at.z);
        camera.target.set(to.x, to.y, to.z);
        camera.fov = 2 * Math.atan(1 / frame.projection[5]!);
        camera.nearPlane = size * 0.01; // both planes go with the file's own units
        camera.farPlane = size * 100;
        renderFrame(engine, seconds * 1000);
      },
      dispose: end,
    };
  } catch (failed) {
    end();
    throw failed;
  }
}
