// The browser's program for looks: runs any look (a JSON file of numbers and passes, and the WGSL they name) over any
// scene (the arrays strata-python's `looks.scene.prepare` makes). strata-python's `looks.draw` runs the same files on a
// server, so a live view and a server's still are the same picture: change one program and the other has to follow.
// Nothing here knows one look from another.

/** One of a look's settings: a number, or two to four that go together (a colour, a direction). */
export type LookNumber = number | readonly number[];
/** Settings by name. */
export type LookNumbers = Readonly<Record<string, LookNumber>>;

/** One drawing step of a look. */
export type LookPass = {
  name: string;
  /** What it draws: the scene's solid parts, its glass, or one triangle over the whole picture. */
  draws: "solid" | "glass" | "picture";
  vertex: string;
  fragment?: string;
  samples?: number;
  depth?: boolean;
  /** Its side in points when it is not the picture's (a shadow map). */
  size?: number;
  targets?: GPUTextureFormat[];
  /** Earlier pictures: `pass.0`, a depth pass by name, or `under.0` and `under.shape` of the look it is laid over. */
  reads?: string[];
};

/** A look's JSON file. */
export type LookFile = {
  name: string;
  version: number;
  title: string;
  about: string;
  collection: string;
  /** The colour it is meant to stand on, `#rrggbb`. */
  ground: string;
  shader: string[];
  numbers: LookNumbers;
  passes: LookPass[];
  credit?: { by: string; licence: string; from: string };
  /** The look it is laid over, for one that works on a finished picture. */
  over?: string;
  gives?: { shape: string };
};

/** One part of a scene: a run of corners with one material. */
export type ScenePart = {
  first: number;
  count: number;
  colour: number[];
  glow: number[];
  metal: number;
  rough: number;
  transmission: number;
  cutoff: number;
  glass: boolean;
  both: boolean;
  wrap: number[];
  image: number | null;
};

/** A scene's JSON file: what its data file holds, and where to see it from. */
export type SceneFacts = {
  points: number;
  corners: number;
  parts: ScenePart[];
  images: Record<string, { at: number; width: number; height: number }>;
  low: number[];
  high: number[];
  camera: { yaw: number; pitch: number; away: number };
  /** What can move in it, when it was prepared with its moves. */
  moves?: SceneMoves;
};

/** A scene's moves: where in the data file its bones are. A bone is three rows of four numbers. */
export type SceneMoves = {
  /** Where each point is held and by which bones: 12 words a point. */
  held: number;
  /** The bones as the scene stands. */
  still: number;
  bones: number;
  /** `frames` moments of the bones from `first` on, evenly spread over `seconds`. Several things can have one name. */
  clips: {
    name: string;
    thing: number;
    seconds: number;
    frames: number;
    at: number;
    first: number;
    bones: number;
  }[];
};

/** A moment of a scene's move. */
export type LookMove = { name: string; time: number };

/** Where from and how large: `view` is world to eye, column by column. */
export type LookFrame = { view: Float32Array; width: number; height: number; time: number };

export type ReadyLook = {
  file: LookFile;
  steps: Step[];
  /** What its passes draw into, as text: two looks that say the same can share the pictures. */
  pictures: string;
  last: string;
  shape: string | undefined;
};
export type ReadyScene = {
  facts: SceneFacts;
  points: GPUBuffer;
  order: GPUBuffer;
  parts: { part: ScenePart; group: GPUBindGroup }[];
  /** For a scene that can move: where its bones go, and the points they have been put to. */
  mover: { data: ArrayBuffer; bones: GPUBuffer; points: GPUBuffer; group: GPUBindGroup } | null;
  dispose: () => void;
};
type Step = {
  look: string;
  pass: LookPass;
  reads: string[];
  layout: GPUBindGroupLayout;
  pipe: GPURenderPipeline;
  culled: GPURenderPipeline;
};

// The spec's usage flags, written out: TypeScript's DOM types name the WebGPU objects but not these.
const BUFFER = { COPY_DST: 0x8, INDEX: 0x10, VERTEX: 0x20, UNIFORM: 0x40, STORAGE: 0x80 };
const TEXTURE = { COPY_DST: 0x2, BINDING: 0x4, ATTACHMENT: 0x10 };
const VERTEX = 0x1;
const FRAGMENT = 0x2;
const COMPUTE = 0x4;

