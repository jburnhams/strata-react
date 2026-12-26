import type { PanoramaView } from "./projection";

// The WebGPU side of `PanoramaViewer` (strata-react issue #178): one full-screen triangle, and a
// fragment shader that does for every pixel what `project`/`unproject` do for one (projection.ts holds
// the same formulas, and tests hold the two to each other): build the ray through the pixel from the
// view's yaw, pitch and field of view, turn it into longitude and latitude, and read the equirectangular
// texture there. The texture repeats across the seam (longitude) and clamps at the poles. No mipmaps:
// the longitude wraps with an `atan`, whose jump at the seam would make a mipmapped lookup draw a line
// one pixel wide down it; `textureSampleLevel` at level 0 draws none.
//
// WebGPU with no WebGL fallback (2026-12-26): a browser without it gets the viewer's flat picture.
//
// Cost, as documented for apps: one texture upload per *drawn video frame*
// (`copyExternalImageToTexture` of the `<video>`), none for a still picture (uploaded once), and a draw
// only when the view, the size or the picture changed, never on a timer.

// The spec's usage flags, written out: TypeScript's DOM types name the WebGPU objects but not these.
const BUFFER = { COPY_DST: 0x8, UNIFORM: 0x40 };
const TEXTURE = { COPY_DST: 0x2, BINDING: 0x4, RENDER_ATTACHMENT: 0x10 };

const SHADER = `
struct View { yaw: f32, pitch: f32, tanHalf: f32, aspect: f32 }
@group(0) @binding(0) var<uniform> view: View;
@group(0) @binding(1) var picture: texture_2d<f32>;
@group(0) @binding(2) var linear: sampler;
struct Corner { @builtin(position) position: vec4f, @location(0) ndc: vec2f }

// One triangle that covers the screen.
@vertex fn vertex(@builtin(vertex_index) i: u32) -> Corner {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0;
  return Corner(vec4f(p, 0.0, 1.0), p);
}

const PI = 3.14159265358979;
@fragment fn fragment(in: Corner) -> @location(0) vec4f {
  let forward = vec3f(cos(view.pitch) * sin(view.yaw), sin(view.pitch), cos(view.pitch) * cos(view.yaw));
  let right = vec3f(cos(view.yaw), 0.0, -sin(view.yaw));
  let up = vec3f(-sin(view.pitch) * sin(view.yaw), cos(view.pitch), -sin(view.pitch) * cos(view.yaw));
  let ray = normalize(forward + in.ndc.x * view.tanHalf * right + in.ndc.y * (view.tanHalf / view.aspect) * up);
  let lon = atan2(ray.x, ray.z);
  let lat = asin(clamp(ray.y, -1.0, 1.0));
  return textureSampleLevel(picture, linear, vec2f(lon / (2.0 * PI) + 0.5, 0.5 - lat / PI), 0.0);
}`;

/** Anything WebGPU can copy into a texture: a decoded image or a playing video. */
export type PanoramaPicture = HTMLImageElement | HTMLVideoElement | ImageBitmap | HTMLCanvasElement;

/** What draws the window. */
export type PanoramaRenderer = {
  /** Sends the picture to the GPU. Call when the picture is a new one (an image) or a new frame (a video). */
  upload: (picture: PanoramaPicture) => void;
  /** Draws the view into a canvas of `width` by `height` device pixels. */
  draw: (view: PanoramaView, width: number, height: number) => void;
  /** How many times `upload` has sent a picture (a video frame, an image), for the documented cost and for tests. */
  uploads: () => number;
  /** Resolves if the GPU is taken away (a reset, a background tab); make a new renderer then. */
  lost: Promise<unknown>;
  /** Frees the GPU objects. */
  dispose: () => void;
};

const sizeOf = (p: PanoramaPicture): [number, number] => {
  if ("videoWidth" in p) return [p.videoWidth, p.videoHeight];
  if ("naturalWidth" in p) return [p.naturalWidth, p.naturalHeight];
  return [p.width, p.height];
};

/**
 * Makes a renderer on `canvas`, or null where WebGPU is not available (the viewer then shows the flat
 * picture). `cancelled` is asked after the waiting and before the canvas is touched: an answer nobody
 * wants any more must not take the canvas from a newer renderer.
 */
export async function createRenderer(
  canvas: HTMLCanvasElement,
  cancelled: () => boolean = () => false,
): Promise<PanoramaRenderer | null> {
  let device: GPUDevice;
  try {
    const adapter = await navigator.gpu?.requestAdapter();
    if (!adapter) return null;
    // 360 pictures are often wider than the 8192 a device allows unless asked.
    device = await adapter.requestDevice({
      requiredLimits: { maxTextureDimension2D: adapter.limits.maxTextureDimension2D },
    });
  } catch {
    return null;
  }
  if (cancelled()) {
    device.destroy();
    return null;
  }
  // Only now: a canvas that has given a WebGPU context never gives a 2D one, which the flat picture needs.
  const context = canvas.getContext("webgpu") as GPUCanvasContext | null;
  if (!context) {
    device.destroy();
    return null;
  }
  const format = navigator.gpu.getPreferredCanvasFormat();
  context.configure({ device, format });
  const module = device.createShaderModule({ code: SHADER });
  const pipeline = device.createRenderPipeline({
    layout: "auto",
    vertex: { module },
    fragment: { module, targets: [{ format }] },
  });
  const uniforms = device.createBuffer({ size: 16, usage: BUFFER.UNIFORM | BUFFER.COPY_DST });
  const sampler = device.createSampler({
    addressModeU: "repeat",
    addressModeV: "clamp-to-edge",
    magFilter: "linear",
    minFilter: "linear",
  });
  let texture: GPUTexture | undefined;
  let bind: GPUBindGroup | undefined;
  let uploaded = 0;

  return {
    upload(picture) {
      const [width, height] = sizeOf(picture);
      if (!texture || texture.width !== width || texture.height !== height) {
        texture?.destroy();
        texture = device.createTexture({
          size: [width, height],
          format: "rgba8unorm",
          usage: TEXTURE.BINDING | TEXTURE.COPY_DST | TEXTURE.RENDER_ATTACHMENT,
        });
        bind = device.createBindGroup({
          layout: pipeline.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: { buffer: uniforms } },
            { binding: 1, resource: texture.createView() },
            { binding: 2, resource: sampler },
          ],
        });
      }
      device.queue.copyExternalImageToTexture({ source: picture }, { texture }, [width, height]);
      uploaded++;
    },
    draw(view, width, height) {
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginRenderPass({
        colorAttachments: [
          {
            view: context.getCurrentTexture().createView(),
            loadOp: "clear",
            storeOp: "store",
            clearValue: [0, 0, 0, 1],
          },
        ],
      });
      // Black until a picture has arrived.
      if (bind) {
        const rad = Math.PI / 180;
        const values = [view.yaw * rad, view.pitch * rad, Math.tan((view.fov * rad) / 2), width / height];
        device.queue.writeBuffer(uniforms, 0, new Float32Array(values));
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, bind);
        pass.draw(3);
      }
      pass.end();
      device.queue.submit([encoder.finish()]);
    },
    uploads: () => uploaded,
    lost: device.lost,
    dispose() {
      texture?.destroy();
      uniforms.destroy();
      device.destroy();
    },
  };
}
