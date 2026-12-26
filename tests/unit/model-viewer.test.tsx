import * as React from "react";
import type { OrbitCamera } from "../../src/scene/camera";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { http, HttpResponse } from "msw";
import {
  Box3,
  Mesh,
  MeshPhysicalMaterial,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
  type BufferGeometry,
  type Material,
  type Matrix4,
  type ShaderMaterial,
} from "three";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MODEL_LOOKS, MODEL_CAMERA, ModelViewer, type ModelFacts, type ModelLook } from "../../src/model";
import { readModel } from "../../src/model/model-stage";
import { Lamplit } from "../../src/model/lamplit";
import { due } from "../../src/model/sounds";
import { renderWithStrata } from "../../src/testing";
import { server } from "../utils/server";
import { installFakeGl, type FakeGl } from "../utils/gl";

// three.js reads real GLB bytes here; the GPU is stood in for (tests/utils/gl.ts), so the picture itself is checked by
// the visual suite, in Chromium.

/** A GLB of one triangle, 2 wide, 4 high and flat, standing off the origin; `scale` is its node's. */
function triangleGlb({ scale = 1, points = [10, 0, 0, 12, 0, 0, 10, 4, 0], clips = [] as string[] } = {}): ArrayBuffer {
  // Each clip lifts the node from 0 to 5 over two seconds.
  const track = [0, 2, 0, 0, 0, 0, 5, 0];
  const bin = new Uint8Array(new Float32Array(clips.length ? [...points, ...track] : points).buffer);
  const json = new TextEncoder().encode(
    JSON.stringify({
      asset: { version: "2.0" },
      scene: 0,
      scenes: [{ nodes: points.length ? [0] : [] }],
      nodes: [{ mesh: 0, scale: [scale, scale, scale] }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
      accessors: [
        { bufferView: 0, componentType: 5126, count: 3, type: "VEC3", min: [10, 0, 0], max: [12, 4, 0] },
        ...(clips.length
          ? [
              { bufferView: 1, componentType: 5126, count: 2, type: "SCALAR", min: [0], max: [2] },
              { bufferView: 2, componentType: 5126, count: 2, type: "VEC3" },
            ]
          : []),
      ],
      bufferViews: [
        { buffer: 0, byteLength: 36 },
        ...(clips.length
          ? [
              { buffer: 0, byteOffset: 36, byteLength: 8 },
              { buffer: 0, byteOffset: 44, byteLength: 24 },
            ]
          : []),
      ],
      buffers: [{ byteLength: bin.length }],
      animations: clips.length
        ? clips.map((name) => ({
            name,
            samplers: [{ input: 1, output: 2 }],
            channels: [{ sampler: 0, target: { node: 0, path: "translation" } }],
          }))
        : undefined,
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
    expect(model.facts).toEqual({ size: { width: 200, height: 400, depth: 0 }, triangles: 1, clips: [] });
    // The middle is (1100, 200, 0) and every corner of a right triangle in its box is √(100² + 200²) from it.
    const reach = Math.hypot(100, 200);
    expect(model.root.scale.x).toBeCloseTo(1 / reach);
    expect(model.root.position.x).toBeCloseTo(-1100 / reach);
    expect(model.root.position.y).toBeCloseTo(-200 / reach);
  });

  it("names the movements, plays one and puts the model back at rest", async () => {
    const model = await readModel(triangleGlb({ clips: ["Walk"] }), "http://localhost/a.glb");
    expect(model.facts.clips).toEqual(["Walk"]);
    const node = model.root.children[0]!.children[0]!;
    model.play("Walk");
    model.advance(1);
    expect(node.position.y).toBeCloseTo(2.5);
    model.play(null);
    expect(node.position.y).toBe(0);
    model.dispose();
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
    expect(facts).toEqual([{ size: { width: 2, height: 4, depth: 0 }, triangles: 1, clips: [] }]);
    expect(screen.getByRole("group", { name: "Kite" })).toBeInTheDocument();
  });

  it("turns every viewer that holds the same view together", async () => {
    serve("/models/a.glb", () => HttpResponse.arrayBuffer(triangleGlb()));
    const moved = vi.fn<(view: OrbitCamera) => void>();
    function Two() {
      const [view, setView] = React.useState(MODEL_CAMERA);
      return ["Kite", "Box"].map((label) => (
        <ModelViewer
          key={label}
          src="/models/a.glb"
          label={label}
          view={view}
          onViewChange={(v) => {
            moved(v);
            setView(v);
          }}
        />
      ));
    }
    renderWithStrata(<Two />);
    const [first, second] = ["Kite", "Box"].map((name) => screen.getByRole("group", { name }));
    const words = () => second.querySelector("canvas")?.getAttribute("aria-label");
    const before = words();
    first.focus();
    await userEvent.keyboard("{ArrowLeft}");
    expect(moved).toHaveBeenLastCalledWith(expect.objectContaining({ distance: MODEL_CAMERA.distance }));
    expect(moved.mock.lastCall?.[0].yaw).not.toBe(MODEL_CAMERA.yaw);
    await waitFor(() => expect(words()).not.toBe(before));
  });

  it("leaves a held view as it is when a flat model loads", async () => {
    serve("/models/a.glb", () => HttpResponse.arrayBuffer(triangleGlb()));
    const moved = vi.fn<(view: OrbitCamera) => void>();
    renderWithStrata(
      <ModelViewer src="/models/a.glb" label="Kite" look="flat" view={MODEL_CAMERA} onViewChange={moved} />,
    );
    await waitFor(() => expect(gl.draws).toBeGreaterThan(0));
    expect(moved).not.toHaveBeenCalled();
  });

  it("marks the still while the file it has is not yet drawn", async () => {
    serve("/models/a.glb", () => HttpResponse.arrayBuffer(triangleGlb()));
    // The state between arriving and drawn is brief, so every change to the page is watched for it.
    let marked = false;
    const watch = new MutationObserver(() => {
      marked ||= document.querySelector("[data-visual-wait]") !== null;
    });
    watch.observe(document.body, { subtree: true, childList: true, attributes: true });
    const { container } = renderWithStrata(<ModelViewer src="/models/a.glb" label="Kite" still="/a.png" />);
    expect(container.querySelector("[data-visual-wait]")).toBeNull(); // nothing has arrived yet
    await waitFor(() => expect(gl.draws).toBeGreaterThan(0));
    await waitFor(() => expect(container.querySelector("[data-visual-wait]")).toBeNull());
    watch.disconnect();
    expect(marked).toBe(true);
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
    rerender(view("flat"));
    await waitFor(() => expect(camera()).not.toBe(opening));
    rerender(view("standard"));
    await waitFor(() => expect(camera()).toBe(opening));
  });
});

describe("the lamplit look", () => {
  let gl: FakeGl;
  beforeEach(() => void (gl = installFakeGl()));
  afterEach(() => gl.uninstall());

  const dressed = async (change: (own: MeshPhysicalMaterial) => void = () => {}) => {
    const model = await readModel(triangleGlb({ scale: 3 }), "https://example.test/a.glb");
    const canvas = document.createElement("canvas");
    const renderer = new WebGLRenderer({ canvas, context: canvas.getContext("webgl2") as WebGL2RenderingContext });
    const scene = new Scene().add(model.root);
    let mesh = undefined as unknown as Mesh<BufferGeometry, MeshPhysicalMaterial>;
    model.root.traverse((o) => void (o instanceof Mesh && (mesh = o)));
    mesh.material = new MeshPhysicalMaterial({ metalness: 0.4, roughness: 0.1 });
    change(mesh.material);
    const own = { material: mesh.material, geometry: mesh.geometry };
    const look = new Lamplit(renderer);
    look.dress(model.root, new Box3().setFromObject(model.root));
    const camera = new PerspectiveCamera(30, 1, 0.1, 20);
    camera.position.z = 4;
    camera.updateMatrixWorld();
    return { look, mesh, own, scene, camera, renderer, worn: (mesh.material as unknown as ShaderMaterial).uniforms };
  };

  it("paints with the model's own colours, without the shine of a pack's defaults, and gives everything back", async () => {
    const { look, mesh, own, worn } = await dressed((m) => m.color.set("#336699"));
    expect(mesh.material).not.toBe(own.material);
    expect(worn.paint!.value).toBe(own.material.color);
    expect([worn.metal!.value, worn.rough!.value, worn.clear!.value]).toEqual([0, 0.45, 1]);
    look.undress();
    expect(mesh.material).toBe(own.material);
    expect(mesh.geometry).toBe(own.geometry);
    look.dispose();
  });

  it("looks its brush marks up where the paint was at rest, at the size the model is shown", async () => {
    const { look, mesh, worn } = await dressed();
    const before = (worn.atRest!.value as Matrix4).clone();
    mesh.position.x += 5; // a part that a movement has carried off
    mesh.updateMatrixWorld(true);
    look.undress();
    look.dress(mesh.parent!.parent!, new Box3());
    const again = (mesh.material as unknown as ShaderMaterial).uniforms.atRest!.value as Matrix4;
    expect(again.elements).toEqual(before.elements);
    look.dispose();
  });

  it("draws glass in a pass of its own, over what is behind it", async () => {
    // A solid wall beside the model, and what each pass is given: which of the two show, and whether the pass that
    // puts the glass over the rest is told there is any.
    const passes = async (change?: (own: MeshPhysicalMaterial) => void) => {
      const { look, mesh, scene, camera, renderer } = await dressed(change);
      look.undress();
      const root = mesh.parent!.parent!;
      const wall = new Mesh(mesh.geometry, new MeshPhysicalMaterial());
      root.add(wall);
      look.dress(root, new Box3().setFromObject(root));
      const seen: string[] = [];
      const render = vi.spyOn(renderer, "render").mockImplementation((drawn) => {
        if (drawn !== scene) {
          const { panes } = ((drawn.children[0] as Mesh).material as ShaderMaterial).uniforms;
          return void seen.push(panes ? `over: ${String(panes.value)}` : "paint");
        }
        if (scene.overrideMaterial) return void seen.push("shadow");
        const shown = Object.entries({ model: mesh, wall }).filter(([, m]) => (m.material as Material).visible);
        seen.push(shown.map(([name]) => name).join("+"));
      });
      look.render(scene, camera, 100, 100);
      render.mockRestore();
      look.dispose();
      return seen;
    };
    expect(await passes()).toEqual(["shadow", "model+wall", "over: false", "paint"]);
    expect(await passes((m) => void (m.transmission = 1))).toEqual(["shadow", "wall", "model", "over: true", "paint"]);
    expect((await dressed((m) => void (m.transmission = 1))).worn.clear!.value).toBeCloseTo(0.2);
  });
});

describe("ModelViewer movements", () => {
  let gl: FakeGl;
  beforeEach(() => void (gl = installFakeGl()));
  afterEach(() => gl.uninstall());
  const serve = (clips: string[]) =>
    server.use(http.get("/models/a.glb", () => HttpResponse.arrayBuffer(triangleGlb({ clips }))));

  it("lists them in words, opens still, and plays and pauses the one chosen", async () => {
    serve(["Armature|Dino_Walk", "Armature|Dino_Tail_Swish"]);
    const chosen: (string | null)[] = [];
    renderWithStrata(<ModelViewer src="/models/a.glb" label="Dino" onClipChange={(c) => void chosen.push(c)} />);
    const list = await screen.findByRole("combobox", { name: "Movement of Dino" });
    expect([...list.querySelectorAll("option")].map((o) => o.textContent)).toEqual(["Still", "Walk", "Tail swish"]);
    expect(screen.queryByRole("button", { name: "Pause" })).toBeNull();
    await userEvent.selectOptions(list, "Walk");
    const before = gl.draws;
    await waitFor(() => expect(gl.draws).toBeGreaterThan(before + 2)); // it keeps drawing
    await userEvent.click(screen.getByRole("button", { name: "Pause" }));
    expect(screen.getByRole("button", { name: "Pause" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.selectOptions(list, "Still");
    expect(screen.queryByRole("button", { name: "Pause" })).toBeNull();
    expect(chosen).toEqual(["Armature|Dino_Walk", null]);
  });

  it("holds a movement the app chose for someone who asked for less motion", async () => {
    const real = window.matchMedia;
    window.matchMedia = (query: string) =>
      ({
        matches: query.includes("reduced-motion"),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList;
    try {
      serve(["Walk"]);
      renderWithStrata(<ModelViewer src="/models/a.glb" label="Kite" clip="Walk" />);
      expect(await screen.findByRole("button", { name: "Pause" })).toHaveAttribute("aria-pressed", "true");
    } finally {
      window.matchMedia = real;
    }
  });

  it("opens the next model still, though it has a movement of the same name", async () => {
    serve(["Walk"]);
    server.use(http.get("/models/b.glb", () => HttpResponse.arrayBuffer(triangleGlb({ clips: ["Walk"] }))));
    const { rerender } = renderWithStrata(<ModelViewer src="/models/a.glb" label="Kite" />);
    await userEvent.selectOptions(await screen.findByRole("combobox"), "Walk");
    rerender(<ModelViewer src="/models/b.glb" label="Kite" />);
    await waitFor(() => expect(screen.getByRole("combobox")).toHaveValue(""));
    expect(screen.queryByRole("button", { name: "Pause" })).toBeNull();
  });

  it("offers nothing for a model with no movements", async () => {
    serve([]);
    renderWithStrata(<ModelViewer src="/models/a.glb" label="Kite" />);
    await waitFor(() => expect(gl.draws).toBeGreaterThan(0));
    expect(screen.queryByRole("combobox")).toBeNull();
  });
});

describe("due", () => {
  const sounds = [
    { clip: "Walk", src: "a" },
    { clip: "Walk", at: 1, src: "b" },
    { clip: "Run", src: "c" },
  ];
  const srcs = (from: number, to: number) => due(sounds, "Walk", from, to).map((s) => s.src);

  it("gives each moment once as the clip passes it, and again when it goes round", () => {
    expect(srcs(-1, 0)).toEqual(["a"]); // just started
    expect(srcs(0, 0.5)).toEqual([]);
    expect(srcs(0.5, 1)).toEqual(["b"]);
    expect(srcs(1.9, 0.1)).toEqual(["a"]); // round again
  });

  it("picks one take of a moment", () => {
    const takes = ["x", "y"].map((src) => ({ clip: "Walk", src }));
    expect(due(takes, "Walk", -1, 0)).toHaveLength(1);
  });
});

describe("ModelViewer sounds", () => {
  let gl: FakeGl;
  const played: string[] = [];
  beforeEach(() => {
    gl = installFakeGl();
    played.length = 0;
    // jsdom has no audio: the elements are real, and only the noise is stood in for.
    vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(async function (this: HTMLMediaElement) {
      played.push(this.getAttribute("src") ?? "");
    });
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    server.use(http.get("/models/a.glb", () => HttpResponse.arrayBuffer(triangleGlb({ clips: ["Walk", "Sit"] }))));
  });
  afterEach(() => {
    gl.uninstall();
    vi.restoreAllMocks();
  });

  it("plays a movement's sound, offers to silence it, and offers nothing for a silent movement", async () => {
    renderWithStrata(<ModelViewer src="/models/a.glb" label="Cow" sounds={[{ clip: "Walk", src: "/moo.wav" }]} />);
    const list = await screen.findByRole("combobox");
    expect(played).toEqual([]);
    await userEvent.selectOptions(list, "Walk");
    await waitFor(() => expect(played).toContain("/moo.wav"));
    const sound = screen.getByRole("button", { name: "Sound" });
    expect(sound).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(sound);
    expect(sound).toHaveAttribute("aria-pressed", "false");
    await userEvent.selectOptions(list, "Sit");
    expect(screen.queryByRole("button", { name: "Sound" })).toBeNull();
  });
});
