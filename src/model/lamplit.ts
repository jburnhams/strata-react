import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  DepthTexture,
  DoubleSide,
  GLSL3,
  HalfFloatType,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  NoBlending,
  OrthographicCamera,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type Box3,
  type Camera,
  type Material,
  type MeshPhysicalMaterial,
  type Object3D,
  type WebGLRenderer,
} from "three";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";

// The lamplit look, live: any model as a hand-painted thing in a dark wooden room, with a warm lamp up on the left, a
// line of moonlight down its right side, umber shadows and brush marks. It is strata-python's `model3d.painted` redone
// for the graphics card, number for number where that is possible, so a turning model matches the still a server made.
// Blender traces its light and this cannot, so soft shadows and dark corners are estimates: from one shadow map, and
// from the depths near each point.
//
// Four steps a frame: the lamp's shadow map; the model lit, in dabs, with which way each point faces and how far off it
// is; the corners darkened and the inner lines found; and the painting, which needs its neighbours' finished colours.

const NOISE = /* glsl */ `
  uint mixed(uvec3 v) {
    v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
    v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
    return v.x ^ v.y;
  }
  vec3 any3(ivec3 cell, uint salt) {
    uvec3 c = uvec3(cell + 32768);
    return vec3(mixed(c + salt), mixed(c + salt + 101u), mixed(c + salt + 211u)) / 4294967295.0;
  }
  float grain(vec3 p, uint salt) {
    ivec3 cell = ivec3(floor(p)); vec3 f = fract(p); vec3 s = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    float sum = 0.0;
    for (int i = 0; i < 8; i++) {
      ivec3 o = ivec3(i & 1, (i >> 1) & 1, i >> 2); vec3 w = mix(1.0 - s, s, vec3(o));
      sum += w.x * w.y * w.z * dot(any3(cell + o, salt) * 2.0 - 1.0, f - vec3(o));
    }
    return sum * 1.3;
  }
  float cloud(vec3 p, int octaves, uint salt) {
    float sum = 0.0, size = 1.0, whole = 0.0;
    for (int i = 0; i < octaves; i++) { sum += grain(p, salt + uint(i)) * size; whole += size; size *= 0.5; p *= 2.0; }
    return 0.5 + 0.5 * sum / whole;
  }
  vec3 turned(vec3 p, vec3 a) { // about x, then y, then z
    vec3 c = cos(a), s = sin(a);
    p = vec3(p.x, c.x * p.y - s.x * p.z, s.x * p.y + c.x * p.z);
    p = vec3(c.y * p.x + s.y * p.z, p.y, -s.y * p.x + c.y * p.z);
    return vec3(c.z * p.x - s.z * p.y, s.z * p.x + c.z * p.y, p.z);
  }`;

