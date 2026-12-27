// jsdom has no GPU. This stands in for WebGPU's device where `LookProgram` draws: it makes nothing, and keeps the shader
// code it was given, how often each pass drew, and the numbers written. The real shaders run in Chromium, in the visual
// suite (stories tagged `visual-webgpu`).
export type FakeGpu = {
  code: string[];
  /** Names of the pipelines' fragment programs, in the order they drew. */
  drew: string[];
  /** The last numbers sent for the frame (`Frame` in common.wgsl). */
  frame: () => Float32Array;
  /** Buffers and textures made and not yet destroyed. */
  alive: () => number;
  /** Takes the GPU away, as a driver reset does. */
  lose: () => void;
  /** The widest picture the device takes; a wider one is an error it tells of afterwards, as WebGPU does. */
  widest: number;
  /** The kinds of the pictures made, in order. */
  formats: string[];
  /** The bones last sent, for a scene that moves. */
  bones: () => Float32Array | null;
  /** How many groups of points each move posed. */
  moved: number[];
  uninstall: () => void;
};

export function installFakeGpu({ adapter = true } = {}): FakeGpu {
  const saved = Object.getOwnPropertyDescriptor(navigator, "gpu");
  const proto = HTMLCanvasElement.prototype;
  const getContext = Object.getOwnPropertyDescriptor(proto, "getContext")!;
  const code: string[] = [];
  const drew: string[] = [];
  const alive = new Set<object>();
  const formats: string[] = [];
  const moved: number[] = [];
  const limits = { widest: 8192 };
  const scopes: { kind: string; error: { message: string } | null }[] = [];
  let frame: Float32Array = new Float32Array(48);
  let bones: Float32Array | null = null;
  let lose = () => {};
  const made = (more: object = {}) => {
    const it = { ...more, destroy: () => void alive.delete(it), createView: () => ({}) };
    alive.add(it);
    return it;
  };
  const pass = () => {
    let now = "";
    return {
      setPipeline: (p: { draws: string }) => void (now = p.draws),
      setBindGroup: () => {},
      setVertexBuffer: () => {},
      setIndexBuffer: () => {},
      draw: () => void drew.push(now),
      drawIndexed: () => void drew.push(now),
      end: () => {},
    };
  };
  type Pipeline = { vertex: { entryPoint?: string }; fragment?: { entryPoint?: string } };
  const pipeline = (d: Pipeline) => ({
    draws: d.fragment ? (d.fragment.entryPoint ?? "show") : d.vertex.entryPoint,
    getBindGroupLayout: () => ({}),
  });
  const device = () => ({
    lost: new Promise<void>((resolve) => (lose = resolve)),
    destroy: () => alive.clear(),
    createBindGroupLayout: () => ({}),
    createPipelineLayout: () => ({}),
    createBindGroup: () => ({}),
    createSampler: () => ({}),
    createShaderModule: (d: { code: string }) => void code.push(d.code),
    createRenderPipeline: pipeline,
    createRenderPipelineAsync: (d: Pipeline) => Promise.resolve(pipeline(d)),
    createBuffer: (d: { size: number }) => made(d),
    createTexture: (d: { size: number[]; format: string }) => {
      const scope = scopes.findLast((at) => at.kind === "validation");
      if (d.size[0]! > limits.widest && scope) scope.error ??= { message: "too wide" };
      formats.push(d.format);
      return made();
    },
    pushErrorScope: (kind: string) => void scopes.push({ kind, error: null }),
    popErrorScope: () => Promise.resolve(scopes.pop()!.error),
    createComputePipelineAsync: (d: { compute: { entryPoint: string } }) =>
      Promise.resolve({ draws: d.compute.entryPoint }),
    createCommandEncoder: () => ({
      beginRenderPass: pass,
      beginComputePass: () => ({
        ...pass(),
        dispatchWorkgroups: (n: number) => void (moved.push(n), drew.push("move")),
      }),
      finish: () => ({}),
    }),
    queue: {
      writeBuffer: (_: unknown, __: number, data: ArrayBufferView) => {
        if (data instanceof Float32Array && data.length === 48) frame = data;
        else if (data instanceof Float32Array && data.length % 12 === 0) bones = data;
      },
      writeTexture: () => {},
      submit: () => {},
    },
  });
  Object.defineProperty(navigator, "gpu", {
    configurable: true,
    value: {
      requestAdapter: () => Promise.resolve(adapter ? { requestDevice: () => Promise.resolve(device()) } : null),
      getPreferredCanvasFormat: () => "bgra8unorm",
    },
  });
  Object.defineProperty(proto, "getContext", {
    configurable: true,
    value: () => ({ configure: () => {}, getCurrentTexture: () => ({ createView: () => ({}) }) }),
  });
  return {
    code,
    drew,
    frame: () => frame,
    alive: () => alive.size,
    lose: () => lose(),
    formats,
    moved,
    bones: () => bones,
    get widest() {
      return limits.widest;
    },
    set widest(to) {
      limits.widest = to;
    },
    uninstall() {
      if (saved) Object.defineProperty(navigator, "gpu", saved);
      else delete (navigator as unknown as Record<string, unknown>).gpu;
      Object.defineProperty(proto, "getContext", getContext);
    },
  };
}