export const LENS = 30; // degrees up and down, as the server's
const NEAR = 0.1;
const FAR = 20;
const HOLDS = [3, 3, 2, 3, 3]; // floats: where, facing, skin at, where at rest, colour
const STRIDE = 56;
const HELD = 48;
const BONE = 12; // floats
const WRAPS: Record<number, GPUAddressMode> = { 33071: "clamp-to-edge", 33648: "mirror-repeat", 10497: "repeat" };

const SHOW = `@group(0) @binding(0) var made: texture_2d<f32>;
@vertex fn vertex(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  return vec4f(f32(i & 1u) * 4.0 - 1.0, f32(i >> 1u) * 4.0 - 1.0, 0.0, 1.0);
}
@fragment fn fragment(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let c = textureLoad(made, vec2i(at.xy), 0); return vec4f(c.rgb * c.a, c.a);
}`;

/** A number as WGSL has it. */
export function wgsl(value: LookNumber): string {
  if (typeof value !== "number") return `vec${value.length}f(${value.map((v) => wgsl(v)).join(", ")})`;
  return Number.isInteger(value) ? value.toFixed(1) : String(value);
}

/** The colour `#rrggbb`, each part from 0 to 1. */
export const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

/** Fetches one of a look's or a scene's files. Fails when the server has not got it. */
export async function read(url: string): Promise<Response> {
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(`${url} answered ${answer.status}`);
  return answer;
}

const bundles = new Map<string, Promise<Record<string, string>>>();

/**
 * Reads the looks' files as text from `looks`: a folder's URL, with its last slash, or the URL of one JSON file that
 * holds them all (strata-python's `looks.bundle()`), which every viewer on the page then shares.
 */
export function filesOf(looks: string): (file: string) => Promise<string> {
  if (looks.endsWith("/")) return async (file) => (await read(`${looks}${file}`)).text();
  return async (file) => {
    let all = bundles.get(looks);
    if (!all) {
      all = read(looks).then((r) => r.json() as Promise<Record<string, string>>);
      all.catch(() => bundles.delete(looks)); // so the next time is another try
      bundles.set(looks, all);
    }
    const text = (await all)[file];
    if (text === undefined) throw new Error(`${looks} has no ${file}`);
    return text;
  };
}

/** The moves a scene has, by name. */
export const movesOf = (facts: SceneFacts) => [...new Set((facts.moves?.clips ?? []).map((c) => c.name))];

/**
 * Where every bone is at a moment of a move, going round, as strata-python's `Scene.bones` works it out: everything
 * with a move of that name makes it, and the rest stand as they are.
 */
export function bonesAt(moves: SceneMoves, data: ArrayBuffer, { name, time }: LookMove): Float32Array<ArrayBuffer> {
  const out = new Float32Array(data.slice(moves.still, moves.still + moves.bones * BONE * 4));
  for (const c of moves.clips) {
    if (c.name !== name) continue;
    const length = c.bones * BONE;
    const every = new Float32Array(data, c.at, c.frames * length);
    const on = c.seconds > 0 ? ((time % c.seconds) / c.seconds) * (c.frames - 1) : 0;
    const before = Math.min(Math.floor(on), c.frames - 1) * length;
    const after = Math.min(before + length, (c.frames - 1) * length);
    const share = on - Math.floor(on);
    for (let i = 0; i < length; i++) {
      const a = every[before + i]!;
      out[c.first * BONE + i] = a + (every[after + i]! - a) * share;
    }
  }
  return out;
}

/** What the shaders are told of the picture: 48 floats, in the order of `Frame` in `common.wgsl`. */
export function frameNumbers(facts: SceneFacts, frame: LookFrame, ground: number[] | null): Float32Array {
  const t = 1 / Math.tan((LENS * Math.PI) / 360);
  const lens = [(t * frame.height) / frame.width, 0, 0, 0, 0, t, 0, 0];
  // Depth from 0 to 1, as WebGPU has it; `SceneViewport`'s own is WebGL's, -1 to 1.
  const deep = [0, 0, FAR / (NEAR - FAR), -1, 0, 0, (NEAR * FAR) / (NEAR - FAR), 0];
  const about = [...facts.low, 0, ...facts.high, 0, frame.width, frame.height, frame.time, 0];
  return new Float32Array([...frame.view, ...lens, ...deep, ...about, ...(ground ? [...ground, 1] : [0, 0, 0, 0])]);
}

