import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { act, fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CombinationsBoard, type CombinationsStimulus } from "../../src/components/combinations";
import { GridWorkBoard, type GridWorkStimulus } from "../../src/components/grid-work";
import { GrowingPatternBoard, type GrowingPatternStimulus } from "../../src/components/growing-pattern";
import { GrowingPieceArt } from "../../src/components/growing-pieces";
import { HandwritingBox } from "../../src/components/handwriting-box";
import { PenCanvas, type PenCanvasStimulus } from "../../src/components/pen-canvas";
import { RuleRewriteBoard, type RuleRewriteStimulus } from "../../src/components/rule-rewrite";
import { ShapeAttributesBoard, type ShapeAttributesStimulus } from "../../src/components/shape-attributes";
import { canvasFull, undoable, type CanvasEvent } from "../../src/lib/canvas-events";
import { renderWithStrata } from "../../src/testing";

// What a review of the grid, mirror and table boards found.

const press = (name: string | RegExp) => screen.getByRole("button", { name });

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// First in the file: the reader's chunk must not have arrived yet.
describe("the handwriting reader", () => {
  it("is not waited for without end", () => {
    vi.useFakeTimers();
    renderWithStrata(<HandwritingBox kind="numbers" label="Write" onUse={() => {}} />);
    act(() => void vi.advanceTimersByTime(15_000));
    expect(screen.getByRole("status")).toHaveTextContent("Writing cannot be read here.");
  });
});

const find: GridWorkStimulus = {
  kind: "grid_work",
  task: "find",
  prompt: "Find.",
  instruction: "Find.",
  grid: ["111", "111"],
  templates: [
    { id: "a", cells: [[0, 0]] },
    {
      id: "b",
      cells: [
        [0, 0],
        [1, 0],
      ],
    },
  ],
};

describe("GridWorkBoard", () => {
  it("drops what was held when a shape is removed", async () => {
    const user = userEvent.setup();
    renderWithStrata(
      <GridWorkBoard
        stimulus={find}
        value={{
          placements: [
            { template: "a", at: [0, 0] },
            { template: "b", at: [0, 1] },
          ],
        }}
      />,
    );
    // A covered square picks its shape up.
    await user.click(press("Square 1, 1, 1, covered"));
    await user.click(press("Remove shape at column 1, row 1"));
    expect(press("Square 3, 1, 1")).not.toHaveAttribute("data-open");
  });

  it("keeps focus on a piece put down from the keyboard", async () => {
    const user = userEvent.setup();
    renderWithStrata(
      <GridWorkBoard
        stimulus={{
          kind: "grid_work",
          task: "pieces",
          prompt: "Place.",
          instruction: "Place.",
          cols: 2,
          rows: 1,
          pieces: [{ id: "p", art: "x" }],
        }}
      />,
    );
    press("Piece 1").focus();
    await user.keyboard("{Enter}");
    press("Square B1").focus();
    await user.keyboard("{Enter}");
    expect(press("Piece 1")).toHaveFocus();
  });

  it("starts a path with no start at the corner", () => {
    renderWithStrata(
      <GridWorkBoard
        stimulus={{
          kind: "grid_work",
          task: "path",
          prompt: "Go.",
          instruction: "Go.",
          cols: 2,
          rows: 2,
          steps: ["E"],
        }}
      />,
    );
    expect(press(/Dot 1, 1, start/)).toBeInTheDocument();
  });
});

