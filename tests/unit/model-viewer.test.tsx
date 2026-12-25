import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { http, HttpResponse } from "msw";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MODEL_LOOKS, ModelViewer, type ModelFacts, type ModelLook } from "../../src/model";
import { readModel } from "../../src/model/model-stage";
import { renderWithStrata } from "../../src/testing";
import { server } from "../utils/server";
import { installFakeGl, type FakeGl } from "../utils/gl";

// three.js reads real GLB bytes here; the GPU is stood in for (tests/utils/gl.ts), so the picture itself is checked by
// the visual suite, in Chromium.

/** A GLB of one triangle, 2 wide, 4 high and flat, standing off the origin; `scale` is its node's. */
function triangleGlb({ scale = 1, points = [10, 0, 0, 12, 0, 0, 10, 4, 0] } = {}): ArrayBuffer {
  const bin = new Uint8Array(new Float32Array(points).buffer);
  const json = new TextEncoder().encode(
    JSON.stringify({
      asset: { version: "2.0" },
      scene: 0,
      scenes: [{ nodes: points.length ? [0] : [] }],
      nodes: [{ mesh: 0, scale: [scale, scale, scale] }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
      accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: "VEC3", min: [10, 0, 0], max: [12, 4, 0] }],
      bufferViews: [{ buffer: 0, byteLength: 36 }],
      buffers: [{ byteLength: 36 }],
    }),
  );
  const padded = Math.ceil(json.length / 4) * 4;
  const out = new Uint8Array(12 + 8 + padded + 8 + bin.length).fill(0x20);
  const v = new DataView(out.buffer);
  const words = (at: number, ...values: number[]) => values.forEach((x, i) => v.setUint32(at + i * 4, x, true));
  words(0, 0x46546c67, 2, out.length, padded, 0x4e4f534a);
  out.set(json, 20);
  words(20 + padded, bin.length, 0x004e4942);
  out.set(bin, 28 + padded);
  return out.buffer;
}

describe("readModel", () => {
  it("tells the real size and stands the model in a sphere of radius 1 round the origin", async () => {
    const model = await readModel(triangleGlb({ scale: 100 }), "http://localhost/a.glb");
    expect(model.facts).toEqual({ size: { width: 200, height: 400, depth: 0 }, triangles: 1 });
    // The middle is (1100, 200, 0) and every corner of a right triangle in its box is √(100² + 200²) from it.
    const reach = Math.hypot(100, 200);
    expect(model.root.scale.x).toBeCloseTo(1 / reach);
    expect(model.root.position.x).toBeCloseTo(-1100 / reach);
    expect(model.root.position.y).toBeCloseTo(-200 / reach);
  });

  it("refuses a file with nothing in it, and one that is not a model", async () => {
    await expect(readModel(triangleGlb({ points: [] }), "http://localhost/a.glb")).rejects.toThrow();
    await expect(readModel(new TextEncoder().encode("<html>").buffer, "http://localhost/a.glb")).rejects.toThrow();
  });
});