/** Runs looks on one GPU device, for one canvas. */
export class LookProgram {
  /** Resolves when the GPU is taken away: make a new program then. */
  readonly lost: Promise<unknown>;
  private readonly frame: GPUBuffer;
  private readonly frameLayout: GPUBindGroupLayout;
  private readonly partLayout: GPUBindGroupLayout;
  private readonly frameGroup: GPUBindGroup;
  private readonly format: GPUTextureFormat;
  private readonly showing: GPURenderPipeline;
  private readonly canvasFor = new WeakSet<HTMLCanvasElement>();
  private targets = new Map<string, GPUTexture>();
  private targetsFor = "";
  private checked: ReadyLook | null = null;
  private moving: { layout: GPUBindGroupLayout; pipe: GPUComputePipeline } | null = null;

  private constructor(private readonly device: GPUDevice) {
    this.lost = device.lost;
    const numbers = { binding: 0, visibility: VERTEX | FRAGMENT, buffer: {} };
    const smooth = { visibility: FRAGMENT, sampler: {} };
    this.frameLayout = device.createBindGroupLayout({ entries: [numbers, { binding: 1, ...smooth }] });
    this.partLayout = device.createBindGroupLayout({
      entries: [numbers, { binding: 1, visibility: FRAGMENT, texture: {} }, { binding: 2, ...smooth }],
    });
    this.frame = device.createBuffer({ size: 192, usage: BUFFER.UNIFORM | BUFFER.COPY_DST });
    this.frameGroup = this.group(this.frameLayout, [
      { buffer: this.frame },
      device.createSampler({ magFilter: "linear", minFilter: "linear" }),
    ]);
    this.format = navigator.gpu.getPreferredCanvasFormat();
    const module = device.createShaderModule({ code: SHOW });
    this.showing = device.createRenderPipeline({
      layout: "auto",
      vertex: { module },
      fragment: { module, targets: [{ format: this.format }] },
    });
  }

  /** Null where the browser has no WebGPU, or no graphics driver it will use. */
  static async start(): Promise<LookProgram | null> {
    try {
      const adapter = await navigator.gpu?.requestAdapter({ powerPreference: "high-performance" });
      return adapter ? new LookProgram(await adapter.requestDevice()) : null;
    } catch {
      return null;
    }
  }

  /**
   * Makes a look ready. `read` gives one of the looks' files as text; `numbers` go over the look's own. `base` gives the
   * look it is laid over, for a caller that keeps the ones it has made: many looks are laid over the same few.
   */
  async look(
    name: string,
    read: (file: string) => Promise<string>,
    numbers: LookNumbers = {},
    base: (name: string) => Promise<ReadyLook> = (under) => this.look(under, read),
  ): Promise<ReadyLook> {
    const file = JSON.parse(await read(`${name}.json`)) as LookFile;
    const [under, ...shader] = await Promise.all([
      file.over ? base(file.over) : null,
      ...file.shader.map((f) => read(f)),
    ]);
    // Only the look's own names go into the shader: what an app passes in is never code.
    const constants = Object.keys(file.numbers).map(
      (k) => `const ${k} = ${wgsl(numbers[k] ?? (file.numbers[k] as LookNumber))};\n`,
    );
    const module = this.device.createShaderModule({ code: constants.join("") + shader.join("\n") });
    const full = (r: string) => {
      if (r === "under.0") return under!.last;
      if (r === "under.shape") return under!.shape!;
      return `${name}/${r}`;
    };
    const steps = await Promise.all(file.passes.map((pass) => this.step(name, pass, module, full)));
    const all = [...(under?.steps ?? []), ...steps];
    return {
      file,
      steps: all,
      pictures: JSON.stringify(all.map(({ look: of, pass: p }) => [of, p.name, p.targets, p.depth, p.size, p.samples])),
      last: `${name}/${file.passes.at(-1)!.name}.0`,
      shape: file.gives ? `${name}/${file.gives.shape}` : under?.shape,
    };
  }

