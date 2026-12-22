import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { PictureScene, PictureSceneBoard, sceneNodeName } from "../../src/components/picture-scene";
import {
  replaySceneEvents,
  sceneBBox,
  sceneFromGroups,
  sceneHit,
  sceneHitSize,
  snapRuler,
  type SceneData,
  type SceneEvent,
  type SceneNode,
} from "../../src/lib/scene";
import { renderWithStrata } from "../../src/testing";

const node = (id: string, type: SceneNode["type"], x: number, y: number, rest: Partial<SceneNode> = {}): SceneNode => ({
  id,
  type,
  at: [x, y],
  ...rest,
});

const sharing: SceneData = {
  nodes: [
    node("box", "container", 700, 500, { size: 400, interactive: "drop", props: { shape: "box" } }),
    node("c1", "coin", 100, 100, { size: 70, interactive: "drag", props: { pence: 1 } }),
    node("c2", "coin", 250, 100, { size: 70, interactive: "drag", props: { pence: 1 } }),
    node("apple", "object", 900, 100, { interactive: "tap", props: { kind: "apple" } }),
  ],
};

/** jsdom has no layout: draw the scene 1000px wide, so a client pixel is a scene unit. */
function show(props: Partial<React.ComponentProps<typeof PictureScene>> = {}) {
  let t = 0;
  const onEvent = vi.fn<(e: SceneEvent) => void>();
  const onChange = vi.fn();
  const utils = renderWithStrata(
    <PictureScene scene={sharing} alt="Coins" onEvent={onEvent} onChange={onChange} now={() => t} {...props} />,
  );
  const root = utils.container.querySelector<HTMLElement>('[aria-label="Coins"]')!;
  root.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 700 }) as DOMRect;
  const pointer = (
    name: "pointerDown" | "pointerMove" | "pointerUp" | "pointerCancel",
    x: number,
    y: number,
    extra = {},
  ) => fireEvent[name](root, { clientX: x, clientY: y, pointerId: 1, pointerType: "touch", button: 0, ...extra });
  return { ...utils, onEvent, onChange, root, pointer, tick: (ms: number) => (t += ms) };
}

describe("PictureScene drawing", () => {
  it("is an image named by its alt when nothing can be done", () => {
    renderWithStrata(<PictureScene scene={[{ kind: "boat", items: 3 }]} alt="Boats" />);
    expect(screen.getByRole("img", { name: "Boats" })).toBeInTheDocument();
  });

  it("draws a scene-count stimulus with exactly its group counts", () => {
    const { container } = renderWithStrata(
      <PictureScene
        scene={[
          { kind: "boat", items: 12 },
          { kind: "car", items: 0 },
          { kind: "ball", items: 3 },
        ]}
        alt="Things"
      />,
    );
    expect(container.querySelectorAll('[data-kind="boat"]')).toHaveLength(12);
    expect(container.querySelectorAll('[data-kind="car"]')).toHaveLength(0);
    expect(container.querySelectorAll('[data-kind="ball"]')).toHaveLength(3);
  });

  it("renders every node type", () => {
    const types: [SceneNode["type"], SceneNode["props"]][] = [
      ["object", { kind: "nothing-known", state: "broken", colour: "red" }],
      [
        "shape",
        {
          form: "polygon",
          points: [
            [0, 0],
            [4, 0],
            [0, 3],
          ],
          colour: "blue",
        },
      ],
      ["shape", { form: "semicircle", fill: false, colour: "green" }],
      ["coin", { pence: 200 }],
      ["die", { value: 5 }],
      ["domino", { left: 0, right: 6 }],
      ...["oval", "box", "plate", "pot", "purse", "tray", "shelf", "jar"].map(
        (shape) => ["container", { shape, label: "Name" }] as [SceneNode["type"], SceneNode["props"]],
      ),
      ["label", { text: "Hello" }],
      ["line", { from: [0, 0], to: [50, 50], arrow: true, dashed: true }],
      ["point", {}],
      ["grid", { cols: 2, rows: 1, cells: [["#", "7"]] }],
      ["strip", { cells: 4, fills: ["red", null] }],
      ["ruler", { length_cm: 20 }],
      ["bottle", { divisions: 5, level: 2 }],
      ["balance", { tilt: "right" }],
      ["clock", { hour: 9, minute: 30 }],
      ["numberline", { min: 0, max: 10, step: 2, labelled: [0, 10] }],
      ["calendar", { year: 2024 }],
      ["cubes", { heights: [[2, 1]] }],
    ];
    const { container } = renderWithStrata(
      <PictureScene
        alt="All"
        scene={{ unit_cm: 10, nodes: types.map(([type, props], i) => node(`n${i}`, type, 500, 350, { props })) }}
      />,
    );
    expect(container.querySelectorAll("[data-node]")).toHaveLength(types.length);
    expect(container.querySelectorAll('[data-month="2"] text')).not.toHaveLength(0);
    // Leap February: day 29 is drawn in 2024.
    expect([...container.querySelectorAll('[data-month="2"] text')].map((t) => t.textContent)).toContain("29");
    expect(container.querySelectorAll("[data-cube]")).toHaveLength(3);
    expect(container.querySelector('[data-colour="red"]')).toBeInTheDocument();
    expect(container.querySelector('[data-colour-pattern="red"]')).toBeInTheDocument();
    // The clock's name does not say the time.
    expect(screen.queryByRole("img", { name: /half past/i, hidden: true })).not.toBeInTheDocument();
  });

  it("marks, numbers and highlights", async () => {
    const { container } = renderWithStrata(
      <PictureScene
        scene={sharing}
        alt="Coins"
        highlight={["c1"]}
        numbered={["c2", "c1"]}
        statuses={{ apple: "wrong" }}
      />,
    );
    expect(container.querySelector('[data-mark="c1"] [data-highlight]')).toBeInTheDocument();
    await vi.waitFor(() => expect(container.querySelector('[data-mark="c1"] [data-number="2"]')).toBeInTheDocument(), {
      timeout: 3000,
    });
    // A drawn cross, not a font glyph.
    expect(container.querySelector('[data-mark="apple"] [data-status="wrong"] path')).toBeInTheDocument();
  });
});

