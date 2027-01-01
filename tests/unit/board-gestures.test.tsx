import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import {
  NumberLineMarkingBoard,
  type NumberLineEvent,
  type NumberLineMarkingStimulus,
} from "../../src/components/number-line-marking";
import { MeasureCompareBoard, type MeasureCompareStimulus } from "../../src/components/measure-compare";
import { cmAt, cutAt } from "../../src/components/measure-parts";
import {
  PathCountBoard,
  walkCounts,
  type PathCountEvent,
  type PathCountStimulus,
} from "../../src/components/path-count";
import { ShapeAttributesBoard, type ShapeAttributesStimulus } from "../../src/components/shape-attributes";
import { reflectionMatrix, sideLines } from "../../src/components/shape-motion";
import { insidePolygon, isRing, joinedBoxes, markedBox, strokeCorners, type StrokeXY } from "../../src/lib/gesture";
import type { SceneData } from "../../src/lib/scene";
import { renderWithStrata } from "../../src/testing";

const boxes = [
  { id: "a", left: 0, top: 0, right: 60, bottom: 60 },
  { id: "b", left: 100, top: 0, right: 160, bottom: 60 },
];
/** A shaky hand: points along the line, pushed off it by up to `wobble`. */
const shaky = (from: StrokeXY, to: StrokeXY, wobble: number, n = 12): StrokeXY[] =>
  Array.from({ length: n + 1 }, (_, i) => [
    from[0] + ((to[0] - from[0]) * i) / n + Math.sin(i * 2.1) * wobble,
    from[1] + ((to[1] - from[1]) * i) / n + Math.cos(i * 1.7) * wobble,
  ]);
const loop = (cx: number, cy: number, r: number, gap = 0, wobble = 0): StrokeXY[] =>
  Array.from({ length: 33 }, (_, i) => {
    const a = (i / 32) * (2 * Math.PI - gap);
    const k = r + Math.sin(i * 3) * wobble;
    return [cx + k * Math.cos(a), cy + k * Math.sin(a)];
  });

describe("gesture tolerances", () => {
  it("reads a shaky or unclosed loop as a ring, and a half loop as not", () => {
    expect(isRing(loop(30, 30, 40))).toBe(true);
    expect(isRing(loop(30, 30, 40, 1, 3))).toBe(true);
    expect(isRing(loop(30, 30, 40, Math.PI))).toBe(false);
    expect(isRing(shaky([0, 0], [100, 0], 2))).toBe(false);
  });

  it("selects the one thing ringed, ticked, crossed or underlined", () => {
    expect(markedBox(boxes, loop(30, 30, 40, 0.5, 4))).toBe("a");
    expect(markedBox(boxes, [...shaky([15, 30], [28, 45], 1, 4), ...shaky([28, 45], [50, 15], 1, 6)])).toBe("a");
    expect(markedBox(boxes, shaky([105, 75], [155, 75], 2))).toBe("b");
    expect(markedBox(boxes, loop(80, 30, 100))).toBeNull(); // rings both
    expect(markedBox(boxes, shaky([0, 200], [50, 200], 2))).toBeNull();
    expect(markedBox(boxes, [[30, 30]])).toBeNull();
  });

  it("joins the two things a line's ends touch, with a margin", () => {
    expect(joinedBoxes(boxes, shaky([64, 30], [96, 35], 1))).toEqual(["a", "b"]);
    expect(joinedBoxes(boxes, shaky([30, 30], [50, 30], 1))).toBeNull();
    expect(joinedBoxes(boxes, shaky([30, 30], [300, 300], 1))).toBeNull();
  });

  it("finds the corners of a roughly drawn triangle, wherever it was started", () => {
    const sides: [StrokeXY, StrokeXY][] = [
      [
        [50, 10],
        [90, 80],
      ],
      [
        [90, 80],
        [10, 80],
      ],
      [
        [10, 80],
        [50, 10],
      ],
    ];
    const drawn = sides.flatMap(([a, b]) => shaky(a, b, 1, 10));
    expect(strokeCorners(drawn, 6)).toHaveLength(3);
    expect(strokeCorners([...drawn.slice(5), ...drawn.slice(0, 6)], 6)).toHaveLength(3);
    expect(
      insidePolygon(
        [50, 50],
        sides.map(([a]) => a),
      ),
    ).toBe(true);
  });
});

const rectOf = (el: Element, x: number, y: number, w: number, h: number) =>
  vi.spyOn(el, "getBoundingClientRect").mockReturnValue(new DOMRect(x, y, w, h));