  private async step(look: string, pass: LookPass, module: GPUShaderModule, full: (r: string) => string) {
    const { device } = this;
    const reads = pass.reads ?? [];
    const model = pass.draws !== "picture";
    const layout = device.createBindGroupLayout({
      entries: reads.map((r, binding) => ({
        binding,
        visibility: FRAGMENT,
        texture: { sampleType: r.includes(".") ? "float" : "depth" },
      })),
    });
    let offset = 0;
    const attributes = HOLDS.map((n, shaderLocation) => {
      const a = { format: `float32x${n}` as GPUVertexFormat, offset, shaderLocation };
      offset += 4 * n;
      return a;
    });
    const pipe = (cullMode: GPUCullMode) =>
      device.createRenderPipelineAsync({
        layout: device.createPipelineLayout({
          bindGroupLayouts: model ? [this.frameLayout, layout, this.partLayout] : [this.frameLayout, layout],
        }),
        vertex: { module, entryPoint: pass.vertex, buffers: model ? [{ arrayStride: STRIDE, attributes }] : [] },
        primitive: { cullMode },
        ...(pass.depth && {
          depthStencil: { format: "depth32float", depthWriteEnabled: true, depthCompare: "less" } as const,
        }),
        multisample: { count: pass.samples ?? 1 },
        ...(pass.fragment && {
          fragment: { module, entryPoint: pass.fragment, targets: (pass.targets ?? []).map((format) => ({ format })) },
        }),
      });
    const plain = pipe("none");
    const [open, culled] = await Promise.all([plain, model && pass.targets ? pipe("back") : plain]);
    return { look, pass, reads: reads.map(full), layout, pipe: open, culled };
  }

  /** Makes ready to move scenes. `read` gives one of the looks' files as text. Wanted before `scene` for one that moves. */
  async mover(read: (file: string) => Promise<string>) {
    const { device } = this;
    const module = device.createShaderModule({ code: await read("move.wgsl") });
    const kinds: GPUBufferBindingType[] = ["read-only-storage", "read-only-storage", "storage"];
    const layout = device.createBindGroupLayout({
      entries: kinds.map((type, binding) => ({ binding, visibility: COMPUTE, buffer: { type } })),
    });
    const pipe = await device.createComputePipelineAsync({
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
      compute: { module, entryPoint: "move_points" },
    });
    this.moving = { layout, pipe };
  }

  /** Puts a scene's arrays on the GPU. It can be drawn in its moves only after `mover`. */
  scene(facts: SceneFacts, data: ArrayBuffer): ReadyScene {
    const mine: { destroy: () => void }[] = [];
    const dispose = () => mine.forEach((m) => m.destroy());
    try {
      return { ...this.upload(facts, data, mine), dispose };
    } catch (why) {
      dispose(); // a file cut short is found out part of the way through
      throw why;
    }
  }