describe("growing patterns", () => {
  it("draws a named shape that gives no number of sides", () => {
    const { container, rerender } = renderWithStrata(<GrowingPieceArt piece={{ id: "s", shape: "square" }} />);
    expect(container.querySelector("polygon")).not.toBeNull();
    rerender(<GrowingPieceArt piece={{ id: "r", shape: "rectangle" }} />);
    expect(container.querySelector("rect")).not.toBeNull();
  });

  it("tells shapes apart by their sides", () => {
    const stimulus: GrowingPatternStimulus = {
      kind: "growing_pattern",
      mode: "one_change",
      prompt: "Change one thing.",
      bank: [
        { id: "t", sides: 3, colour: "red", size: "big" },
        { id: "s", sides: 4, colour: "red", size: "big" },
      ],
      rows: [{ shown: ["t"], ask: 2 }],
      length: 3,
    };
    const { container } = renderWithStrata(
      <GrowingPatternBoard
        stimulus={stimulus}
        value={{ rows: [["t", "s", "s"]] }}
        verdict={{ correct: false, score: 0 }}
      />,
    );
    // Triangle to square changes one thing; square to square changes none, and is the pair pointed at.
    expect(screen.getByRole("status")).toHaveTextContent("These two are the same.");
    expect(container.querySelectorAll("[data-failing]")).toHaveLength(2);
  });

  it("keeps a stick drawn as a drawing when the bank calls it |", () => {
    const stimulus: GrowingPatternStimulus = {
      kind: "growing_pattern",
      mode: "runs",
      prompt: "Carry on.",
      bank: ["0", "|"],
      rows: [{ shown: ["|"], ask: 1 }],
    } as GrowingPatternStimulus;
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      () => ({ left: 0, top: 0, width: 56, height: 56 }) as DOMRect,
    );
    renderWithStrata(<GrowingPatternBoard stimulus={stimulus} />);
    const slot = press("Row 1, space 1, empty");
    const at = (y: number) => ({ pointerId: 1, pointerType: "pen", button: 0, clientX: 28, clientY: y });
    fireEvent.pointerDown(slot, at(4));
    for (const y of [20, 35, 50]) fireEvent.pointerMove(slot, at(y));
    fireEvent.pointerUp(slot, at(50));
    expect(press("Row 1, space 1, |").querySelector("polyline")).not.toBeNull();
  });
});

describe("RuleRewriteBoard", () => {
  it("marks the rule's number", () => {
    const stimulus: RuleRewriteStimulus = {
      kind: "rule_rewrite",
      vars: ["a", "b"],
      table: [
        [1, 4],
        [2, 5],
      ],
      ask_k: true,
      forms: 1,
      given: null,
      own_column: null,
      tiles: { variables: ["a", "b"], numbers: ["3"], operators: ["+", "="] },
    } as unknown as RuleRewriteStimulus;
    renderWithStrata(
      <RuleRewriteBoard
        stimulus={stimulus}
        value={{ values: [], k: 2, forms: [[]] }}
        verdict={{ correct: false, score: 0, item_statuses: ["wrong", "correct"] }}
      />,
    );
    expect(screen.getByRole("textbox", { name: "The number in the rule, wrong" })).toBeInTheDocument();
  });
});

describe("CombinationsBoard", () => {
  it("takes a group whose id is tray", () => {
    const onChange = vi.fn();
    const stimulus: CombinationsStimulus = {
      kind: "combinations",
      way: "share",
      prompt: "Share.",
      items: [{ id: "r", colour: "red", art: "ball" }],
      groups: [{ id: "tray", label: "Tray" }],
    };
    renderWithStrata(<CombinationsBoard stimulus={stimulus} onChange={onChange} />);
    fireEvent.click(press("red ball"));
    fireEvent.click(press("Put it in Tray"));
    fireEvent.click(press("Keep this way"));
    expect(onChange.mock.lastCall![0]).toEqual({ ways: [{ tray: ["r"] }], impossible: false });
  });

  it("puts a held tile into a box with Enter", async () => {
    const user = userEvent.setup();
    renderWithStrata(
      <CombinationsBoard
        stimulus={{
          kind: "combinations",
          way: "chain",
          prompt: "Take away 2.",
          direction: "down",
          rows: [{ start: 5, sign: "\u2212" }],
        }}
      />,
    );
    await user.click(press("Tile 2"));
    screen.getByRole("textbox", { name: "Step 1 from 5" }).focus();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("textbox", { name: "Step 1 from 5" })).toHaveValue("2");
  });
});