const LIT = {
  vertexShader: /* glsl */ `
    #include <common>
    #include <color_pars_vertex>
    #include <morphtarget_pars_vertex>
    #include <skinning_pars_vertex>
    uniform mat4 atRest; uniform mat3 mapAt; uniform mat4 lampView;
    out vec3 rest; out vec3 seen; out vec3 faces; out vec2 mapUv; out vec3 lampAt;
    #ifdef MAP_UV1
      in vec2 uv1;
    #endif
    void main() {
      #include <color_vertex>
      #include <beginnormal_vertex>
      #include <morphinstance_vertex>
      #include <morphnormal_vertex>
      #include <skinbase_vertex>
      #include <skinnormal_vertex>
      #include <begin_vertex>
      #include <morphtarget_vertex>
      #include <skinning_vertex>
      vec4 at = modelViewMatrix * vec4(transformed, 1.0);
      // Brushwork is looked up by where the paint is on the thing at rest, so it moves with a limb and does not swim.
      vec3 r = (atRest * vec4(position, 1.0)).xyz;
      rest = vec3(r.x, -r.z, r.y); // Blender's axes, as the dabs were tuned in
      seen = at.xyz;
      faces = normalMatrix * objectNormal;
      #ifdef MAP_UV1
        mapUv = (mapAt * vec3(uv1, 1.0)).xy;
      #else
        mapUv = (mapAt * vec3(uv, 1.0)).xy;
      #endif
      lampAt = (lampView * at).xyz * 0.5 + 0.5;
      gl_Position = projectionMatrix * at;
    }`,
  fragmentShader: /* glsl */ `
    precision highp float; precision highp int;
    #include <color_pars_fragment>
    layout(location = 0) out vec4 lit; layout(location = 1) out vec4 shape;
    uniform vec3 paint; uniform vec3 glow; uniform float metal; uniform float rough; uniform float clear; uniform float cutoff;
    uniform sampler2D map; uniform bool mapped; uniform sampler2D shadow; uniform vec3 lamp; uniform vec3 moon;
    in vec3 rest; in vec3 seen; in vec3 faces; in vec2 mapUv; in vec3 lampAt;
    ${NOISE}
    /** How much light a point sends to the eye from a sun at \`way\`. */
    vec3 under(vec3 way, vec3 light, vec3 n, vec3 eye, vec3 base) {
      float d = max(dot(n, way), 0.0); vec3 h = normalize(way + eye);
      float a = rough * rough, q = dot(n, h) * dot(n, h) * (a * a - 1.0) + 1.0;
      float shine = a * a / (12.566 * q * q) / max(0.35, dot(h, eye));
      return light * d * (base * (1.0 - metal) / 3.1416 + mix(vec3(0.04), base, metal) * shine);
    }
    void main() {
      vec4 own = mapped ? texture(map, mapUv) : vec4(1.0);
      if (own.a < cutoff) discard;
      vec3 base = paint * own.rgb;
      #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
        base *= vColor.rgb;
      #endif
      // Broad dabs with ragged edges, and dry streaks across them.
      vec3 broad = turned(rest * vec3(9.0, 9.0, 3.0), vec3(0.5, 0.7, 0.4));
      vec3 ragged = vec3(cloud(broad * 1.2, 2, 1u), cloud(broad * 1.2 + 17.0, 2, 11u), cloud(broad * 1.2 + 31.0, 2, 23u));
      vec3 p = (ragged * 1.2 + broad) * 2.2;
      ivec3 cell = ivec3(floor(p)); vec3 f = fract(p); float near = 9.0; float tone = 0.5;
      for (int i = 0; i < 27; i++) {
        ivec3 o = ivec3(i % 3, (i / 3) % 3, i / 9) - 1; float d = distance(vec3(o) + any3(cell + o, 5u), f);
        if (d < near) { near = d; tone = dot(any3(cell + o, 7u), vec3(0.2126, 0.7152, 0.0722)); }
      }
      float dry = cloud(turned(rest * vec3(55.0, 55.0, 7.0), vec3(0.3, 0.2, 0.1)), 3, 41u);
      // Streaks finer than a pixel are left out, or they would crawl as the model turns.
      float fine = smoothstep(1.2, 0.4, length(fwidth(rest)) * 55.0);
      float marks = mix(0.62, 1.28, tone) * mix(0.99, mix(0.68, 1.3, clamp((dry - 0.33) / 0.34, 0.0, 1.0)), fine);
      base *= marks;

      vec3 n = normalize(faces); if (!gl_FrontFacing) n = -n;
      vec3 shapeN = n;
      // The edge of a dab stands up a little.
      vec3 dx = dFdx(seen), dy = dFdy(seen), rx = cross(dy, n), ry = cross(n, dx); float det = dot(dx, rx);
      vec3 slope = sign(det) * (dFdx(near) * rx + dFdy(near) * ry) * 0.012 * 0.35;
      n = normalize(abs(det) * n - slope);

      vec3 eye = normalize(-seen);
      float open = 0.0; float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832;
      float lean = 0.004 + 0.012 * (1.0 - max(dot(shapeN, lamp), 0.0));
      for (int i = 0; i < 12; i++) {
        float r = sqrt((float(i) + 0.5) / 12.0) * 0.014, a = float(i) * 2.39996 + turn;
        open += step(lampAt.z - lean, texture(shadow, lampAt.xy + r * vec2(cos(a), sin(a))).x);
      }
      vec3 light = under(lamp, vec3(1.0, 0.72, 0.42) * 4.3, n, eye, base) * open / 12.0;
      light += under(moon, vec3(0.30, 0.55, 1.0) * 3.0, n, eye, base);
      light += base * vec3(0.40, 0.33, 0.36) * 0.24 * 1.35; // the room, and a little for light that bounces
      lit = vec4(light + glow, clear);
      shape = vec4(shapeN, -seen.z);
    }`,
};

const COVER = "out vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";

