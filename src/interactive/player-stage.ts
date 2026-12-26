import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine.js";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera.js";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight.js";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight.js";
import { Color4 } from "@babylonjs/core/Maths/math.color.js";
import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { PickingInfo } from "@babylonjs/core/Collisions/pickingInfo.js";
import { AppendSceneAsync } from "@babylonjs/core/Loading/sceneLoader.js";
import { Scene } from "@babylonjs/core/scene.js";
import type { Node } from "@babylonjs/core/node.js";
import "@babylonjs/core/Culling/ray.js";
import "@babylonjs/core/Loading/loadingScreen.js";
import "@babylonjs/core/Rendering/outlineRenderer.js";
import "@babylonjs/loaders/glTF/2.0/index.js";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import type { SceneFrame } from "../scene/camera";
import { readVehicle, rider, type Ride, type RideState } from "./bicycle";
import { buildWorld, hasBodies, type GltfJson, type Havok } from "./physics";
import { sandbox, type Drive, type Movable } from "./sandbox";

// The Babylon.js half of `ScenePlayer`: a glTF file with its behaviour graph (KHR_interactivity), read into a scene and
// drawn into an engine somebody else made. No React, so it runs on a `NullEngine` in tests.

/** What a loaded scene holds: the names of its animation clips, whether a tap does anything and what can be ridden. */
export type SceneFacts = {
  clips: string[];
  tappable: boolean;
  vehicle: "bicycle" | null;
  /** Whether the scene can be played with: dragged, thrown and its joints worked. */
  physics: boolean;
  /** It stands on wheels, so `ride` pushes it. */
  rolls: boolean;
  /** The parts its joints let move; empty without physics, and for a vehicle. */
  movables: Movable[];
};

export type PlayerStage = {
  facts: SceneFacts;
  /** Starts a clip from its beginning, looping; `null` stops whatever plays. */
  play: (clip: string | null) => void;
  /** What the rider of the scene's vehicle wants from now on. */
  ride: (want: Ride) => void;
  /** Lets `seconds` of physics happen. */
  advance: (seconds: number) => void;
  /** How the vehicle goes; `null` without one. */
  state: () => RideState | null;
  /** Works the joint a part hangs on. */
  drive: (part: string, way: Drive) => void;
  /** Takes hold of what is drawn at a place on the canvas; the part held, or `null` for nothing that moves. */
  grab: (at: { x: number; y: number }) => string | null;
  /** Where the hand is now. */
  drag: (at: { x: number; y: number }) => void;
  release: () => void;
  /** Throws the whole thing in the air. */
  toss: () => void;
  /** Outlines one part, or none. */
  mark: (part: string | null) => void;
  /** Whether anything is moving, so the view must keep drawing. */
  moving: () => boolean;
  /** A tap at a place on the canvas (CSS pixels), or on the scene as a whole (no place: the keyboard's way). */
  tap: (at?: { x: number; y: number }) => void;
  /** One frame, seen from the viewport's camera. */
  draw: (frame: SceneFrame) => void;
  dispose: () => void;
};

/** The file was read, but what it needs to be ridden did not start (Havok missing or failing, or its parts). */
export class PhysicsError extends Error {}