describe("ModelViewer", () => {
  let gl: FakeGl;
  beforeEach(() => void (gl = installFakeGl()));
  afterEach(() => gl.uninstall());
  const still = () => document.querySelector("img");
  const serve = (path: string, body: () => Response | Promise<Response>) => server.use(http.get(path, body));

  it("shows the still and says it is loading, then draws the model and tells its size", async () => {
    let send = () => {};
    const held = new Promise<void>((r) => (send = r));
    serve("/models/a.glb", async () => {
      await held;
      return HttpResponse.arrayBuffer(triangleGlb());
    });
    const facts: ModelFacts[] = [];
    renderWithStrata(
      <ModelViewer src="/models/a.glb" label="Kite" still="/a.png" onLoad={(f) => void facts.push(f)} />,
    );
    expect(screen.getByText("Loading Kite…")).toHaveAttribute("role", "status");
    expect(still()).toHaveAttribute("src", "/a.png");
    send();
    await waitFor(() => expect(still()).toBeNull());
    expect(gl.draws).toBeGreaterThan(0);
    expect(screen.queryByText("Loading Kite…")).toBeNull();
    expect(facts).toEqual([{ size: { width: 2, height: 4, depth: 0 }, triangles: 1 }]);
    expect(screen.getByRole("group", { name: "Kite" })).toBeInTheDocument();
  });

  it("keeps the still when the file is missing, says so, and tries again", async () => {
    serve("/models/a.glb", () => new HttpResponse(null, { status: 404 }));
    renderWithStrata(<ModelViewer src="/models/a.glb" label="Kite" still="/a.png" />);
    expect(await screen.findByText("The model's file is not there.")).toHaveAttribute("role", "status");
    expect(still()).toBeInTheDocument();
    serve("/models/a.glb", () => HttpResponse.arrayBuffer(triangleGlb()));
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(still()).toBeNull());
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it.each([
    ["the server failed", () => new HttpResponse(null, { status: 503 }), "The server did not send the model (503)."],
    ["the connection failed", () => HttpResponse.error(), "The model's file could not be fetched."],
    ["the file is not a model", () => HttpResponse.text("<html>"), "The model's file cannot be read."],
  ])("says why when %s", async (_why, answer, words) => {
    serve("/models/a.glb", answer as () => Response);
    renderWithStrata(<ModelViewer src="/models/a.glb" label="Kite" />);
    expect(await screen.findByText(words)).toBeInTheDocument();
  });

  it("goes back to the still for another model, and never shows the one that was left behind", async () => {
    let send = () => {};
    const held = new Promise<void>((r) => (send = r));
    serve("/models/slow.glb", async () => {
      await held;
      return HttpResponse.arrayBuffer(triangleGlb({ scale: 9 }));
    });
    serve("/models/b.glb", () => HttpResponse.arrayBuffer(triangleGlb()));
    const facts: ModelFacts[] = [];
    const onLoad = (f: ModelFacts) => void facts.push(f);
    const { rerender } = renderWithStrata(
      <ModelViewer src="/models/slow.glb" label="Slow" still="/slow.png" onLoad={onLoad} />,
    );
    rerender(<ModelViewer src="/models/b.glb" label="Kite" still="/b.png" onLoad={onLoad} />);
    expect(still()).toHaveAttribute("src", "/b.png");
    send();
    await waitFor(() => expect(still()).toBeNull());
    expect(facts.map((f) => f.size.width)).toEqual([2]);
  });

  it("keeps the still where the browser has no WebGL", async () => {
    gl.uninstall();
    gl = installFakeGl({ webgl2: false });
    serve("/models/a.glb", () => HttpResponse.arrayBuffer(triangleGlb()));
    renderWithStrata(<ModelViewer src="/models/a.glb" label="Kite" still="/a.png" />);
    expect(await screen.findByText("This browser cannot draw the 3D view.")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("Loading Kite…")).toBeNull());
    expect(still()).toBeInTheDocument();
  });
});

describe("ModelViewer looks", () => {
  let gl: FakeGl;
  beforeEach(() => void (gl = installFakeGl()));
  afterEach(() => gl.uninstall());

  it("draws each look, turns a flat one side on and turns it back", async () => {
    server.use(http.get("/models/a.glb", () => HttpResponse.arrayBuffer(triangleGlb())));
    const view = (look: ModelLook) => <ModelViewer src="/models/a.glb" label="Kite" look={look} />;
    const { rerender } = renderWithStrata(view("standard"));
    await waitFor(() => expect(gl.draws).toBeGreaterThan(0));
    const camera = () => screen.getByRole("img").getAttribute("aria-label");
    const opening = camera();
    for (const look of MODEL_LOOKS.filter((l) => l !== "standard")) {
      const before = gl.draws;
      rerender(view(look));
      await waitFor(() => expect(gl.draws).toBeGreaterThan(before));
    }
    expect(camera()).not.toBe(opening); // `flat` is last
    rerender(view("standard"));
    await waitFor(() => expect(camera()).toBe(opening));
  });
});