describe("PictureScene pointer", () => {
  it("reports a tap within 12px and 600ms, not a slow or wandering one", () => {
    const { pointer, onEvent, tick } = show();
    pointer("pointerDown", 900, 100);
    tick(500);
    pointer("pointerUp", 905, 100);
    expect(onEvent).toHaveBeenLastCalledWith({ t: 500, type: "tap", node: "apple", pointer: "touch" });
    pointer("pointerDown", 900, 100);
    tick(601);
    pointer("pointerUp", 900, 100);
    pointer("pointerDown", 900, 100);
    pointer("pointerUp", 940, 100);
    pointer("pointerDown", 500, 50);
    pointer("pointerUp", 500, 50);
    expect(onEvent).toHaveBeenCalledTimes(1);
  });

  it("drags into a box, and between boxes is in neither", () => {
    const { pointer, onEvent, onChange } = show();
    pointer("pointerDown", 100, 100);
    pointer("pointerMove", 108, 100);
    pointer("pointerMove", 700, 500);
    pointer("pointerUp", 700, 500);
    expect(onEvent).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: "drag", node: "c1", from: [100, 100], to: [700, 500], drop: "box" }),
    );
    expect(onChange.mock.lastCall![0].state).toEqual({ c1: { at: [700, 500], in: "box" } });
    pointer("pointerDown", 250, 100);
    pointer("pointerMove", -500, 900);
    pointer("pointerUp", -500, 900);
    const { events, state } = onChange.mock.lastCall![0];
    expect(state.c2).toEqual({ at: [35, 665], in: null });
    expect(replaySceneEvents(sharing, events)).toEqual(state);
  });

  it("does not drag a tap node, and a cancelled drag moves nothing", () => {
    const { pointer, onEvent } = show();
    pointer("pointerDown", 900, 100);
    pointer("pointerMove", 500, 300);
    pointer("pointerUp", 500, 300);
    pointer("pointerDown", 100, 100);
    pointer("pointerMove", 500, 300);
    pointer("pointerCancel", 500, 300);
    pointer("pointerUp", 500, 300);
    expect(onEvent).not.toHaveBeenCalled();
  });

  it("follows one pointer, and ignores touches while a pen is down", () => {
    const { pointer, onEvent } = show();
    pointer("pointerDown", 900, 100, { pointerType: "pen", pointerId: 2 });
    pointer("pointerDown", 100, 100, { pointerType: "touch", pointerId: 3 });
    pointer("pointerUp", 100, 100, { pointerType: "touch", pointerId: 3 });
    expect(onEvent).not.toHaveBeenCalled();
    pointer("pointerUp", 900, 100, { pointerType: "pen", pointerId: 2 });
    expect(onEvent).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ node: "apple", pointer: "pen" }));
    pointer("pointerDown", 100, 100, { pointerType: "touch", pointerId: 4 });
    pointer("pointerDown", 900, 100, { pointerType: "mouse", pointerId: 5 });
    pointer("pointerUp", 100, 100, { pointerType: "touch", pointerId: 4 });
    expect(onEvent).toHaveBeenLastCalledWith(expect.objectContaining({ node: "c1", pointer: "touch" }));
  });

  it("does nothing when disabled or under a drawing layer", () => {
    for (const props of [{ disabled: true }, { drawingMode: true }]) {
      const { pointer, onEvent, unmount } = show(props);
      pointer("pointerDown", 900, 100);
      pointer("pointerUp", 900, 100);
      expect(onEvent).not.toHaveBeenCalled();
      expect(screen.queryByRole("button")).not.toBeInTheDocument();
      unmount();
    }
  });
});