const at = (clientX: number, clientY: number, pointerType = "pen") => ({
  clientX,
  clientY,
  pointerId: 1,
  isPrimary: true,
  pointerType,
});
function draw(el: Element, points: readonly StrokeXY[], pointerType = "pen") {
  fireEvent.pointerDown(el, at(points[0]![0], points[0]![1], pointerType));
  for (const [x, y] of points.slice(1)) fireEvent.pointerMove(el, at(x, y, pointerType));
  const [x, y] = points.at(-1)!;
  fireEvent.pointerUp(el, at(x, y, pointerType));
}

const line = { id: "L1", start: 0, end: 10, step: 1, shape: "straight" as const, labels: [0, 10], dots: [] };
const jumps: NumberLineMarkingStimulus = {
  kind: "number_line_marking",
  task: "jumps",
  instruction: "Jump",
  lines: [line],
  starts: [0],
};
/** Tick `v` of a 0 to 10 straight line drawn 360 wide. */
const tick = (v: number) => 20 + 32 * v;

describe("number line gestures and feedback", () => {
  const surface = () => screen.getByRole("group", { name: /^Line 1, / });

  it("records a drawn arc as a hop between the ticks its ends snap to", () => {
    const change = vi.fn();
    const events: NumberLineEvent[] = [];
    renderWithStrata(<NumberLineMarkingBoard stimulus={jumps} onChange={change} onEvent={(e) => events.push(e)} />);
    rectOf(surface(), 0, 0, 360, 100);
    draw(surface(), [
      [tick(2) + 9, 60],
      [tick(4), 5],
      [tick(7) - 8, 50],
    ]);
    expect(change).toHaveBeenLastCalledWith({ jumps: [[[2, 7]]] });
    expect(events.at(-1)).toMatchObject({ action: "hop", pointer: "pen" });
  });

  it("colours every tick a fast swipe passes", () => {
    const change = vi.fn();
    renderWithStrata(
      <NumberLineMarkingBoard stimulus={{ ...jumps, task: "colour", palette: ["red", "green"] }} onChange={change} />,
    );
    rectOf(surface(), 0, 0, 360, 100);
    draw(surface(), [
      [tick(1), 55],
      [tick(5), 55],
    ]);
    expect(change).toHaveBeenLastCalledWith({
      colours: [{ "1": "red", "2": "red", "3": "red", "4": "red", "5": "red" }],
    });
  });

  it("keeps the right lines and takes the wrong ones off for another go", () => {
    const change = vi.fn();
    const stimulus: NumberLineMarkingStimulus = { ...jumps, task: "mark", lines: [line, { ...line, id: "L2" }] };
    const value = { marks: [[3], [4]] };
    const view = renderWithStrata(<NumberLineMarkingBoard stimulus={stimulus} value={value} onChange={change} />);
    view.rerender(
      <NumberLineMarkingBoard
        stimulus={stimulus}
        value={value}
        onChange={change}
        verdict={{ correct: false, score: 0.5, item_statuses: ["correct", "wrong"] }}
      />,
    );
    expect(change).not.toHaveBeenCalled();
    view.rerender(<NumberLineMarkingBoard stimulus={stimulus} value={value} onChange={change} />);
    expect(change).toHaveBeenLastCalledWith({ marks: [[3], []] });
  });

  it("shows the server's one correct item after a second miss", () => {
    renderWithStrata(
      <NumberLineMarkingBoard
        stimulus={jumps}
        verdict={{ correct: false, score: 0, demo: { line: 0, jumps: [[0, 3]] } }}
      />,
    );
    expect(document.querySelector("[data-demo-arc='0-3']")).not.toBeNull();
  });
});

const map: PathCountStimulus = {
  kind: "path_count",
  task: "sum-route",
  prompt: "Add",
  monotone: false,
  trace: false,
  nodes: [
    { id: "s", x: 0.1, y: 0.5, value: 2 },
    { id: "a", x: 0.5, y: 0.5, value: 5 },
    { id: "g", x: 0.9, y: 0.5, value: 6 },
  ],
  edges: [
    { a: "s", b: "a" },
    { a: "a", b: "g" },
  ],
  starts: ["s"],
  goals: ["g"],
  routes: [],
  target_sum: 13,
};