const writing: PenCanvasStimulus = {
  kind: "pen_canvas",
  scene: {
    size: [1000, 700],
    objects: [],
    regions: [
      {
        id: "w",
        polygon: [
          [300, 200],
          [700, 200],
          [700, 600],
          [300, 600],
        ],
      },
    ],
  },
  tools: ["pen"],
  inks: ["black"],
  instruction: "Write one.",
  tasks: [{ id: "w1", type: "write", region: "w", reads: "numbers" }],
};
const one: CanvasEvent = {
  seq: 1,
  t: 0,
  type: "stroke",
  pointer: "pen",
  ink: "black",
  points: Array.from({ length: 30 }, (_, i) => [500, 300 + i * (160 / 29), i * 10, 0.5] as const),
};

describe("PenCanvas", () => {
  it("leaves a reading out rather than pass the byte limit", async () => {
    const reading = { type: "read" as const, task: "w1", text: "1", strokes: [1] };
    const padded = (n: number): CanvasEvent[] => [one, { seq: 2, t: 0, type: "value", node: "n".repeat(n), value: 1 }];
    let n = 998_000;
    while (!canvasFull(padded(n), reading)) n++;
    const done = vi.fn();
    renderWithStrata(
      <PenCanvas
        stimulus={writing}
        defaultValue={{ kind: "canvas", version: 1, events: padded(n), submittedAt: 1 }}
        onSubmit={done}
      />,
    );
    await screen.findByText("I read 1.", {}, { timeout: 10_000 });
    fireEvent.click(press("Done"));
    expect((done.mock.lastCall![0].events as CanvasEvent[]).map((e) => e.type)).toEqual(["stroke", "value"]);
  });

  it("does not offer a reading to Undo", () => {
    expect(undoable([one, { seq: 2, t: 0, type: "read", task: "w1", text: "1", strokes: [1] }])).toBe(1);
  });

  it("scrolls the sheet after the keyboard's pencil", () => {
    const scrolled = vi.fn();
    Object.assign(SVGElement.prototype, { scrollIntoView: scrolled });
    renderWithStrata(<PenCanvas stimulus={writing} />);
    const pencil = screen.getByRole("application", { name: /pencil/ });
    act(() => pencil.focus());
    scrolled.mockClear();
    fireEvent.keyDown(pencil, { key: "ArrowRight" });
    expect(scrolled).toHaveBeenCalled();
    delete (SVGElement.prototype as { scrollIntoView?: unknown }).scrollIntoView;
  });
});

describe("ShapeAttributesBoard figures", () => {
  const stimulus = {
    kind: "shape_attributes",
    task: "construct",
    constraint: "triangle",
    figure: "triangle",
    side: 3,
    positions: 2,
    prompt: "Shade.",
    instruction: "Shade.",
    shapes: [],
    ask: [],
    colours: [],
    names: [],
    pairs: [],
    grid: [6, 6],
    copies: {},
    scene: null,
    options: [],
    outlines: {},
  } as ShapeAttributesStimulus;
  const first = () => press("Picture 1, row 1, triangle 1");
  const second = () => press("Picture 2, row 1, triangle 1");

  it("keeps each picture's place in a draft, and follows a value replaced from outside", async () => {
    const user = userEvent.setup();
    const changed = vi.fn();
    const done = vi.fn();
    const { rerender } = renderWithStrata(
      <ShapeAttributesBoard stimulus={stimulus} onChange={changed} onSubmit={done} />,
    );
    await user.click(second());
    expect(changed.mock.lastCall![0]).toEqual({ triangles: [[], [[0, 0]]] });
    rerender(<ShapeAttributesBoard stimulus={stimulus} value={{ triangles: [[[0, 0]], [[0, 0]]] }} onSubmit={done} />);
    expect(first()).toHaveAttribute("aria-pressed", "true");
    rerender(<ShapeAttributesBoard stimulus={stimulus} value={{ triangles: [[], [[0, 0]]] }} onSubmit={done} />);
    expect(first()).toHaveAttribute("aria-pressed", "false");
    expect(second()).toHaveAttribute("aria-pressed", "true");
  });
});