const SHADE = /* glsl */ `
  precision highp float;
  uniform sampler2D lit; uniform sampler2D shape; uniform sampler2D glass; uniform sampler2D glassShape;
  uniform vec2 pixel; uniform float scale; uniform vec2 lens; uniform bool panes; in vec2 at;
  layout(location = 0) out vec4 done; layout(location = 1) out vec4 cover;
  vec4 whole(vec2 q) { return texture(shape, q); }
  vec3 place(vec2 q, float z) { return vec3((q * 2.0 - 1.0) / lens * z, -z); }
  void main() {
    vec4 c = texture(lit, at), s = whole(at); vec3 colour = c.a > 0.0 ? c.rgb / c.a : vec3(0.0);
    float solid = c.a;
    if (solid > 0.0) {
      s /= solid; // the edge of the thing is part empty ground
      vec3 n = normalize(s.xyz), p = place(at, s.w); float dark = 0.0;
      float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832;
      for (int i = 0; i < 20; i++) {
        float r = (float(i) + 0.5) / 20.0 * 0.35, a = float(i) * 2.39996 + turn;
        vec2 q = at + r * vec2(cos(a), sin(a)) * lens / s.w * 0.5; vec4 m = whole(q); float mc = texture(lit, q).a;
        if (mc < 0.99) continue;
        vec3 v = place(q, m.w) - p; float far = length(v);
        dark += max(dot(n, v) / max(far, 1e-4) - 0.08, 0.0) * smoothstep(0.35, 0.1, far);
      }
      float corner = clamp(1.0 - dark / 20.0 * 2.6, 0.0, 1.0);
      colour *= mix(0.38, 1.0, clamp((corner - 0.35) / 0.65, 0.0, 1.0)) * mix(0.75, 1.0, corner);
    }
    if (panes) {
      vec4 g = texture(glass, at);
      if (g.a > 0.0) {
        vec4 gs = texture(glassShape, at);
        if (solid < 0.5 || gs.w < s.w + 0.001) {
          // It bends what is behind it inwards, so a full bottle is full to its sides. With nothing there it is filled
          // with the room's dark, and gets an outline like anything else.
          vec2 bent = at - normalize(gs.xyz).xy * 0.22 * lens / gs.w * 0.5; vec4 behind = texture(lit, bent);
          if (behind.a > 0.5) colour = behind.rgb / behind.a; else if (solid <= 0.0) colour = vec3(0.07, 0.05, 0.04);
          colour = mix(colour, g.rgb, g.a);
          solid = 1.0;
        }
      }
    }
    // Where one part passes in front of another, and, fainter, where the surface folds.
    float jump = 0.0, fold = 0.0; float step_ = max(1.0, floor(1.5 * scale + 0.5));
    if (solid > 0.5) for (int i = 0; i < 2; i++) {
      vec2 o = (i == 0 ? vec2(step_, 0.0) : vec2(0.0, step_)) * pixel;
      vec4 a = whole(at + o), b = whole(at - o); float ca = texture(lit, at + o).a, cb = texture(lit, at - o).a;
      if (ca < 0.99 || cb < 0.99) continue;
      jump = max(jump, abs(a.w - b.w) * 0.5); fold = max(fold, distance(a.xyz, b.xyz) * 0.5);
    }
    float inner = max(clamp((jump - 0.05) / 0.05, 0.0, 1.0), 0.55 * clamp((fold - 0.75) / 0.5, 0.0, 1.0));
    colour = clamp(colour, 0.0, 1.0);
    done = vec4(mix(colour * 12.92, 1.055 * pow(max(colour, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, colour)), inner);
    cover = vec4(solid);
  }`;

