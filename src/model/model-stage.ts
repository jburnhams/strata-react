import {
  AnimationMixer,
  type AnimationAction,
  Box3,
  DirectionalLight,
  Group,
  Mesh,
  OrthographicCamera,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  Sphere,
  Texture,
  Vector3,
  WebGLRenderer,
  type Material,
  type Object3D,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { SceneFrame } from "../scene/camera";
import { Looks, type ModelLook } from "./looks";

// The three.js half of `ModelViewer`: a model read from bytes, and a stage that draws it into a context somebody else
// owns. No React here, so each half can be read (and tested) on its own.

/** What a loaded model is: its size in the file's units (metres in glTF), how many triangles it has and the names of
 * the movements (animation clips) in the file, in the file's order. */
export type ModelFacts = {
  size: { width: number; height: number; depth: number };
  triangles: number;
  clips: string[];
};

export type LoadedModel = {
  root: Group;
  facts: ModelFacts;
  /** Starts a clip from its beginning, looping; `null` (or a name the file has not) puts the model back at rest. */
  play: (clip: string | null) => void;
  /** Moves the playing clip on. */
  advance: (seconds: number) => void;
  /** How far into its loop the playing clip is, in seconds; 0 when nothing plays. */
  time: () => number;
  dispose: () => void;
};

/** Reads a GLB (or a glTF whose files are beside `url`) and stands it in a sphere of radius 1 round the origin. */
export async function readModel(bytes: ArrayBuffer, url: string): Promise<LoadedModel> {
  const base = url.replace(/[?#].*$/, "").replace(/[^/]*$/, "");
  const { scene, animations } = await new GLTFLoader().parseAsync(bytes, base);
  const box = new Box3().setFromObject(scene, true);
  if (box.isEmpty()) {
    disposeOf(scene);
    throw new Error("The model has nothing to draw.");
  }
  const extent = box.getSize(new Vector3());
  let triangles = 0;
  // The exact farthest point from the middle, not the box's corner: a round thing would otherwise stand small in its view.
  const middle = box.getCenter(new Vector3());
  let reach = 0;
  const p = new Vector3();
  scene.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    // A limb can move outside the bounds three measured at rest, and would then be left out of the picture.
    if (animations.length) o.frustumCulled = false;
    o.userData.atRest = o.matrixWorld.clone(); // for a look whose paint stays put on a part that moves
    const position = o.geometry.getAttribute("position");
    triangles += Math.floor((o.geometry.index?.count ?? position.count) / 3);
    for (let i = 0; i < position.count; i++) {
      reach = Math.max(reach, o.getVertexPosition(i, p).applyMatrix4(o.matrixWorld).distanceTo(middle));
    }
  });
  const sphere = new Sphere(middle, reach || 1);
  // Every model is shown at one size, so one camera (and one set of limits) fits a ladybird and a tower, and the view a
  // person has turned to survives a change of model.
  const root = new Group();
  root.scale.setScalar(1 / sphere.radius);
  root.position.copy(sphere.center).multiplyScalar(-1 / sphere.radius);
  root.add(scene);
  const mixer = new AnimationMixer(scene);
  let action: AnimationAction | null = null;
  return {
    root,
    facts: {
      size: { width: extent.x, height: extent.y, depth: extent.z },
      triangles,
      clips: animations.map((a) => a.name),
    },
    play: (name) => {
      mixer.stopAllAction(); // puts back what the last clip had moved
      const clip = animations.find((a) => a.name === name);
      action = clip ? mixer.clipAction(clip).play() : null;
      mixer.update(0);
    },
    advance: (seconds) => void mixer.update(seconds),
    time: () => action?.time ?? 0,
    dispose: () => disposeOf(scene),
  };
}

function disposeOf(root: Object3D) {
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    o.geometry.dispose();
    for (const m of [o.material].flat() as Material[]) {
      for (const value of Object.values(m)) if (value instanceof Texture) value.dispose();
      m.dispose();
    }
  });
}

/** A lit scene drawn into a context `SceneViewport` made. One per context: a restored context needs a new one. */
export class ModelStage {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera();
  private readonly environment: Texture;
  private readonly looks: Looks;
  private readonly flatCamera = new OrthographicCamera();
  private model: Group | null = null;
  private box = new Box3();
  private width = 0;
  private height = 0;

  constructor(gl: WebGL2RenderingContext) {
    this.renderer = new WebGLRenderer({ canvas: gl.canvas as HTMLCanvasElement, context: gl });
    this.renderer.setClearAlpha(0); // the frame's own surface shows behind, in either colour scheme
    // A room's soft light from all round, so metal has something to reflect and no side is black, and one lamp for shape.
    const room = new RoomEnvironment();
    const light = new PMREMGenerator(this.renderer);
    this.environment = light.fromScene(room, 0.04).texture;
    light.dispose();
    room.dispose();
    this.scene.environment = this.environment;
    // Measured on a matt cube: the lit top comes out as bright as its paint (white 243 of 255), so no colour is washed out.
    this.scene.environmentIntensity = 0.4;
    const lamp = new DirectionalLight(0xffffff, 1);
    lamp.position.set(0.35, 0.8, 0.5);
    this.scene.add(lamp);
    this.looks = new Looks(this.renderer, this.scene, lamp);
    // The matrices are the viewport's, set in `draw`: three must not work them out again from a position it was never given.
    this.camera.matrixAutoUpdate = false;
    this.camera.matrixWorldAutoUpdate = false;
    this.flatCamera.matrixAutoUpdate = false;
    this.flatCamera.matrixWorldAutoUpdate = false;
  }

  draw(frame: SceneFrame, model: Group | null, look: ModelLook = "standard") {
    if (model !== this.model) {
      if (this.model) this.scene.remove(this.model);
      if (model) {
        this.scene.add(model);
        this.box.setFromObject(model, true);
      }
      this.model = model;
    }
    // The viewport sizes the canvas; three has to be told, and is told only when it changes, as setting a size clears it.
    if (this.width !== frame.width || this.height !== frame.height) {
      this.width = frame.width;
      this.height = frame.height;
      this.renderer.setSize(frame.width, frame.height, false);
    }
    this.looks.wear(look, model, this.box);
    // A flat drawing has no perspective: the same place and direction, with parallel rays that keep the size the
    // middle of the model had.
    const flat = look === "flat";
    const c = flat ? this.flatCamera : this.camera;
    if (flat) {
      const half = frame.camera.distance / (frame.projection[5] as number);
      const wide = (half * frame.width) / frame.height;
      this.flatCamera.left = -wide;
      this.flatCamera.right = wide;
      this.flatCamera.top = half;
      this.flatCamera.bottom = -half;
      this.flatCamera.near = 0.1;
      this.flatCamera.far = 20;
      this.flatCamera.updateProjectionMatrix();
    } else c.projectionMatrix.fromArray(frame.projection);
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    c.matrixWorldInverse.fromArray(frame.view);
    c.matrixWorld.copy(c.matrixWorldInverse).invert();
    this.looks.render(c, frame.width, frame.height);
  }

  dispose() {
    this.looks.dispose();
    if (this.model) this.scene.remove(this.model);
    this.environment.dispose();
    this.renderer.dispose();
  }
}
