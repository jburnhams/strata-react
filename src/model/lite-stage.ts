import {
  addToScene,
  createDirectionalLight,
  createEngine,
  createFreeCamera,
  createGround,
  createPbrMaterial,
  createPcfDirectionalShadowGenerator,
  createSceneContext,
  disposeEngine,
  loadGltf,
  loadHdrEnvironment,
  NeutralToneMapping,
  registerScene,
  registerSceneWithShadowSupport,
  renderFrame,
  setEngineSize,
  setShadowOnly,
  setShadowTaskCasterMeshes,
} from "@babylonjs/lite";
import type { SceneFrame } from "../scene/camera";

// The Babylon Lite (WebGPU) half of `ModelViewer`, being built beside the three.js one (`model-stage.ts`) until it
// has every look. Lite is left-handed: its glTF loader mirrors x, so the camera and the lamp are mirrored to match.

/**
 * A room's soft light as a tiny equirectangular Radiance picture, made here so that no asset has to be shipped:
 * bright above, mid round the walls, dim below. Lite reads the flat (not run length encoded) pixels of a small file.
 */
export function roomHdr(width = 64, height = 32): Blob {
  const pixels = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const light = y < height * 0.3 ? 1 : y < height * 0.7 ? 0.42 : 0.15;
    const exponent = Math.ceil(Math.log2(light));
    const mantissa = Math.min(255, Math.floor((light / 2 ** exponent) * 256));
    for (let x = 0; x < width; x++) pixels.set([mantissa, mantissa, mantissa, exponent + 128], (y * width + x) * 4);
  }
  return new Blob([`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${height} +X ${width}\n`, pixels]);
}

/** A model standing in a lit scene on `canvas`, fitted to a sphere of radius 1 round the origin, as `readModel` does. */
export async function createLiteStage(canvas: HTMLCanvasElement, bytes: ArrayBuffer, real = false) {
  const engine = await createEngine(canvas, { alphaMode: "premultiplied" });
  try {
    const scene = createSceneContext(engine);
    scene.clearColor = { r: 0, g: 0, b: 0, a: 0 }; // the frame's own surface shows behind
    const url = URL.createObjectURL(roomHdr());
    try {
      await loadHdrEnvironment(scene, url, { faceSize: 64, skipSkybox: true, skipGround: true });
    } finally {
      URL.revokeObjectURL(url);
    }
    const asset = await loadGltf(engine, bytes);
    addToScene(scene, asset);

    // Bounds at rest, from each mesh's box carried into the world.
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (const mesh of scene.meshes) {
      const { boundMin: a, boundMax: b, worldMatrix: m } = mesh;
      if (!a || !b) continue;
      for (let corner = 0; corner < 8; corner++) {
        const p = [corner & 1 ? b[0] : a[0], corner & 2 ? b[1] : a[1], corner & 4 ? b[2] : a[2]] as const;
        for (let i = 0; i < 3; i++) {
          const v = m[i]! * p[0] + m[4 + i]! * p[1] + m[8 + i]! * p[2] + m[12 + i]!;
          min[i] = Math.min(min[i]!, v);
          max[i] = Math.max(max[i]!, v);
        }
      }
    }
    if (!(min[0]! <= max[0]!)) throw new Error("The model has nothing to draw.");
    const middle = min.map((v, i) => (v + max[i]!) / 2);
    // The farthest vertex, not the box's corner, or a round thing stands small. Lite keeps the positions on the mesh
    // (`_cpuPositions`, not in its types); without them the corner is used.
    let radius = 0;
    for (const mesh of scene.meshes) {
      const points = (mesh as unknown as { _cpuPositions?: ArrayLike<number> })._cpuPositions;
      const m = mesh.worldMatrix;
      for (let v = 0; points && v + 2 < points.length; v += 3) {
        const d = [0, 1, 2].map(
          (i) => m[i]! * points[v]! + m[4 + i]! * points[v + 1]! + m[8 + i]! * points[v + 2]! + m[12 + i]! - middle[i]!,
        );
        radius = Math.max(radius, Math.hypot(...d));
      }
    }
    radius ||= Math.hypot(...max.map((v, i) => (v - min[i]!) / 2)) || 1;
    // The room's loader sets a studio grade; the standard look has none, so that paint comes out as painted.
    scene.imageProcessing.exposure = 0.85;
    scene.imageProcessing.contrast = 1;

    const lamp = createDirectionalLight([0.35, -0.8, -0.5], real ? 2.5 : 1);
    addToScene(scene, lamp);
    if (real) {
      scene.imageProcessing.toneMappingEnabled = true;
      scene.imageProcessing.toneMapping = NeutralToneMapping;
      // A floor under the model that draws only the shadow falling on it. The lamp stands back along its own ray.
      const casters = [...scene.meshes];
      lamp.position.set(middle[0]! - 0.7 * radius, middle[1]! + 1.6 * radius, middle[2]! + radius);
      const shadows = createPcfDirectionalShadowGenerator(engine, lamp, {
        mapSize: 2048,
        normalBias: 0.02 * radius,
        orthoMinZ: 0.1 * radius,
        orthoMaxZ: 6 * radius,
      });
      lamp.shadowGenerator = shadows;
      const floor = createGround(engine, { width: 8 * radius, height: 8 * radius });
      floor.position.set(middle[0]!, min[1]!, middle[2]!);
      const paint = createPbrMaterial({ alphaBlend: true });
      setShadowOnly(paint, { opacity: 0.28 });
      floor.material = paint;
      floor.receiveShadows = true;
      addToScene(scene, floor);
      setShadowTaskCasterMeshes(shadows, casters);
    }
    const camera = createFreeCamera({ x: 0, y: 0, z: 4 }, { x: 0, y: 0, z: 0 });
    scene.camera = camera;
    await (real ? registerSceneWithShadowSupport : registerScene)(scene);

    return {
      /** Draws the model as `SceneViewport`'s camera sees it. The viewer's sphere is scaled by moving the camera, not the model. */
      draw(frame: SceneFrame, fov: number) {
        if (canvas.width !== frame.width || canvas.height !== frame.height)
          setEngineSize(engine, frame.width, frame.height);
        const at = (v: readonly number[]) => ({
          x: middle[0]! - v[0]! * radius,
          y: middle[1]! + v[1]! * radius,
          z: middle[2]! + v[2]! * radius,
        });
        const eye = at(frame.eye);
        const target = at(frame.camera.target);
        camera.position.set(eye.x, eye.y, eye.z);
        camera.target.set(target.x, target.y, target.z);
        camera.fov = (fov * Math.PI) / 180;
        camera.nearPlane = 0.1 * radius;
        camera.farPlane = 20 * radius;
        renderFrame(engine, 0);
      },
      dispose: () => disposeEngine(engine),
    };
  } catch (error) {
    disposeEngine(engine);
    throw error;
  }
}