const PAINT = /* glsl */ `
  precision highp float; precision highp int;
  uniform sampler2D done; uniform sampler2D cover; uniform vec2 pixel; uniform float scale; uniform vec4 box; in vec2 at; out vec4 painted;
  ${NOISE}
  const vec3 GREY = vec3(0.30, 0.59, 0.11);
  float solid(vec2 q) { return texture(cover, q).r; }
  void main() {
    float here = solid(at); if (here <= 0.0) discard;
    // Each point takes the average of the calmest of eight slices round it (Kuwahara's filter): flat dabs, crisp edges.
    int reach = clamp(int(4.0 * scale + 0.5), 2, 6); vec4 sums[8]; vec2 greys[8];
    for (int k = 0; k < 8; k++) { sums[k] = vec4(0.0); greys[k] = vec2(0.0); }
    float ink = 0.0;
    for (int y = -reach; y <= reach; y++) for (int x = -reach; x <= reach; x++) {
      float far = length(vec2(x, y)); if (far > float(reach)) continue;
      vec2 q = at + vec2(x, -y) * pixel; vec4 c = texture(done, q); float w = solid(q) * exp(-far * far / float(reach * reach));
      float g = dot(c.rgb, GREY); if (far < 1.5) ink += c.a * (far < 0.5 ? 0.3 : far < 1.2 ? 0.115 : 0.06);
      float slice = atan(float(y), float(x)) / 0.785398;
      for (int k = 0; k < 8; k++) {
        float off = abs(mod(slice - float(k) + 4.0, 8.0) - 4.0);
        if (off * 0.785398 < 0.4488 || far < 1.0) { sums[k] += vec4(c.rgb, 1.0) * w; greys[k] += vec2(g, g * g) * w; }
      }
    }
    vec3 colour = texture(done, at).rgb; float calmest = 1e9;
    for (int k = 0; k < 8; k++) {
      float w = max(sums[k].a, 1e-4), m = greys[k].x / w, spread = greys[k].y / w - m * m;
      if (spread < calmest) { calmest = spread; colour = sums[k].rgb / w; }
    }
    // The lamp's light falls off from the top left of the thing to its bottom right, and its contrast is raised.
    vec2 across = clamp((at - box.xy) / (box.zw - box.xy), 0.0, 1.0);
    colour = clamp(colour * (1.22 - 0.25 * (across.x + 1.0 - across.y)), 0.0, 1.0);
    colour += (colour * colour * (3.0 - 2.0 * colour) - colour) * 0.45;
    // Towards the room's own paints: greys to umber, whites to cream. Blues are left, for the moon.
    float g = dot(colour, GREY); vec3 umber = vec3(0.075, 0.05, 0.04), ochre = vec3(0.47, 0.33, 0.19), cream = vec3(0.96, 0.84, 0.66);
    vec3 room = g < 0.45 ? mix(umber, ochre, g / 0.45) : mix(ochre, cream, clamp((g - 0.45) / 0.5, 0.0, 1.0));
    float share = 0.30 * (1.0 - clamp((colour.b - colour.r) * 3.0, 0.0, 1.0));
    colour = clamp(mix(g + (colour - g) * 1.12, room, share), 0.0, 1.0);
    // How far in from the outline this is, and which way the outline faces there.
    float line = max(1.2, 3.0 * scale), most = ceil(line + 8.0 * scale + 1.0), inside = most; vec2 out_ = vec2(0.0);
    for (int i = 0; i < 24; i++) {
      float a = float(i) * 0.261799; vec2 way = vec2(cos(a), sin(a));
      for (float r = 1.0; r <= most; r += 1.0) {
        float s = solid(at + way * r * pixel);
        if (s < 0.5) { inside = min(inside, r - 0.5); out_ += way * (most + 1.0 - r) * (most + 1.0 - r); break; }
      }
    }
    float edge = inside < most ? clamp(1.0 - (inside - 0.5) / line, 0.0, 1.0) : 0.0;
    float cold = clamp((colour.b - colour.r) * 3.0, 0.0, 1.0); // a line over moonlight stays light
    colour = mix(colour, vec3(0.07, 0.045, 0.035), max(edge, inside > line ? clamp(ink * 1.3, 0.0, 1.0) : 0.0) * 0.88 * (1.0 - 0.55 * cold));
    // A brushed line of moonlight just inside the outline, wherever it faces right.
    if (inside < most) {
      vec2 way = normalize(out_ + vec2(1e-5, 0.0)); float right = clamp((0.95 * way.x - 0.25 * way.y - 0.35) / 0.4, 0.0, 1.0);
      vec2 on = (at - box.xy) / pixel / scale; float mark = grain(vec3(on.x / 9.0, on.y / 21.0, 0.5), 3u) * 2.6;
      float width = 3.2 * scale * max(1.0 + 0.35 * mark, 0.4);
      float rim = 0.85 * right * clamp(1.0 - abs(inside - (line + 3.2 * scale)) / width, 0.0, 1.0);
      colour = mix(colour, colour * 0.35 + vec3(0.36, 0.58, 0.92) * 0.72, rim);
    }
    painted = vec4(colour, here);
  }`;

const LAMP = new Vector3(-0.8, 0.8, 0.55).normalize(); // right, up and towards the eye: it hangs there in every view
const MOON = new Vector3(0.95, 0.25, -0.75).normalize();
const SMOOTHED = (50 * Math.PI) / 180; // a game model's facets are its budget, not its shape: all but the real corners go
const REACH = 1.6; // how far from the middle the shadow map looks: a limb leaves the unit sphere a resting model fills