describe("PictureScene keyboard", () => {
  it("names nodes, taps, picks up and drops without piling up", () => {
    const { onEvent, onChange } = show();
    fireEvent.click(screen.getByRole("button", { name: "apple" }));
    expect(onEvent).toHaveBeenLastCalledWith(expect.objectContaining({ type: "tap", node: "apple" }));
    fireEvent.click(screen.getByRole("button", { name: "1p coin 1" }));
    expect(screen.getByRole("button", { name: "1p coin 1, picked up" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "box" }));
    fireEvent.click(screen.getByRole("button", { name: "1p coin 2" }));
    fireEvent.click(screen.getByRole("button", { name: "box" }));
    const state = onChange.mock.lastCall![0].state;
    expect(state.c1.in).toBe("box");
    expect(state.c2.in).toBe("box");
    expect(state.c1.at).not.toEqual(state.c2.at);
  });

  it("moves a drag node with the arrows and puts it down with Escape", () => {
    const { onEvent } = show();
    const coin = screen.getByRole("button", { name: "1p coin 1" });
    fireEvent.keyDown(coin, { key: "ArrowRight" });
    expect(onEvent).toHaveBeenLastCalledWith(expect.objectContaining({ to: [120, 100] }));
    fireEvent.click(coin);
    fireEvent.keyDown(screen.getByRole("button", { name: /picked up/ }), { key: "Escape" });
    expect(screen.queryByRole("button", { name: /picked up/ })).not.toBeInTheDocument();
  });

  it("starts again for a new scene", () => {
    const onChange = vi.fn();
    const { rerender, container } = renderWithStrata(<PictureScene scene={sharing} alt="Coins" onChange={onChange} />);
    fireEvent.keyDown(screen.getByRole("button", { name: "1p coin 1" }), { key: "ArrowDown" });
    rerender(<PictureScene scene={{ nodes: sharing.nodes.slice(0, 2) }} alt="Coins" onChange={onChange} />);
    fireEvent.keyDown(screen.getByRole("button", { name: "1p coin" }), { key: "ArrowDown" });
    expect(onChange.mock.lastCall![0].events).toHaveLength(1);
    expect(container.querySelector('[data-node="c1"] g')).toHaveAttribute("transform", "translate(100 120) rotate(0)");
  });
});

describe("PictureScene ruler", () => {
  const scene: SceneData = {
    unit_cm: 40,
    nodes: [node("r", "ruler", 300, 300, { interactive: "drag", props: { length_cm: 10 } })],
  };

  it("turns about its 0 by the end handle, and by the keyboard", () => {
    const { pointer, onChange, container } = show({ scene });
    expect(container.querySelector('[data-turn-handle="r"]')).toHaveAttribute("cx", "500");
    pointer("pointerDown", 500, 300);
    pointer("pointerMove", 100, 700);
    pointer("pointerUp", 100, 700);
    const { events, state } = onChange.mock.lastCall![0];
    expect(state.r).toEqual({ at: [100, 500], in: null, rotate: 90 });
    expect(replaySceneEvents(scene, events)).toEqual(state);
    fireEvent.keyDown(screen.getByRole("button", { name: "ruler" }), { key: "[" });
    expect(onChange.mock.lastCall![0].state.r.rotate).toBe(85);
  });
});