  private upload(facts: SceneFacts, data: ArrayBuffer, mine: { destroy: () => void }[]) {
    const { device } = this;
    const buffer = (from: Uint8Array<ArrayBuffer> | Float32Array<ArrayBuffer>, usage: number) => {
      const b = device.createBuffer({ size: from.byteLength, usage: usage | BUFFER.COPY_DST });
      device.queue.writeBuffer(b, 0, from);
      mine.push(b);
      return b;
    };
    const skin = (width: number, height: number, from: Uint8Array<ArrayBuffer>) => {
      const usage = TEXTURE.BINDING | TEXTURE.COPY_DST;
      const texture = device.createTexture({ size: [width, height], format: "rgba8unorm-srgb", usage });
      device.queue.writeTexture({ texture }, from, { bytesPerRow: width * 4 }, [width, height]);
      mine.push(texture);
      return texture.createView();
    };
    const white = skin(1, 1, new Uint8Array(4).fill(255));
    const skins = Object.fromEntries(
      Object.entries(facts.images).map(([key, i]) => [
        key,
        skin(i.width, i.height, new Uint8Array(data, i.at, i.width * i.height * 4)),
      ]),
    );
    const parts = facts.parts.map((part) => {
      const { colour, glow, metal, rough, transmission, cutoff } = part;
      const numbers = new Float32Array([...colour, ...glow, metal, rough, transmission, cutoff, 0]);
      const sampler = device.createSampler({
        magFilter: "linear",
        minFilter: "linear",
        addressModeU: WRAPS[part.wrap[0]!] ?? "repeat",
        addressModeV: WRAPS[part.wrap[1]!] ?? "repeat",
      });
      const image = (part.image === null ? undefined : skins[part.image]) ?? white;
      return {
        part,
        group: this.group(this.partLayout, [{ buffer: buffer(numbers, BUFFER.UNIFORM) }, image, sampler]),
      };
    });
    const split = facts.points * STRIDE;
    let mover: ReadyScene["mover"] = null;
    if (facts.moves && this.moving) {
      const { STORAGE, VERTEX: DRAWN } = BUFFER;
      const held = buffer(new Uint8Array(data, facts.moves.held, facts.points * HELD), STORAGE);
      const bones = buffer(new Uint8Array(data, facts.moves.still, facts.moves.bones * BONE * 4), STORAGE);
      // What a move does not change of a point is there from the start.
      const points = buffer(new Uint8Array(data, 0, split), STORAGE | DRAWN);
      const buffers = [held, bones, points].map((b) => ({ buffer: b }));
      mover = { data, bones, points, group: this.group(this.moving.layout, buffers) };
    }
    return {
      facts,
      parts,
      mover,
      points: buffer(new Uint8Array(data, 0, split), BUFFER.VERTEX),
      order: buffer(new Uint8Array(data, split, facts.corners * 4), BUFFER.INDEX),
    };
  }

  /**
   * Draws a look over a scene, filling the canvas. `ground` null leaves it cut out. The first frame of a look, or of a
   * size, is checked: WebGPU says only afterwards that a picture was too big or there was no memory for it. The promise
   * is true once that frame is known to be good, false if the GPU went meanwhile, and fails if it could not be drawn.
   * `move` draws the scene in one of its moves; without it, it stands as it was prepared.
   */
  draw(
    canvas: HTMLCanvasElement,
    look: ReadyLook,
    scene: ReadyScene,
    frame: LookFrame,
    ground: number[] | null,
    move: LookMove | null = null,
  ): Promise<boolean> | null {
    const { device } = this;
    if (!this.keep(look, frame.width, frame.height)) {
      this.paint(canvas, look, scene, frame, ground, move);
      return null;
    }
    device.pushErrorScope("validation");
    device.pushErrorScope("out-of-memory");
    let threw: unknown;
    try {
      this.paint(canvas, look, scene, frame, ground, move);
    } catch (why) {
      threw = why ?? new Error("The look could not be drawn.");
    }
    return Promise.all([device.popErrorScope(), device.popErrorScope()]).then(
      (errors) => {
        const wrong = threw ?? errors.find(Boolean);
        if (!wrong) return true;
        this.checked = null; // so the next frame is checked too
        throw wrong instanceof Error ? wrong : new Error((wrong as GPUError).message);
      },
      () => false,
    );
  }

  private paint(
    canvas: HTMLCanvasElement,
    look: ReadyLook,
    scene: ReadyScene,
    frame: LookFrame,
    ground: number[] | null,
    move: LookMove | null,
  ) {
    const { device } = this;
    const { width, height } = frame;
    const context = canvas.getContext("webgpu") as GPUCanvasContext;
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
    if (!this.canvasFor.has(canvas)) {
      context.configure({ device, format: this.format, alphaMode: "premultiplied" });
      this.canvasFor.add(canvas);
    }
    device.queue.writeBuffer(this.frame, 0, frameNumbers(scene.facts, frame, ground) as Float32Array<ArrayBuffer>);
    const orders = device.createCommandEncoder();
    if (move && !scene.mover) throw new Error("The scene was put on the GPU before `mover`, or has no moves.");
    const points = move && scene.mover ? this.move(orders, scene, scene.mover, move) : scene.points;
    for (const step of look.steps) this.run(orders, step, scene, points, width, height);
    const made = this.targets.get(look.last)!;
    const view = context.getCurrentTexture().createView();
    const out = orders.beginRenderPass({ colorAttachments: [{ view, loadOp: "clear", storeOp: "store" }] });
    out.setPipeline(this.showing);
    out.setBindGroup(0, this.group(this.showing.getBindGroupLayout(0), [made.createView()]));
    out.draw(3);
    out.end();
    device.queue.submit([orders.finish()]);
  }