const wide = (count: number, samples: number) =>
  new WebGLRenderTarget(1, 1, { count, samples, type: HalfFloatType, generateMipmaps: false });

/** Draws one model in the lamplit look. It dresses the model with materials of its own, and `undress` puts back what was there. */
export class Lamplit {
  private readonly own = new Map<Mesh, { material: Material | Material[]; geometry: BufferGeometry }>();
  private readonly worn: ShaderMaterial[] = [];
  private readonly shadow = new WebGLRenderTarget(1024, 1024, { depthTexture: new DepthTexture(1024, 1024) });
  private readonly solid = wide(2, 4);
  private readonly glass = wide(2, 4);
  private readonly shaded = wide(2, 0);
  private readonly dark = new MeshBasicMaterial({ side: DoubleSide, colorWrite: false });
  private readonly blank = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  private readonly sun = new OrthographicCamera(-REACH, REACH, REACH, -REACH, 0, 2 * REACH);
  private readonly lampView = new Matrix4();
  private readonly flat = new Scene();
  private readonly eye = new OrthographicCamera();
  private readonly quad: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly shade: ShaderMaterial;
  private readonly paint: ShaderMaterial;
  private readonly box: Vector3[] = [];

  constructor(private readonly renderer: WebGLRenderer) {
    this.blank.needsUpdate = true;
    this.sun.matrixAutoUpdate = this.sun.matrixWorldAutoUpdate = false;
    const shared = { pixel: { value: new Vector2() }, scale: { value: 1 } };
    const pass = { vertexShader: COVER, glslVersion: GLSL3, depthTest: false, depthWrite: false };
    this.shade = new ShaderMaterial({
      ...pass,
      fragmentShader: SHADE,
      blending: NoBlending,
      uniforms: {
        ...shared,
        lit: { value: this.solid.textures[0] },
        shape: { value: this.solid.textures[1] },
        glass: { value: this.glass.textures[0] },
        glassShape: { value: this.glass.textures[1] },
        lens: { value: new Vector2() },
        panes: { value: false },
      },
    });
    this.paint = new ShaderMaterial({
      ...pass,
      fragmentShader: PAINT,
      transparent: true,
      uniforms: {
        ...shared,
        done: { value: this.shaded.textures[0] },
        cover: { value: this.shaded.textures[1] },
        box: { value: new Vector4() },
      },
    });
    const all = new BufferGeometry();
    all.setAttribute("position", new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    all.setAttribute("uv", new BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
    this.quad = new Mesh(all, this.shade);
    this.quad.frustumCulled = false;
    this.flat.add(this.quad);
  }

  /** `box` is where the model stands in the scene at rest. */
  dress(model: Object3D, box: Box3) {
    this.box.length = 0;
    for (let i = 0; i < 8; i++)
      this.box.push(
        new Vector3(...([0, 1, 2] as const).map((a) => ((i >> a) & 1 ? box.max : box.min).getComponent(a))),
      );
    model.updateMatrixWorld(true);
    model.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      this.own.set(o, { material: o.material, geometry: o.geometry });
      o.geometry = toCreasedNormals(o.geometry, SMOOTHED);
      const rest = new Matrix4().makeScale(model.scale.x, model.scale.y, model.scale.z);
      rest.multiply((o.userData.atRest as Matrix4 | undefined) ?? o.matrixWorld);
      const dressed = [o.material].flat().map((m: Material) => this.painted(m, rest));
      this.worn.push(...dressed);
      o.material = Array.isArray(o.material) ? dressed : (dressed[0] as Material);
    });
  }

