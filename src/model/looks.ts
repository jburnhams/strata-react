import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  DepthTexture,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  MeshNormalMaterial,
  MeshStandardMaterial,
  MeshToonMaterial,
  NearestFilter,
  NeutralToneMapping,
  NoToneMapping,
  OrthographicCamera,
  PCFShadowMap,
  PlaneGeometry,
  RedFormat,
  Scene,
  ShaderMaterial,
  ShadowMaterial,
  Vector2,
  WebGLRenderTarget,
  type Box3,
  type Camera,
  type DirectionalLight,
  type Material,
  type Object3D,
  type WebGLRenderer,
} from "three";
import { Lamplit } from "./lamplit";

// How `ModelViewer` draws a model: the looks, from a lit photograph-like one to a flat drawing. Each is made from
// the model's own materials (swapped while it shows, put back after), so any model has every look, and a clip that
// moves the model moves it under each of them.

/**
 * - `standard`: the library's own picture, the one a server's still matches.
 * - `realistic`: physically based light with a soft shadow on the ground. It only knows what the file says about a
 *   surface, so a model painted in one plain colour stays plain.
 * - `toon`: two or three flat tones and an ink outline.
 * - `flat`: no light and no perspective, the paint as it is inside an ink outline, like a drawing seen side on.
 * - `lamplit`: a hand-painted thing in a dark room, with a warm lamp up on the left and moonlight down its right side,
 *   so models from anywhere fit one painted scene. strata-python's `model3d.painted` paints
 *   stills with the same lamp, colours and brush; here the soft shadows, dark corners and glass are estimates, so the
 *   two are close and not the same.
 */
export type ModelLook = "realistic" | "standard" | "toon" | "flat" | "lamplit";

export const MODEL_LOOKS: readonly ModelLook[] = ["realistic", "standard", "toon", "flat", "lamplit"];

/** Grey steps for `MeshToonMaterial`: the dark side, the middle and the lit side. */
function tones() {
  const map = new DataTexture(new Uint8Array([110, 185, 255]), 3, 1, RedFormat);
  map.minFilter = map.magFilter = NearestFilter;
  map.needsUpdate = true;
  return map;
}

/** The material a look draws in place of one of the model's own. */
function restyle(m: Material, look: "toon" | "flat", ramp: DataTexture): Material {
  const own = m as MeshStandardMaterial;
  const shared = {
    color: own.color ?? new Color(0xffffff),
    map: own.map ?? null,
    vertexColors: own.vertexColors,
    side: own.side,
    transparent: own.transparent,
    opacity: own.opacity,
    alphaTest: own.alphaTest,
  };
  return look === "toon" ? new MeshToonMaterial({ ...shared, gradientMap: ramp }) : new MeshBasicMaterial(shared);
}

// Ink where the picture of the surfaces' directions or their depth changes sharply: the silhouette and the creases.
const INK = {
  vertexShader: "varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
  fragmentShader: `
    uniform sampler2D facing; uniform sampler2D depth; uniform vec2 line; varying vec2 at;
    void main() {
      vec4 n = texture2D(facing, at); float d = texture2D(depth, at).x; float edge = 0.0;
      for (int i = 0; i < 4; i++) {
        vec2 o = i == 0 ? vec2(line.x, 0.0) : i == 1 ? vec2(-line.x, 0.0) : i == 2 ? vec2(0.0, line.y) : vec2(0.0, -line.y);
        vec4 m = texture2D(facing, at + o);
        if (abs(n.a - m.a) > 0.5 || (n.a > 0.5 && distance(n.rgb, m.rgb) > 0.55) || abs(d - texture2D(depth, at + o).x) > 0.004) edge = 1.0;
      }
      gl_FragColor = vec4(0.11, 0.09, 0.08, edge);
    }`,
};

/** The extras the looks need beside the stage's scene, made when first asked for and freed with it. */
export class Looks {
  private look: ModelLook = "standard";
  private model: Object3D | null = null;
  private readonly own = new Map<Mesh, Material | Material[]>();
  private readonly made: Material[] = [];
  private ramp: DataTexture | null = null;
  private floor: Mesh | null = null;
  private ink: {
    scene: Scene;
    camera: OrthographicCamera;
    material: ShaderMaterial;
    target: WebGLRenderTarget;
  } | null = null;
  private normals: MeshNormalMaterial | null = null;
  private lamplit: Lamplit | null = null;

  constructor(
    private readonly renderer: WebGLRenderer,
    private readonly scene: Scene,
    private readonly lamp: DirectionalLight,
  ) {}