describe("path map gestures and feedback", () => {
  const board = () => screen.getByRole("group", { name: "Map" });
  const node = (id: string) => document.querySelector(`[data-node="${id}"]`)!;

  it("traces a wobbly finger along the road, starting only at the start, and records the visits", () => {
    const change = vi.fn();
    const events: PathCountEvent[] = [];
    renderWithStrata(<PathCountBoard stimulus={map} onChange={change} onEvent={(e) => events.push(e)} />);
    rectOf(board(), 0, 0, 400, 400);
    draw(
      board(),
      [
        [200, 200],
        [210, 204],
      ],
      "mouse",
    );
    expect(change).not.toHaveBeenCalled();
    draw(
      board(),
      [
        [30, 215],
        [45, 190],
        [185, 215],
        [350, 188],
      ],
      "touch",
    );
    expect(change).toHaveBeenLastCalledWith({ paths: [["s", "a", "g"]] });
    expect(events.map((e) => [e.action, e.target?.node])).toEqual([
      ["visit", "s"],
      ["visit", "a"],
      ["visit", "g"],
    ]);
    expect(events[0]!.pointer).toBe("touch");
  });

  it("shakes a junction that is not next", () => {
    renderWithStrata(<PathCountBoard stimulus={map} />);
    fireEvent.click(node("s"));
    fireEvent.click(node("g"));
    expect(node("g").className).toContain("shake");
    // jsdom has no AnimationEvent, so React listens under the prefixed name.
    fireEvent(node("g"), new Event("webkitAnimationEnd", { bubbles: true }));
    expect(node("g").className).not.toContain("shake");
  });

  it("walks the route after marking, counting the numbers aloud", () => {
    renderWithStrata(
      <PathCountBoard stimulus={map} value={{ paths: [["s", "a", "g"]] }} verdict={{ correct: true, score: 1 }} />,
    );
    expect(screen.getByText("Counting: 2, 7, 13")).toBeTruthy();
    expect(document.querySelectorAll("[data-walk-count]")).toHaveLength(3);
    expect(walkCounts("crossings", [{ id: "a", x: 0, y: 0, crossing: true }], ["s", "a", "g"])).toEqual([
      null,
      1,
      null,
    ]);
  });

  it("pulls the routes straight after marking, and offers blank maps for every way", () => {
    const { rerender } = renderWithStrata(
      <PathCountBoard
        stimulus={{
          ...map,
          task: "extreme",
          routes: [
            { id: "r1", path: ["s", "a"] },
            { id: "r2", path: ["s", "a", "g"] },
          ],
        }}
        verdict={{ correct: false, score: 0 }}
      />,
    );
    expect(screen.getByRole("img", { name: /blue way 50 parts in 100, red way longest/ })).toBeTruthy();
    rerender(<PathCountBoard stimulus={{ ...map, task: "all-routes", grids: 4 }} />);
    expect(document.querySelectorAll("[data-blank-grid]")).toHaveLength(4);
  });
});

const shape = (points: [number, number][], id: string, alt: string) => ({
  id,
  alt,
  scene: {
    viewBox: [200, 200],
    nodes: [{ id: "shape", type: "shape", at: [100, 100], size: 100, props: { form: "polygon", points } }],
  } satisfies SceneData,
});
const triangle: [number, number][] = [
  [0, 0],
  [10, 0],
  [5, 8],
];
const shapes: ShapeAttributesStimulus = {
  kind: "shape_attributes",
  task: "match_name",
  prompt: "Join",
  instruction: "Join",
  shapes: [shape(triangle, "s1", "Picture 1"), shape(triangle, "s2", "Picture 2")],
  ask: [],
  colours: [],
  names: ["triangle"],
  pairs: [],
  constraint: null,
  grid: [4, 4],
  positions: 1,
  copies: {},
  scene: null,
  options: [],
  outlines: {},
};