  private painted(material: Material, atRest: Matrix4) {
    const own = material as MeshPhysicalMaterial;
    const metal = own.metalness ?? 0;
    // Glass is painted as a thin coat over whatever is behind it.
    const through = own.transparent || own.transmission > 0;
    own.map?.updateMatrix();
    return new ShaderMaterial({
      ...LIT,
      glslVersion: GLSL3,
      side: own.side,
      vertexColors: own.vertexColors,
      blending: NoBlending,
      defines: own.map?.channel === 1 ? { MAP_UV1: "" } : {},
      uniforms: {
        atRest: { value: atRest },
        lampView: { value: this.lampView },
        shadow: { value: this.shadow.depthTexture },
        lamp: { value: LAMP },
        moon: { value: MOON },
        paint: { value: own.color ?? new Color(0xffffff) },
        glow: {
          value: (own.emissive ?? new Color(0))
            .clone()
            .multiplyScalar(own.emissiveMap ? 0 : (own.emissiveIntensity ?? 1)),
        },
        metal: { value: metal < 0.5 ? 0 : metal }, // some packs give everything a little: skin is not metal
        rough: { value: Math.max(own.roughness ?? 1, 0.45) }, // paint has no mirrors in it
        clear: { value: through ? own.opacity * (1 - 0.8 * (own.transmission || 0)) : 1 },
        cutoff: { value: own.alphaTest || (own.transparent ? 0.02 : 0) },
        map: { value: own.map ?? this.blank },
        mapped: { value: !!own.map },
        mapAt: { value: (own.map ?? this.blank).matrix },
      },
    });
  }

  undress() {
    for (const [mesh, was] of this.own) {
      if (mesh.geometry !== was.geometry) mesh.geometry.dispose();
      mesh.geometry = was.geometry;
      mesh.material = was.material;
    }
    this.own.clear();
    for (const m of this.worn.splice(0)) m.dispose(); // not their textures: those are the model's
  }

  render(scene: Scene, camera: Camera, width: number, height: number) {
    const { renderer } = this;
    for (const target of [this.solid, this.glass, this.shaded]) {
      if (target.width !== width || target.height !== height) target.setSize(width, height);
    }
    // The lamp stands where it does for the eye, so the shadow turns with the camera.
    const toward = LAMP.clone().transformDirection(camera.matrixWorld);
    const up = new Vector3(0, 1, 0).transformDirection(camera.matrixWorld);
    this.sun.matrixWorld.lookAt(toward, new Vector3(), up).setPosition(toward.multiplyScalar(REACH));
    this.sun.matrixWorldInverse.copy(this.sun.matrixWorld).invert();
    this.lampView.multiplyMatrices(this.sun.projectionMatrix, this.sun.matrixWorldInverse).multiply(camera.matrixWorld);
    scene.overrideMaterial = this.dark;
    this.into(this.shadow, scene, this.sun);
    scene.overrideMaterial = null;

    const isGlass = (m: ShaderMaterial) => (m.uniforms.clear!.value as number) < 0.95;
    const panes = this.worn.some(isGlass);
    for (const m of this.worn) m.visible = !isGlass(m);
    this.into(this.solid, scene, camera);
    if (panes) {
      for (const m of this.worn) m.visible = isGlass(m);
      this.into(this.glass, scene, camera);
    }
    for (const m of this.worn) m.visible = true;

    const lens = camera.projectionMatrix.elements;
    const away = new Vector3().setFromMatrixPosition(camera.matrixWorld).length() || 1;
    (this.shade.uniforms.pixel!.value as Vector2).set(1 / width, 1 / height);
    (this.shade.uniforms.lens!.value as Vector2).set(lens[0] as number, lens[5] as number);
    this.shade.uniforms.panes!.value = panes;
    // The painter's strokes were sized for a model filling 1,024 pixels, and shrink and grow with it.
    const filled = (1.08 * height * (lens[5] as number)) / away;
    this.shade.uniforms.scale!.value = Math.min(Math.max(filled / 1024, 0.2), 1.6);
    const ends = this.box.map((c) => c.clone().project(camera));
    const span = (axis: "x" | "y", pick: (...n: number[]) => number) => pick(...ends.map((e) => e[axis])) * 0.5 + 0.5;
    (this.paint.uniforms.box!.value as Vector4).set(
      span("x", Math.min),
      span("y", Math.min),
      span("x", Math.max),
      span("y", Math.max),
    );
    this.quad.material = this.shade;
    this.into(this.shaded, this.flat, this.eye);
    this.quad.material = this.paint;
    renderer.setRenderTarget(null);
    renderer.render(this.flat, this.eye);
  }

  private into(target: WebGLRenderTarget, scene: Scene, camera: Camera) {
    this.renderer.setRenderTarget(target);
    this.renderer.clear();
    this.renderer.render(scene, camera);
  }

  dispose() {
    this.undress();
    for (const target of [this.shadow, this.solid, this.glass, this.shaded]) target.dispose();
    this.shadow.depthTexture?.dispose();
    this.dark.dispose();
    this.blank.dispose();
    this.shade.dispose();
    this.paint.dispose();
    this.quad.geometry.dispose();
  }
}
