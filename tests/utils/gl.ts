// jsdom has no canvas and no GPU. This gives the canvas the parts of a WebGL2 context and a 2D context
// that `PanoramaViewer` (and three.js, for `ModelViewer`) calls, and keeps what it was told: the uniforms of the last draw, how many
// draws and texture uploads there were, and the 2D drawing. The viewer, its maths and its events are
// the real ones; this plays the GPU. The real shader runs in Chromium in Storybook and the visual suite.
export type FakeGl = {
  draws: number;
  uploads: number;
  /** The uniforms as last set: yaw and pitch in radians, tanHalf, aspect. */
  uniforms: Record<string, number>;
  /** 2D drawing: `drawImage` calls with their arguments. */
  drawImages: unknown[][];
  /** 2D `putImageData` calls: the pixels written, with their size. */
  puts: { width: number; height: number; data: Uint8ClampedArray }[];
  contexts: number;
  uninstall: () => void;
  canvas: () => HTMLCanvasElement | null;
  /** Takes the WebGPU device away, as a GPU reset does. */
  lose: () => void;
};

export function installFakeGl({ webgl2 = true, webgpu = true }: { webgl2?: boolean; webgpu?: boolean } = {}): FakeGl {
  const proto = HTMLCanvasElement.prototype;
  const saved = Object.getOwnPropertyDescriptor(proto, "getContext");
  const state = {
    draws: 0,
    uploads: 0,
    uniforms: {} as Record<string, number>,
    drawImages: [] as unknown[][],
    puts: [] as { width: number; height: number; data: Uint8ClampedArray }[],
    contexts: 0,
  };
  let last: HTMLCanvasElement | null = null;
  const names = new Map<unknown, string>();
  const gl: Record<string, unknown> = new Proxy(
    {
      getShaderParameter: () => true,
      getProgramParameter: () => true,
      getUniformLocation: (_p: unknown, name: string) => {
        const loc = { name };
        names.set(loc, name);
        return loc;
      },
      getAttribLocation: () => 0,
      uniform1f: (loc: unknown, value: number) => void (state.uniforms[names.get(loc) as string] = value),
      uniform1i: () => {},
      texImage2D: () => void state.uploads++,
      drawArrays: () => void state.draws++,
      // What three.js asks of a context before and while it draws (`ModelViewer`).
      drawElements: () => void state.draws++,
      getContextAttributes: () => ({ alpha: true, antialias: true, depth: true, premultipliedAlpha: true }),
      getExtension: () => null,
      getSupportedExtensions: () => [],
      getParameter: () => "WebGL 2.0",
      getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }),
      getActiveUniform: () => ({ name: "uFake", size: 1, type: 1 }),
      getActiveAttrib: () => ({ name: "position", size: 1, type: 1 }),
      getProgramInfoLog: () => "",
      getShaderInfoLog: () => "",
      checkFramebufferStatus: () => 1,
      createFramebuffer: () => ({}),
      createRenderbuffer: () => ({}),
      createVertexArray: () => ({}),
      createShader: () => ({}),
      createProgram: () => ({}),
      createBuffer: () => ({}),
      createTexture: () => ({}),
    } as Record<string, unknown>,
    {
      get(target, key: string) {
        if (key === "canvas") return last;
        if (key in target) return target[key];
        // Constants (gl.TEXTURE_2D…) are numbers; everything else is a function that does nothing.
        return /^[A-Z0-9_]+$/.test(key) ? 1 : () => {};
      },
    },
  );
  const ctx2d = {
    fillStyle: "",
    fillRect: () => {},
    drawImage: (...args: unknown[]) => void state.drawImages.push(args),
    createImageData: (width: number, height: number) => ({
      width,
      height,
      data: new Uint8ClampedArray(width * height * 4),
    }),
    putImageData: (image: { width: number; height: number; data: Uint8ClampedArray }) => void state.puts.push(image),
  };
  // The parts of WebGPU that `PanoramaViewer` calls. Losing the device is `lose()`.
  let lose = () => {};
  const nothing = () => {};
  const device = () => ({
    lost: new Promise<void>((resolve) => (lose = resolve)),
    createShaderModule: () => ({}),
    createRenderPipeline: () => ({ getBindGroupLayout: () => ({}) }),
    createBuffer: () => ({ destroy: nothing }),
    createSampler: () => ({}),
    createBindGroup: () => ({}),
    createTexture: ({ size: [width, height] }: { size: number[] }) => ({
      width,
      height,
      createView: () => ({}),
      destroy: nothing,
    }),
    createCommandEncoder: () => ({
      beginRenderPass: () => ({
        setPipeline: nothing,
        setBindGroup: nothing,
        draw: () => void state.draws++,
        end: nothing,
      }),
      finish: () => ({}),
    }),
    queue: {
      copyExternalImageToTexture: () => void state.uploads++,
      writeBuffer: (_buffer: unknown, _offset: number, values: Float32Array) => {
        const [uYaw, uPitch, uTanHalf, uAspect] = values;
        Object.assign(state.uniforms, { uYaw, uPitch, uTanHalf, uAspect });
      },
      submit: nothing,
    },
    destroy: nothing,
  });
  const gpu = {
    requestAdapter: async () => ({
      limits: { maxTextureDimension2D: 16384 },
      requestDevice: async () => device(),
    }),
    getPreferredCanvasFormat: () => "bgra8unorm",
  };
  const savedGpu = Object.getOwnPropertyDescriptor(navigator, "gpu");
  Object.defineProperty(navigator, "gpu", { configurable: true, value: webgpu ? gpu : undefined });
  Object.defineProperty(proto, "getContext", {
    configurable: true,
    value(this: HTMLCanvasElement, type: string) {
      last = this;
      state.contexts++;
      if (type === "webgl2") return webgl2 ? gl : null;
      if (type === "webgpu") {
        return { configure: nothing, getCurrentTexture: () => ({ createView: () => ({}) }) };
      }
      if (type === "2d") return ctx2d;
      return null;
    },
  });
  return {
    get draws() {
      return state.draws;
    },
    get uploads() {
      return state.uploads;
    },
    get uniforms() {
      return state.uniforms;
    },
    get drawImages() {
      return state.drawImages;
    },
    get puts() {
      return state.puts;
    },
    get contexts() {
      return state.contexts;
    },
    canvas: () => last,
    lose: () => lose(),
    uninstall() {
      if (savedGpu) Object.defineProperty(navigator, "gpu", savedGpu);
      else delete (navigator as unknown as Record<string, unknown>).gpu;
      if (saved) Object.defineProperty(proto, "getContext", saved);
      else delete (proto as unknown as Record<string, unknown>).getContext;
    },
  };
}

/** Makes an image load by itself when it is given a `src`, as a browser's decoder does: `naturalWidth` and `naturalHeight` are the picture's. */
export function installFakeImages(width = 2048, height = 1024): () => void {
  const proto = HTMLImageElement.prototype;
  const src = Object.getOwnPropertyDescriptor(proto, "src")!;
  const saved = (["naturalWidth", "naturalHeight"] as const).map(
    (name) => [name, Object.getOwnPropertyDescriptor(proto, name)] as const,
  );
  Object.defineProperty(proto, "src", {
    configurable: true,
    get(this: HTMLImageElement) {
      return src.get!.call(this);
    },
    set(this: HTMLImageElement, value: string) {
      src.set!.call(this, value);
      queueMicrotask(() => this.onload?.(new Event("load")));
    },
  });
  Object.defineProperty(proto, "naturalWidth", { configurable: true, get: () => width });
  Object.defineProperty(proto, "naturalHeight", { configurable: true, get: () => height });
  return () => {
    Object.defineProperty(proto, "src", src);
    for (const [name, d] of saved) {
      if (d) Object.defineProperty(proto, name, d);
    }
  };
}