describe("shape gestures and feedback", () => {
  const tile = (name: RegExp) => screen.getByRole("button", { name });
  const place = () => {
    rectOf(tile(/^Picture 1/), 0, 100, 100, 100);
    rectOf(tile(/^Picture 2/), 200, 100, 100, 100);
  };

  it("joins a name to a shape by drawing a line, keeping the line", () => {
    const change = vi.fn();
    renderWithStrata(<ShapeAttributesBoard stimulus={shapes} onChange={change} />);
    place();
    const name = screen.getByRole("button", { name: "triangle" });
    rectOf(name, 0, 0, 80, 40);
    draw(name, shaky([40, 20], [245, 140], 2));
    expect(change).toHaveBeenLastCalledWith({ joins: [["triangle", "s2"]] });
    expect(document.querySelector("[data-connector]")).not.toBeNull();
  });

  it("chooses figures by ringing them, and colours them by scribbling", () => {
    const change = vi.fn();
    const { rerender } = renderWithStrata(
      <ShapeAttributesBoard stimulus={{ ...shapes, task: "count_sticks", names: [] }} onChange={change} />,
    );
    place();
    draw(tile(/^Picture 2/), loop(250, 150, 70, 0.4, 3));
    expect(change).toHaveBeenLastCalledWith({ selected: ["s2"] });
    rerender(
      <ShapeAttributesBoard
        stimulus={{ ...shapes, task: "colour_by_class", names: [], colours: ["red"] }}
        onChange={change}
      />,
    );
    place();
    draw(tile(/^Picture 1/), shaky([20, 150], [280, 150], 10));
    expect(change).toHaveBeenLastCalledWith({ colours: { s1: "red", s2: "red" } });
  });

  it("drags out a square and draws a fold line", () => {
    const change = vi.fn();
    const { rerender } = renderWithStrata(
      <ShapeAttributesBoard
        stimulus={{ ...shapes, task: "construct", constraint: "squares", shapes: [] }}
        onChange={change}
      />,
    );
    for (let x = 0; x <= 4; x++)
      for (let y = 0; y <= 4; y++)
        rectOf(screen.getByRole("button", { name: `Point ${x}, ${y}` }), x * 48, y * 48, 48, 48);
    draw(screen.getByRole("button", { name: "Point 0, 0" }), shaky([20, 26], [116, 122], 2));
    expect(change).toHaveBeenLastCalledWith({
      squares: [
        [
          [0, 0],
          [2, 0],
          [2, 2],
          [0, 2],
        ],
      ],
      areas: [null],
    });
    rerender(
      <ShapeAttributesBoard
        stimulus={{ ...shapes, task: "symmetry", outlines: { s1: triangle } }}
        value={{ circled: ["s1"], fold: {} }}
        onChange={change}
      />,
    );
    const fold = document.querySelector('[data-fold="s1"]')!;
    rectOf(fold, 0, 0, 130, 130);
    draw(fold, shaky([65, 10], [65, 120], 1));
    const line = change.mock.lastCall![0].fold.s1 as [number, number][];
    expect(Math.abs(line[0]![0] - 5)).toBeLessThan(0.3);
    expect(Math.abs(line[1]![0] - 5)).toBeLessThan(0.3);
  });

  it("traces and numbers the sides after a wrong count, and folds a mirror over", () => {
    const { rerender } = renderWithStrata(
      <ShapeAttributesBoard
        stimulus={{ ...shapes, task: "count_sides", ask: ["sides"] }}
        verdict={{ correct: false, score: 0 }}
      />,
    );
    expect(document.querySelectorAll("[data-trace]")).toHaveLength(2);
    expect(document.querySelector("[data-start]")).not.toBeNull();
    expect(sideLines(shapes.shapes[0]!.scene)).toHaveLength(3);
    rerender(
      <ShapeAttributesBoard
        stimulus={{ ...shapes, task: "mirror", options: [shape(triangle, "o1", "Option")] }}
        value={{ choice: "o1" }}
        verdict={{ correct: false, score: 0 }}
      />,
    );
    expect(document.querySelector("[data-fold-over]")).not.toBeNull();
    expect(reflectionMatrix([10, 0], [10, 1])).toBe("matrix(-1, 0, 0, 1, 20, 0)");
  });
});

const measureBase: MeasureCompareStimulus = {
  kind: "measure_compare",
  task: "order",
  prompt: "Order",
  instruction: "Order",
  attribute: "length",
  direction: "shorter_to_longer",
  items: [
    { id: "i1", magnitude: 30, kind: null },
    { id: "i2", magnitude: 60, kind: null },
  ],
  pick: true,
  scene: null,
  segments: [],
  ask_total: false,
  total_only: false,
  paths: {},
  ruler_cm: 16,
  divisions: 20,
  cells: 3,
  colours: ["red"],
  equations: ["1 + 2 = 3"],
  tools: [
    { id: "a", label: "room" },
    { id: "b", label: "tape" },
  ],
};

