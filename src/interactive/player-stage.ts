import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { Color4 } from "@babylonjs/core/Maths/math.color";
import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { PickingInfo } from "@babylonjs/core/Collisions/pickingInfo";
import { AppendSceneAsync } from "@babylonjs/core/Loading/sceneLoader";
import { Scene } from "@babylonjs/core/scene";
import "@babylonjs/core/Culling/ray";
import "@babylonjs/core/Loading/loadingScreen";
import "@babylonjs/loaders/glTF/2.0";
import type { SceneFrame } from "../scene/camera";

// The Babylon.js half of `ScenePlayer`: a glTF file with its behaviour graph (KHR_interactivity), read into a scene and
// drawn into an engine somebody else made. No React, so it runs on a `NullEngine` in tests.

/** What a loaded scene holds: the names of its animation clips and whether a tap does anything. */
export type SceneFacts = { clips: string[]; tappable: boolean };

export type PlayerStage = {
  facts: SceneFacts;
  /** Starts a clip from its beginning, looping; `null` stops whatever plays. */
  play: (clip: string | null) => void;
  /** Whether anything is moving, so the view must keep drawing. */
  moving: () => boolean;
  /** A tap at a place on the canvas (CSS pixels), or on the scene as a whole (no place: the keyboard's way). */
  tap: (at?: { x: number; y: number }) => void;
  /** One frame, seen from the viewport's camera. */
  draw: (frame: SceneFrame) => void;
  dispose: () => void;
};

/** Reads a GLB. The camera's target is measured from the middle of the scene, which is followed as things move. */
export async function loadScene(engine: AbstractEngine, bytes: Uint8Array): Promise<PlayerStage> {
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0, 0, 0, 0); // the box behind shows through, light or dark
  scene.detachControl(); // taps come through `tap`: Babylon listening to the canvas too would do each one twice
  scene.useRightHandedSystem = true; // glTF's own handedness, and the viewport's matrices'
  const camera = new FreeCamera("view", new Vector3(0, 0, 4), scene);
  camera.minZ = 0.05;
  new HemisphericLight("sky", new Vector3(0.3, 1, 0.2), scene).intensity = 0.9;
  new DirectionalLight("sun", new Vector3(-0.4, -1, -0.6), scene).intensity = 1.2;
  let graph = false;
  try {
    const text = new TextDecoder().decode(
      bytes.subarray(20, 20 + new DataView(bytes.buffer, bytes.byteOffset).getUint32(12, true)),
    );
    graph = text.includes('"event/onSelect"');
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
  camera.maxZ = size * 100;
  // Shaders compile after the file is read, and a view drawn only on change would otherwise stay empty.
  await scene.whenReadyAsync();
  return {
    facts: { clips: scene.animationGroups.map((g) => g.name), tappable: graph },
    play(clip) {
      for (const g of scene.animationGroups) g.stop();
      scene.animationGroups.find((g) => g.name === clip)?.start(true);
    },
    moving: () => scene.animationGroups.some((g) => g.isPlaying),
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
