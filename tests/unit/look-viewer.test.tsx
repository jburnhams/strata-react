import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { LookViewer, type LookFile, type LookViewerProps } from "../../src/looks";
import { bonesAt, channels, movesOf, wgsl, type SceneFacts } from "../../src/looks/program";
import { renderWithStrata } from "../../src/testing";
import { server } from "../utils/server";
import { installFakeGpu, type FakeGpu } from "../utils/gpu";

// strata-python's real look files and one real scene, over a GPU that is stood in for (tests/utils/gpu.ts): what is
// asked of it, in what order. The pictures themselves are the visual suite's.

const fixture = (file: string) => readFileSync(`stories/fixtures/looks/${file}`);
let gpu: FakeGpu;
beforeEach(() => {
  gpu = installFakeGpu();
  server.use(
    http.get("/looks/:file", ({ params }) => {
      try {
        return HttpResponse.text(fixture(String(params.file)).toString());
      } catch {
        return new HttpResponse(null, { status: 404 });
      }
    }),
    http.get("/scene.json", () => HttpResponse.text(fixture("burger.json").toString())),
    http.get("/box.json", () => HttpResponse.text(fixture("bending-box.json").toString())),
    http.get("/box.bin", () => HttpResponse.arrayBuffer(new Uint8Array(fixture("bending-box.bin")).buffer)),
    http.get("/scene.bin", () => HttpResponse.arrayBuffer(new Uint8Array(fixture("burger.bin")).buffer)),
  );
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 200, 200));
});
afterEach(() => {
  gpu.uninstall();
  vi.restoreAllMocks();
});

const viewer = (more: Partial<LookViewerProps> = {}) => (
  <LookViewer
    label="Burger"
    look="lamplit"
    looks="/looks/"
    scene="/scene.json"
    data="/scene.bin"
    still="/s.png"
    {...more}
  />
);
const picture = () => document.querySelector("img[src='/s.png']");
const drawn = () => waitFor(() => expect(picture()).toBeNull());