describe("scene geometry", () => {
  it("finds every centre, rotated shapes included, and matches Python's order of preference", () => {
    const forms = ["circle", "ellipse", "semicircle", "polygon"];
    const scene: SceneData = {
      nodes: forms.map((form, i) =>
        node(`s${i}`, "shape", 150 + i * 200, 200, {
          size: 100,
          rotate: 45 * i,
          flip: i % 2 === 0,
          props: {
            form,
            ...(form === "polygon"
              ? {
                  points: [
                    [0, 0],
                    [1, 0],
                    [1, 1],
                    [0, 1],
                  ],
                }
              : {}),
          },
        }),
      ),
    };
    for (const n of scene.nodes) expect(sceneHit(scene, n.at)).toBe(n.id);
    expect(sceneHit(scene, [1, 1])).toBeNull();
    expect(sceneHit(scene, [Number.NaN, 1])).toBeNull();
    const two: SceneData = {
      nodes: [node("a", "object", 100, 100, { size: 20 }), node("b", "object", 140, 100, { size: 20 })],
    };
    expect(sceneHit(two, [118, 100])).toBe("a");
    expect(sceneHit(two, [122, 100])).toBe("b");
    expect(sceneHitSize(1000)).toBeCloseTo(57.29, 2);
    expect(sceneBBox(two, "missing")).toBeNull();
    expect(sceneBBox({ nodes: [node("d", "domino", 100, 100, { rotate: 90 })] }, "d")).toEqual([
      expect.closeTo(80),
      expect.closeTo(60),
      expect.closeTo(120),
      expect.closeTo(140),
    ]);
  });

  it("lays groups out as the server does", () => {
    const scene = sceneFromGroups([
      { kind: "Toy Boat", items: 12 },
      { kind: "car", items: 1 },
    ]);
    expect(scene.nodes[0]).toMatchObject({ id: "g1-toy-boat-1", at: [68, 68] });
    expect(scene.nodes[10]!.at).toEqual([68, 164]);
    expect(scene.nodes[12]).toMatchObject({ id: "g2-car-1", at: [68, 284] });
  });

  it("snaps a ruler onto a segment only when near and nearly aligned", () => {
    const ruler = node("r", "ruler", 0, 0, { props: { length_cm: 10 } });
    const scene: SceneData = {
      unit_cm: 40,
      nodes: [node("s", "line", 0, 0, { props: { from: [100, 300], to: [500, 300] } }), ruler],
    };
    expect(snapRuler(scene, ruler, [305, 310], 0)).toEqual({ at: [300, 300], rotate: 0 });
    expect(snapRuler(scene, ruler, [297, 334], 10)).toEqual({ at: [300, 300], rotate: 0 });
    expect(snapRuler(scene, ruler, [305, 310], 30)).toBeNull();
    expect(snapRuler(scene, ruler, [340, 300], 0)).toBeNull();
  });

  it("replays ignoring unknown, fixed and broken events", () => {
    const events = [
      { t: 1, type: "drag", node: "apple", from: [0, 0], to: [1, 1], drop: null, pointer: "touch" },
      { t: 2, type: "drag", node: "zz", from: [0, 0], to: [1, 1], drop: null, pointer: "touch" },
      { t: 3, type: "drag", node: "c1", from: [0, 0], to: [Number.NaN, 1], drop: null, pointer: "touch" },
      { t: 4, type: "drag", node: "c1", from: [0, 0], to: [500, 100], drop: "box", pointer: "touch" },
    ] as SceneEvent[];
    expect(replaySceneEvents(sharing, events)).toEqual({ c1: { at: [500, 100], in: null } });
  });

  it("names nodes without their scored values", () => {
    expect(sceneNodeName(node("c", "clock", 0, 0, { props: { hour: 3, minute: 0 } }))).toBe("clock");
    expect(sceneNodeName(node("s", "shape", 0, 0, { props: { form: "circle", colour: "red" } }))).toBe("red circle");
    expect(sceneNodeName(node("m", "coin", 0, 0, { props: { pence: 100 } }))).toBe("£1 coin");
  });
});

describe("PictureSceneBoard", () => {
  it("shows the instruction and locks once judged", () => {
    const stimulus = { instruction: "Share the coins.", scene: sharing, alt: "Coins" };
    const { rerender } = renderWithStrata(<PictureSceneBoard stimulus={stimulus} />);
    expect(screen.getByText("Share the coins.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "1p coin 1" })).toBeInTheDocument();
    rerender(<PictureSceneBoard stimulus={stimulus} verdict={{ statuses: { c1: "correct" } }} />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByRole("img", { name: "Coins" })).toBeInTheDocument();
  });
});