/** Reads a GLB. The camera's target is measured from the middle of the scene, which is followed as things move. */
export async function loadScene(
  engine: AbstractEngine,
  bytes: Uint8Array,
  havok?: () => Promise<Havok>,
  { play: playable = false }: { play?: boolean } = {},
): Promise<PlayerStage> {
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0, 0, 0, 0); // the box behind shows through, light or dark
  // The loader's own loading screen is a logo over the whole box; the component says "Loading" in words.
  engine.loadingScreen = { displayLoadingUI() {}, hideLoadingUI() {}, loadingUIBackgroundColor: "", loadingUIText: "" };
  scene.detachControl(); // taps come through `tap`: Babylon listening to the canvas too would do each one twice
  scene.useRightHandedSystem = true; // glTF's own handedness, and the viewport's matrices'
  const camera = new FreeCamera("view", new Vector3(0, 0, 4), scene);
  new HemisphericLight("sky", new Vector3(0.3, 1, 0.2), scene).intensity = 0.9;
  new DirectionalLight("sun", new Vector3(-0.4, -1, -0.6), scene).intensity = 1.2;
  let graph = false;
  let json: GltfJson;
  try {
    const text = new TextDecoder().decode(
      bytes.subarray(20, 20 + new DataView(bytes.buffer, bytes.byteOffset).getUint32(12, true)),
    );
    graph = text.includes('"event/onSelect"');
    json = JSON.parse(text) as GltfJson;
    await AppendSceneAsync(bytes, scene, { pluginExtension: ".glb" });
  } catch (failed) {
    scene.dispose();
    throw failed;
  }
  const meshes = scene.meshes.filter((m) => m.getTotalVertices() > 0);
  if (!meshes.length) {
    scene.dispose();
    throw new Error("The scene has nothing to draw.");
  }
  // Nothing moves until a person asks, as in `ModelViewer`; a graph's own `onStart` may start what it wants to.
  if (!graph) scene.animationGroups.forEach((g) => g.stop());
  let step: ((want: Ride) => void) | null = null;
  let floor: number | null = null;
  // Physics is built for a vehicle somebody can ride, or when the caller asks to play, so a scene looked at without
  // either never loads Havok.
  const vehicle = readVehicle(json.scenes?.[0]?.extras?.strata?.vehicle);
  let drive: ReturnType<typeof rider> | null = null;
  let hand: ReturnType<typeof sandbox> | null = null;
  let dt = 0;
  let grid: ReturnType<typeof road> | null = null;
  if ((vehicle || playable) && havok && hasBodies(json)) {
    try {
      const world = buildWorld(scene, json, await havok());
      hand = sandbox(world, !vehicle);
      if (vehicle) drive = rider(world, vehicle);
      // One step of the hand, then one of the world: the rider steps the world itself.
      step = (want) => {
        hand!.step(want);
        if (drive) drive.step(want);
        else world.step();
      };
      dt = world.dt;
      floor = world.floor;
    } catch (failed) {
      scene.dispose();
      throw new PhysicsError("The scene's physics could not be started.", { cause: failed });
    }
  }
  let want: Ride = { pedal: false, brake: false, turn: 0 };
  let ridden = false; // still until asked, as everything here is
  let owing = 0;
  const bounds = () => {
    let min = new Vector3(Infinity, Infinity, Infinity);
    let max = new Vector3(-Infinity, -Infinity, -Infinity);
    for (const m of meshes) {
      m.computeWorldMatrix(true);
      const box = m.getBoundingInfo().boundingBox;
      min = Vector3.Minimize(min, box.minimumWorld);
      max = Vector3.Maximize(max, box.maximumWorld);
    }
    return { centre: min.add(max).scale(0.5), radius: Vector3.Distance(min, max) / 2 };
  };
  // Scaled to a radius of 1 as the model viewer does it, but by moving the camera: physics and behaviour keep real units.
  const start = bounds();
  const size = start.radius || 1;
  // Lines a metre apart for something ridden; closer for something small, so its moving is seen.
  if (floor !== null) grid = road(scene, floor, drive ? 1 : Math.min(1, size / 2));
  const spacing = drive ? 1 : Math.min(1, size / 2);
  camera.minZ = size * 0.01; // both planes go with the file's own units
  camera.maxZ = size * 100;
  let depth = 0; // how far from the eye the held point was taken
  const looked = start.centre.clone();
  // Shaders compile after the file is read, and a view drawn only on change would otherwise stay empty.
  await scene.whenReadyAsync();
  return {
    facts: {
      clips: scene.animationGroups.map((g) => g.name),
      tappable: graph,
      vehicle: drive ? vehicle!.kind : null,
      physics: !!hand,
      rolls: !!hand?.rolls,
      movables: hand?.movables ?? [],
    },
    ride(next) {
      want = next;
      ridden ||= next.pedal || next.brake || next.turn !== 0;
    },
    advance(seconds) {
      if (!step || !ridden) return;
      for (owing += seconds; owing >= dt; owing -= dt) step(want);
    },
    drive(part, way) {
      hand?.drive(part, way);
      ridden ||= !!hand;
    },
    grab(at) {
      if (!hand) return null;
      const picked = scene.pick(at.x, at.y);
      if (!picked?.hit || !picked.pickedPoint) return null;
      for (let node: Node | null = picked.pickedMesh; node; node = node.parent) {
        if (!hand.grab(node.name, picked.pickedPoint)) continue;
        ridden = true;
        depth = Vector3.Distance(picked.pickedPoint, camera.position);
        return node.name;
      }
      return null;
    },
    drag(at) {
      // The hand keeps its distance from the eye: the pointer's ray, that far along.
      const ray = scene.createPickingRay(at.x, at.y, null, camera);
      hand?.move(ray.origin.add(ray.direction.scale(Math.max(0, depth - camera.minZ))));
    },
    release: () => hand?.release(),
    toss() {
      hand?.toss(size);
      ridden ||= !!hand;
    },
    mark(part) {
      for (const m of meshes) {
        let node: Node | null = m;
        while (node && node.name !== part) node = node.parent;
        m.renderOutline = !!node;
        m.outlineColor = new Color3(0.95, 0.65, 0.1);
        m.outlineWidth = size * 0.012;
      }
    },
    state: () => drive?.state() ?? null,
    play(clip) {
      for (const g of scene.animationGroups) g.stop();
      scene.animationGroups.find((g) => g.name === clip)?.start(true);
    },
    moving: () => {
      if (scene.animationGroups.some((g) => g.isPlaying)) return true;
      if (!ridden) return false;
      if (!drive) return !!hand?.moving() || (!!hand?.rolls && (want.pedal || want.brake || want.turn !== 0));
      const s = drive.state();
      return !!hand?.holding() || want.pedal || want.brake || want.turn !== 0 || (!s.fallen && s.speed > 0.05);
    },
    tap(at) {
      const picked = at ? scene.pick(at.x, at.y) : null;
      if (at && !picked?.hit) return;
      const info =
        picked ?? Object.assign(new PickingInfo(), { hit: true, pickedMesh: meshes[0]!, pickedPoint: bounds().centre });
      scene.simulatePointerDown(info);
      scene.simulatePointerUp(info);
    },
    draw(frame) {
      // Followed along the ground only: following height too would hold a hop still in the picture.
      const centre = bounds().centre;
      centre.y = start.centre.y;
      // While held, the view stays put: following would move the thing under the pointer.
      if (hand?.holding()) centre.copyFrom(looked);
      looked.copyFrom(centre);
      // The road goes along a metre at a time, so it never ends and still reads as standing still.
      if (grid)
        grid.position.copyFromFloats(
          Math.round(centre.x / spacing) * spacing,
          0,
          Math.round(centre.z / spacing) * spacing,
        );
      const { eye, camera: orbit, up } = frame;
      camera.position
        .copyFromFloats(...eye)
        .scaleInPlace(size)
        .addInPlace(centre);
      camera.upVector.copyFromFloats(...up);
      camera.setTarget(new Vector3(...orbit.target).scale(size).add(centre));
      camera.fov = 2 * Math.atan(1 / Matrix.FromArray(frame.projection).m[5]!);
      engine.beginFrame();
      scene.render();
      engine.endFrame();
    },
    dispose: () => scene.dispose(),
  };
}

/** Lines on the ground `every` metres, so that moving is seen. Mid grey reads on a light and a dark box. */
function road(scene: Scene, height: number, every: number) {
  const lines = [];
  const far = 14;
  // Drawn a metre at a time: a long line passing behind the camera is dropped whole by some renderers (SwiftShader).
  for (let i = -far; i <= far; i++)
    for (let j = -far; j < far; j++) {
      const [a, b, c] = [i * every, j * every, (j + 1) * every];
      lines.push([new Vector3(a, height, b), new Vector3(a, height, c)]);
      lines.push([new Vector3(b, height, a), new Vector3(c, height, a)]);
    }
  const grid = MeshBuilder.CreateLineSystem("road", { lines }, scene);
  grid.color = new Color3(0.62, 0.62, 0.62);
  grid.isPickable = false;
  return grid;
}