describe("LookViewer", () => {
  it("shows the still until the look is drawn, its passes in order, from where the scene is seen", async () => {
    const onLook = vi.fn<(look: LookFile) => void>();
    renderWithStrata(viewer({ onLook }));
    expect(picture()).not.toBeNull();
    expect(screen.getByText("Loading Burger…")).toBeInTheDocument();
    await drawn();
    expect([...new Set(gpu.drew)]).toEqual(["shadow_fs", "lit_fs", "shade_fs", "paint_fs", "show"]);
    expect(onLook.mock.calls[0]![0]).toMatchObject({ title: "Lamplit", collection: "Ours" });
    expect(screen.getByRole("img", { name: /^Burger\. .*4.2 away/ })).toBeInTheDocument();
    const { low, high } = JSON.parse(fixture("burger.json").toString()) as { low: number[]; high: number[] };
    const told = [...gpu.frame()];
    expect(told.slice(32, 35)).toEqual(low.map((n) => expect.closeTo(n, 5) as number));
    expect(told.slice(36, 39)).toEqual(high.map((n) => expect.closeTo(n, 5) as number));
    expect(told.slice(40, 42)).toEqual([200, 200]);
    expect(told.slice(44)).toEqual([...channels("#4a321e"), 1].map((n) => expect.closeTo(n, 5) as number));
  });

  describe("with a lighter copy to show first", () => {
    const quick = { scene: "/box.json", data: "/box.bin" }; // another model, so the two can be told apart
    const low = (file: string) => (JSON.parse(fixture(file).toString()) as SceneFacts).low[1]!;
    const shown = () => gpu.frame()[33];

    it("shows it until the whole scene is here, and keeps the way it was turned", async () => {
      let go = () => {};
      const held = new Promise<void>((resolve) => (go = resolve));
      server.use(
        http.get("/scene.bin", async () => {
          await held;
          return HttpResponse.arrayBuffer(new Uint8Array(fixture("burger.bin")).buffer);
        }),
      );
      renderWithStrata(viewer({ quick }));
      await drawn();
      expect(shown()).toBeCloseTo(low("bending-box.json"), 5);
      expect(screen.queryByRole("combobox", { name: "Movement of Burger" })).toBeNull(); // it was made with moves; the whole one has none
      const before = gpu.alive();
      const turned = () => screen.getByRole("img", { name: /^Burger\./ }).getAttribute("aria-label");
      const opened = turned();
      fireEvent.keyDown(screen.getByRole("group", { name: "Burger" }), { key: "ArrowRight" });
      await waitFor(() => expect(turned()).not.toBe(opened));
      const where = turned();
      go();
      await waitFor(() => expect(shown()).toBeCloseTo(low("burger.json"), 5));
      expect(turned()).toBe(where);
      expect(gpu.alive()).toBeLessThan(before * 2); // the lighter one was let go
    });

    it("does without it when it cannot be had, or comes second", async () => {
      renderWithStrata(viewer({ quick: { scene: "/none.json", data: "/box.bin" } }));
      await drawn();
      expect(shown()).toBeCloseTo(low("burger.json"), 5);
      expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    });
  });

  it("draws the look underneath first, for one laid over another", async () => {
    renderWithStrata(viewer({ look: "colour-halftone" }));
    await drawn();
    const order = [...new Set(gpu.drew)];
    expect(order.indexOf("lit_fs")).toBeLessThan(order.indexOf("step0_fs"));
  });

  it("puts an app's numbers over the look's own, and never lets a name it does not know into the shader", async () => {
    renderWithStrata(viewer({ numbers: { brush: 7, "x = 1; const y": 2 } }));
    await drawn();
    const shader = gpu.code.at(-1)!;
    expect(shader).toContain("const brush = 7.0;");
    expect(shader).toContain("const moon_way = vec3f(0.95, 0.25, -0.75);");
    expect(shader).not.toContain("const y");
  });

  it("leaves it cut out when asked, and turns with the arrows", async () => {
    renderWithStrata(viewer({ ground: "none" }));
    await drawn();
    expect([...gpu.frame().slice(44)]).toEqual([0, 0, 0, 0]);
    const before = [...gpu.frame().slice(0, 16)];
    fireEvent.keyDown(screen.getByRole("group", { name: "Burger" }), { key: "ArrowRight" });
    await waitFor(() => expect([...gpu.frame().slice(0, 16)]).not.toEqual(before));
  });

  it("keeps the still where there is no WebGPU, and says so", async () => {
    gpu.uninstall();
    gpu = installFakeGpu({ adapter: false });
    renderWithStrata(viewer());
    expect(await screen.findByText("This browser cannot draw Burger live.")).toBeInTheDocument();
    expect(picture()).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("says when a look or a scene cannot be had, and tries again", async () => {
    server.use(http.get("/scene.bin", () => new HttpResponse(null, { status: 500 }), { once: true }));
    renderWithStrata(viewer());
    expect(await screen.findByText("Burger could not be loaded.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await drawn();
    expect(screen.queryByText("Burger could not be loaded.")).toBeNull();
  });

  it("goes back to a look that works after one that does not", async () => {
    const { rerender } = renderWithStrata(viewer({ look: "sparkles" }));
    expect(await screen.findByText("Burger could not be drawn in this look.")).toBeInTheDocument();
    rerender(viewer({ look: "woodcut" }));
    await drawn();
    expect(screen.queryByText("Burger could not be drawn in this look.")).toBeNull();
  });

  it("keeps the still and says so when the GPU could not draw what it was sent, and tries again", async () => {
    gpu.widest = 100;
    renderWithStrata(viewer());
    expect(await screen.findByText("Burger could not be drawn in this look.")).toBeInTheDocument();
    expect(picture()).not.toBeNull();
    gpu.widest = 8192;
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await drawn();
    expect(screen.queryByText("Burger could not be drawn in this look.")).toBeNull();
  });

  it("keeps the scene and the way it was turned when only its name changes", async () => {
    const { rerender } = renderWithStrata(viewer());
    await drawn();
    fireEvent.keyDown(screen.getByRole("group", { name: "Burger" }), { key: "ArrowRight" });
    const turned = screen.getByRole("img", { name: /^Burger\./ }).getAttribute("aria-label")!;
    const held = gpu.alive();
    rerender(viewer({ label: "Hamburger" }));
    expect(gpu.alive()).toBe(held); // nothing was let go to be fetched again
    expect(screen.getByRole("img", { name: turned.replace("Burger", "Hamburger") })).toBeInTheDocument();
  });

  it("frees what it had made of a scene whose file is cut short", async () => {
    server.use(http.get("/scene.bin", () => HttpResponse.arrayBuffer(new ArrayBuffer(4096)), { once: true }));
    renderWithStrata(viewer());
    await screen.findByText("Burger could not be loaded.");
    expect(gpu.alive()).toBe(1); // the frame's numbers, which are the program's own
  });

  it("makes new pictures for another folder's look of the same name that draws into others", async () => {
    server.use(
      http.get("/finer/:file", ({ params }) => {
        const text = fixture(String(params.file)).toString();
        return HttpResponse.text(text.replaceAll("rgba8unorm", "rgba16float"));
      }),
    );
    const { rerender } = renderWithStrata(viewer());
    await drawn();
    const before = gpu.formats.length;
    rerender(viewer({ looks: "/finer/" }));
    await waitFor(() => expect(gpu.formats.slice(before)).toContain("rgba16float"));
    expect(gpu.formats.slice(before)).not.toContain("rgba8unorm");
  });

  it("starts again when the GPU is taken away, and frees everything when it goes", async () => {
    const { unmount } = renderWithStrata(viewer());
    await drawn();
    const before = gpu.code.length;
    gpu.lose();
    await waitFor(() => expect(gpu.code.length).toBeGreaterThan(before));
    await drawn();
    unmount();
    expect(gpu.alive()).toBe(0);
  });
});

describe("LookViewer movements", () => {
  const facts = JSON.parse(fixture("bending-box.json").toString()) as SceneFacts;
  const boxMoves = () => [facts.moves!, new Uint8Array(fixture("bending-box.bin")).buffer] as const;
  const box = { label: "Box", scene: "/box.json", data: "/box.bin" };

  it("opens still, and plays the movement a person picks until they pause it", async () => {
    const onClipChange = vi.fn<(clip: string | null) => void>();
    renderWithStrata(viewer({ ...box, onClipChange }));
    await drawn();
    const list = await screen.findByRole("combobox", { name: "Movement of Box" });
    expect([...list.querySelectorAll("option")].map((o) => o.textContent)).toEqual(["Still", "Tip over", "Stretch"]);
    expect(gpu.moved).toEqual([]);
    await userEvent.selectOptions(list, "Tip over");
    expect(onClipChange).toHaveBeenCalledWith("Tip over");
    await waitFor(() => expect(gpu.moved.length).toBeGreaterThan(3)); // it runs on by itself
    expect(gpu.drew.lastIndexOf("move")).toBeLessThan(gpu.drew.lastIndexOf("shadow_fs")); // before the look draws
    await userEvent.click(screen.getByRole("button", { name: "Pause" }));
    const then = gpu.moved.length;
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(gpu.moved.length - then).toBeLessThan(2);
  });

  it("offers none for a scene that has none", async () => {
    renderWithStrata(viewer());
    await drawn();
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(gpu.code.some((c) => c.includes("move_points"))).toBe(false);
  });

  it("keeps where a movement had got to when the look changes, and frees what moved it", async () => {
    const { rerender, unmount } = renderWithStrata(viewer({ ...box, clip: "Stretch" }));
    await drawn();
    await waitFor(() => expect(gpu.moved.length).toBeGreaterThan(2));
    await userEvent.click(screen.getByRole("button", { name: "Pause" }));
    const at = [...gpu.bones()!];
    expect(at).not.toEqual([...bonesAt(...boxMoves(), { name: "Stretch", time: 0 })]);
    const [before, drew] = [gpu.code.length, gpu.moved.length];
    rerender(viewer({ ...box, clip: "Stretch", look: "woodcut" }));
    await waitFor(() => expect(gpu.code.length).toBeGreaterThan(before));
    await waitFor(() => expect(gpu.moved.length).toBeGreaterThan(drew));
    expect([...gpu.bones()!]).toEqual(at);
    unmount();
    expect(gpu.alive()).toBe(0);
  });

  it("puts the bones where strata-python does: mixed between two moments, going round, the rest as they stand", () => {
    const at = (time: number) => bonesAt(...boxMoves(), { name: "Stretch", time });
    // The file has the top bone 1 up at the start and 0 at the end, before the scene is made to fit the ball.
    const up = (time: number) => at(time)[2 * 12 + 7]!;
    expect((up(0) - up(0.255)) / (up(0) - up(0.999))).toBeCloseTo(0.255 / 0.999, 3);
    expect(movesOf(facts)).toEqual(["Tip over", "Stretch"]);
    expect(up(3.4)).toBeCloseTo(up(0.4), 5);
    expect([...at(0.5).slice(0, 12)]).toEqual([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]);
  });
});

it("writes numbers as WGSL has them", () => {
  expect([wgsl(3), wgsl(0.014), wgsl([1, -0.5])]).toEqual(["3.0", "0.014", "vec2f(1.0, -0.5)"]);
});