  /** Dresses the scene for `look`. `box` is where the model stands in the scene at rest. */
  wear(look: ModelLook, model: Object3D | null, box: Box3) {
    if (look === this.look && model === this.model) return;
    this.undress();
    this.look = look;
    this.model = model;
    const real = look === "realistic";
    this.renderer.toneMapping = real ? NeutralToneMapping : NoToneMapping;
    this.renderer.shadowMap.enabled = real;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.scene.environmentIntensity = real ? 0.6 : 0.4;
    this.lamp.intensity = real ? 2 : look === "toon" ? 2.2 : 1;
    this.lamp.castShadow = real;
    if (!model) return;
    if (look === "lamplit") {
      this.lamplit ??= new Lamplit(this.renderer);
      this.lamplit.dress(model, box);
      return;
    }
    if (real) {
      this.lamp.shadow.mapSize.set(2048, 2048);
      this.lamp.shadow.radius = 4;
      this.lamp.shadow.bias = -0.0005;
      this.lamp.shadow.normalBias = 0.02;
      const view = this.lamp.shadow.camera;
      view.left = view.bottom = -2.5;
      view.right = view.top = 2.5;
      view.near = -3;
      view.far = 4;
      view.updateProjectionMatrix();
      this.floor ??= new Mesh(new PlaneGeometry(8, 8).rotateX(-Math.PI / 2), new ShadowMaterial({ opacity: 0.28 }));
      this.floor.receiveShadow = true;
      this.floor.position.y = box.min.y;
      this.scene.add(this.floor);
    }
    model.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      o.castShadow = o.receiveShadow = real;
      if (look !== "toon" && look !== "flat") return;
      this.ramp ??= tones();
      this.own.set(o, o.material);
      const worn = [o.material].flat().map((m: Material) => restyle(m, look, this.ramp as DataTexture));
      this.made.push(...worn);
      o.material = Array.isArray(o.material) ? worn : (worn[0] as Material);
    });
  }

  /** Draws the scene as it is dressed. */
  render(camera: Camera, width: number, height: number) {
    if (this.look === "lamplit" && this.model) return this.lamplit?.render(this.scene, camera, width, height);
    this.renderer.render(this.scene, camera);
    if ((this.look !== "toon" && this.look !== "flat") || !this.model) return;
    const ink = (this.ink ??= this.inkPass());
    const line = Math.max(1, Math.round(Math.min(width, height) / 400));
    if (ink.target.width !== width || ink.target.height !== height) ink.target.setSize(width, height);
    (ink.material.uniforms.line!.value as Vector2).set(line / width, line / height);
    this.normals ??= new MeshNormalMaterial({ flatShading: true, side: DoubleSide });
    this.scene.overrideMaterial = this.normals;
    this.renderer.setRenderTarget(ink.target);
    this.renderer.clear();
    this.renderer.render(this.scene, camera);
    this.renderer.setRenderTarget(null);
    this.scene.overrideMaterial = null;
    this.renderer.autoClear = false;
    this.renderer.render(ink.scene, ink.camera);
    this.renderer.autoClear = true;
  }

  private inkPass() {
    const target = new WebGLRenderTarget(1, 1, { depthTexture: new DepthTexture(1, 1) });
    const material = new ShaderMaterial({
      ...INK,
      uniforms: {
        facing: { value: target.texture },
        depth: { value: target.depthTexture },
        line: { value: new Vector2() },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    // One triangle over the whole view.
    const cover = new BufferGeometry();
    cover.setAttribute("position", new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    cover.setAttribute("uv", new BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
    const scene = new Scene();
    const quad = new Mesh(cover, material);
    quad.frustumCulled = false;
    scene.add(quad);
    return { scene, camera: new OrthographicCamera(), material, target };
  }

  /** Puts the model's own materials back and takes the floor away. */
  private undress() {
    this.lamplit?.undress();
    for (const [mesh, material] of this.own) mesh.material = material;
    this.own.clear();
    for (const m of this.made.splice(0)) m.dispose(); // not their textures: those are the model's
    if (this.floor) this.scene.remove(this.floor);
  }

  dispose() {
    this.undress();
    this.lamplit?.dispose();
    this.model = null;
    this.ramp?.dispose();
    this.floor?.geometry.dispose();
    (this.floor?.material as Material | undefined)?.dispose();
    this.normals?.dispose();
    this.ink?.target.dispose();
    this.ink?.material.dispose();
    this.ink?.scene.traverse((o) => o instanceof Mesh && o.geometry.dispose());
  }
}