describe("measuring gestures and feedback", () => {
  const picture = (n: number) => document.querySelector(`[data-gesture="i${n}"]`)!;
  const place = () => {
    rectOf(picture(1), 0, 0, 100, 60);
    rectOf(picture(2), 0, 100, 100, 60);
  };

  it("draws an arrow between pictures and ticks one to pick it", () => {
    const change = vi.fn();
    renderWithStrata(<MeasureCompareBoard stimulus={measureBase} onChange={change} />);
    place();
    draw(picture(1), shaky([50, 40], [60, 130], 3));
    expect(change).toHaveBeenLastCalledWith({ pairs: [["i1", "i2"]] });
    draw(picture(2), [...shaky([30, 120], [45, 140], 1, 4), ...shaky([45, 140], [70, 115], 1, 6)]);
    expect(change).toHaveBeenLastCalledWith({ pairs: [["i1", "i2"]], picked: "i2" });
  });

  it("joins a thing to its tool with a drawn line", () => {
    const change = vi.fn();
    renderWithStrata(<MeasureCompareBoard stimulus={{ ...measureBase, task: "match_tool" }} onChange={change} />);
    const chip = (id: string) => document.querySelector(`[data-gesture="${id}"]`)!;
    rectOf(chip("a"), 0, 0, 80, 48);
    rectOf(chip("b"), 200, 0, 80, 48);
    draw(chip("a"), shaky([40, 24], [240, 24], 2));
    expect(change).toHaveBeenLastCalledWith({ joins: [["a", "b"]] });
  });

  it("cuts where the pen crosses the strip, and takes a cut off when drawn over again", () => {
    const change = vi.fn();
    renderWithStrata(<MeasureCompareBoard stimulus={{ ...measureBase, task: "cuts" }} onChange={change} />);
    const strip = document.querySelector("[data-cut-strip]")!;
    rectOf(strip, 0, 0, 360, 80);
    const x = 16 + (2.2 / 16) * 328;
    draw(strip, [
      [x - 2, 5],
      [x + 2, 75],
    ]);
    expect(change).toHaveBeenLastCalledWith({ at_cm: [2.2] });
    draw(strip, [
      [x + 6, 5],
      [x + 4, 75],
    ]);
    expect(change).toHaveBeenLastCalledWith({ at_cm: [] });
    draw(strip, shaky([20, 10], [300, 10], 1)); // along the top: cuts nothing
    expect(change).toHaveBeenCalledTimes(2);
    expect(cutAt([4], 4.4)).toEqual([]);
    expect(cutAt([4], 4.6)).toEqual([4, 4.6]);
    expect(cmAt(16, 360, 16)).toBe(0);
  });

  it("marks the ruler and drags the water level", () => {
    const change = vi.fn();
    const { rerender } = renderWithStrata(
      <MeasureCompareBoard stimulus={{ ...measureBase, task: "locate" }} onChange={change} />,
    );
    const ruler = document.querySelector("[data-mark-ruler]")!;
    rectOf(ruler, 0, 0, 360, 70);
    fireEvent.pointerDown(ruler, at(16 + (7.1 / 16) * 328, 40));
    expect(change).toHaveBeenLastCalledWith({ cm: 7 });
    rerender(
      <MeasureCompareBoard stimulus={{ ...measureBase, task: "level", scene: { nodes: [] } }} onChange={change} />,
    );
    const bottle = document.querySelector("[data-level-drag]")!;
    rectOf(bottle, 0, 0, 100, 200);
    fireEvent.pointerDown(bottle, at(50, 100));
    fireEvent.pointerMove(bottle, at(50, 70));
    expect(change).toHaveBeenLastCalledWith({ level: 14 });
  });

  it("takes a drawing for the item to finish", () => {
    const change = vi.fn();
    renderWithStrata(
      <MeasureCompareBoard
        stimulus={{
          ...measureBase,
          attribute: "height",
          items: [measureBase.items[0]!, { id: "i2", magnitude: null, kind: null }],
          draw: { id: "i2", taller_than: "i1" },
          pick: false,
        }}
        onChange={change}
      />,
    );
    const box = document.querySelector("[data-draw-box]")!;
    rectOf(box, 0, 0, 200, 200);
    draw(box, shaky([100, 190], [100, 40], 1, 3));
    const sent = change.mock.lastCall![0].drawing as [number, number][][];
    expect(sent).toHaveLength(1);
    expect(sent[0]![0]![1]).toBeGreaterThan(sent[0]!.at(-1)![1] + 60);
  });

  it("lines the pictures up and marks the wrong arrow after a wrong answer", () => {
    renderWithStrata(
      <MeasureCompareBoard
        stimulus={measureBase}
        value={{ pairs: [["i2", "i1"]], picked: "i1" }}
        verdict={{ correct: false, score: 0, item_statuses: ["wrong"] }}
      />,
    );
    expect(document.querySelector("[data-lined-up]")).not.toBeNull();
  });
});