  /** Puts the points where the bones have them, before any look draws, and gives them back. */
  private move(
    orders: GPUCommandEncoder,
    { facts }: ReadyScene,
    { data, bones, points, group }: NonNullable<ReadyScene["mover"]>,
    move: LookMove,
  ) {
    this.device.queue.writeBuffer(bones, 0, bonesAt(facts.moves!, data, move));
    const e = orders.beginComputePass();
    e.setPipeline(this.moving!.pipe);
    e.setBindGroup(0, group);
    e.dispatchWorkgroups(Math.ceil(facts.points / 64));
    e.end();
    return points;
  }

  private run(
    orders: GPUCommandEncoder,
    step: Step,
    scene: ReadyScene,
    points: GPUBuffer,
    width: number,
    height: number,
  ) {
    const { pass } = step;
    const size: [number, number] = pass.size ? [pass.size, pass.size] : [width, height];
    const samples = pass.samples ?? 1;
    const name = `${step.look}/${pass.name}`;
    const colorAttachments = (pass.targets ?? []).map((format, i): GPURenderPassColorAttachment => {
      const view = this.target(`${name}.${i}`, format, size).createView();
      if (samples === 1) return { view, loadOp: "clear", storeOp: "store" };
      const soft = this.target(`${name}.${i} soft`, format, size, samples).createView();
      return { view: soft, resolveTarget: view, loadOp: "clear", storeOp: "discard" };
    });
    const e = orders.beginRenderPass({
      colorAttachments,
      ...(pass.depth && {
        depthStencilAttachment: {
          view: this.target(name, "depth32float", size, samples).createView(),
          depthClearValue: 1,
          depthLoadOp: "clear",
          depthStoreOp: "store",
        } as const,
      }),
    });
    e.setBindGroup(0, this.frameGroup);
    e.setBindGroup(
      1,
      this.group(
        step.layout,
        step.reads.map((r) => this.targets.get(r)!.createView()),
      ),
    );
    if (pass.draws === "picture") {
      e.setPipeline(step.pipe);
      e.draw(3);
    } else {
      e.setVertexBuffer(0, points);
      e.setIndexBuffer(scene.order, "uint32");
      for (const { part, group } of scene.parts) {
        if (part.glass !== (pass.draws === "glass")) continue;
        e.setPipeline(part.both ? step.pipe : step.culled);
        e.setBindGroup(2, group);
        e.drawIndexed(part.count, 1, part.first);
      }
    }
    e.end();
  }

  private group(layout: GPUBindGroupLayout, resources: GPUBindingResource[]) {
    return this.device.createBindGroup({
      layout,
      entries: resources.map((resource, binding) => ({ binding, resource })),
    });
  }

  /**
   * The pictures the passes draw into last from frame to frame, until the size changes or a look wants others: another
   * folder's look can have the same name. True if this look or size has not been drawn before.
   */
  private keep(look: ReadyLook, width: number, height: number) {
    const what = `${look.pictures} ${width} ${height}`;
    const fresh = this.targetsFor !== what;
    if (fresh) {
      this.targets.forEach((t) => t.destroy());
      this.targets = new Map();
      this.targetsFor = what;
    }
    if (!fresh && this.checked === look) return false;
    this.checked = look;
    return true;
  }

  private target(key: string, format: GPUTextureFormat, size: [number, number], sampleCount = 1) {
    const had = this.targets.get(key);
    if (had) return had;
    const usage = TEXTURE.ATTACHMENT | (sampleCount === 1 ? TEXTURE.BINDING : 0);
    const made = this.device.createTexture({ size, format, sampleCount, usage });
    this.targets.set(key, made);
    return made;
  }

  dispose() {
    this.device.destroy();
  }
}
