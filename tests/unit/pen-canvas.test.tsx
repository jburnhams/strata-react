import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  PenCanvas,
  PenCanvasBoard,
  type PenCanvasProps,
  type PenCanvasStimulus,
} from "../../src/components/pen-canvas";
import { ExerciseBoard } from "../../src/components/exercise-board";
import { createInkRecorder } from "../../src/lib/ink-recording";
import { canvasFull, recordPoints, replayCanvas, undoable, type CanvasEvent } from "../../src/lib/canvas-events";

const square = (cx: number, cy: number, r = 60) =>
  [
    [cx - r, cy - r],
    [cx + r, cy - r],
    [cx + r, cy + r],
    [cx - r, cy + r],
  ] as [number, number][];

const stimulus: PenCanvasStimulus = {
  kind: "pen_canvas",
  scene: {
    size: [1000, 700],
    objects: [
      { id: "a", kind: "star", shape: square(200, 200) },
      { id: "b", kind: "star", shape: square(500, 200) },
      {
        id: "g",
        kind: "guide",
        shape: [
          [100, 500],
          [900, 500],
        ],
        line: true,
      },
    ],
    regions: [{ id: "box", polygon: square(500, 450, 150) }],
  },
  tools: ["pen", "fill", "stamp", "eraser"],
  inks: ["red", "blue"],
  instruction: "Colour one star red.",
  tasks: [{ id: "t1", type: "colour" }],
  stamp: { kind: "dot" },
};

const changed = vi.fn();
const done = vi.fn();
const last = () => changed.mock.lastCall![0];
const types = () => last().events.map((e: CanvasEvent) => e.type);

function show(props: Partial<PenCanvasProps> = {}) {
  return render(<PenCanvas stimulus={stimulus} onChange={changed} onSubmit={done} {...props} />);
}

const sheet = () => screen.getByRole("img", { name: /^Worksheet/ });
const overlay = () => screen.getByTestId("pen-canvas-overlay");

function pointer(target: Element, type: string, x: number, y: number, init: PointerEventInit = {}) {
  act(() => {
    target.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        pointerId: 1,
        pointerType: "mouse",
        button: type === "pointermove" ? -1 : 0,
        buttons: type === "pointerup" ? 0 : 1,
        clientX: x,
        clientY: y,
        ...init,
      }),
    );
  });
}
const draw = (from: [number, number], to: [number, number], init: PointerEventInit = {}) => {
  pointer(sheet(), "pointerdown", ...from, init);
  pointer(sheet(), "pointermove", ...to, init);
  pointer(sheet(), "pointerup", ...to, init);
};
const tapAt = (x: number, y: number, init: PointerEventInit = {}) => {
  pointer(overlay(), "pointerdown", x, y, init);
  pointer(overlay(), "pointerup", x, y, init);
};
const choose = async (name: string) => userEvent.click(screen.getByRole("radio", { name }));

beforeEach(() => {
  changed.mockClear();
  done.mockClear();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  // The sheet on screen at scene size, so a pointer's place is the scene's.
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(DOMRect.fromRect({ width: 1000, height: 700 }));
});
afterEach(() => vi.restoreAllMocks());

describe("canvas events", () => {
  const fill = (seq: number, ink = "red"): CanvasEvent => ({ seq, t: 0, type: "fill", object: "a", ink });

  it("replays undo, erase, clear and a second fill as the server does", () => {
    expect([...replayCanvas([fill(1), fill(2)]).fills]).toEqual([]);
    expect(replayCanvas([fill(1), fill(2, "blue")]).fills.get("a")?.ink).toBe("blue");
    expect(replayCanvas([fill(1), { seq: 2, t: 0, type: "clear" }]).fills.size).toBe(0);
    expect(
      replayCanvas([fill(1), { seq: 2, t: 0, type: "clear" }, { seq: 3, t: 0, type: "undo", target: 2 }]).fills.size,
    ).toBe(1);
    expect(replayCanvas([fill(1), { seq: 2, t: 0, type: "erase", targets: [1] }]).fills.size).toBe(0);
    const stamp: CanvasEvent = { seq: 1, t: 0, type: "stamp", id: "s1", kind: "dot", at: [1, 1] };
    expect(replayCanvas([stamp, { seq: 2, t: 0, type: "unstamp", id: "s1" }]).stamps).toEqual([]);
  });

  it("undoes the latest event not yet undone", () => {
    expect(undoable([])).toBeUndefined();
    expect(undoable([fill(1), fill(2), { seq: 3, t: 0, type: "undo", target: 2 }])).toBe(1);
  });

  it("records at most one point every 8 ms, keeps the ends, and stays on the sheet", () => {
    const points = recordPoints([
      [-5, 10.04, 0.5, 0],
      [1, 1, 0.5, 4],
      [2, 2, 0.5, 9],
      [2000, 900, 0.5, 10],
    ]);
    expect(points).toEqual([
      [0, 10, 0, 0.5],
      [2, 2, 9, 0.5],
      [1000, 700, 10, 0.5],
    ]);
  });

  it("is full at the event and point limits", () => {
    const events = Array.from({ length: 2000 }, (_, i) => fill(i + 1));
    expect(canvasFull(events, { type: "clear" })).toBe(true);
    const long = { type: "stroke", pointer: "pen", ink: "red", points: Array(40_001).fill([0, 0, 0, 0]) } as const;
    expect(canvasFull([], { ...long, points: [...long.points] })).toBe(true);
  });
});

describe("PenCanvas", () => {
  it("draws a line as one stroke event with its pointer, ink and points", () => {
    show();
    draw([100, 100], [300, 120], { pointerType: "pen", pressure: 0.7 });
    const [event] = last().events;
    expect(event).toMatchObject({ seq: 1, type: "stroke", pointer: "pen", ink: "red" });
    expect(event.points[0].slice(0, 2)).toEqual([100, 100]);
    expect(event.points.at(-1).slice(0, 2)).toEqual([300, 120]);
    expect(last()).toMatchObject({ kind: "canvas", version: 1 });
    expect(sheet()).toHaveAccessibleName("Worksheet, 1 mark");
  });

  it("leaves no mark for a palm while the pen writes, and keeps the line the pen's", () => {
    show();
    pointer(sheet(), "pointerdown", 100, 100, { pointerType: "pen", pressure: 0.5 });
    draw([400, 400], [500, 500], { pointerType: "touch", pointerId: 2 });
    pointer(sheet(), "pointerup", 200, 100, { pointerType: "pen" });
    expect(types()).toEqual(["stroke"]);
    expect(last().events[0].pointer).toBe("pen");
  });

  it("draws with one pointer at a time, and ignores a finger for 2 s after the pen", () => {
    show();
    pointer(sheet(), "pointerdown", 100, 100, { pointerType: "touch", pointerId: 2 });
    draw([400, 400], [500, 500], { pointerType: "touch", pointerId: 3 });
    pointer(sheet(), "pointerup", 200, 100, { pointerType: "touch", pointerId: 2 });
    expect(types()).toEqual(["stroke"]);
    draw([100, 300], [200, 300], { pointerType: "pen", pressure: 0.5 });
    draw([100, 400], [200, 400], { pointerType: "touch", pointerId: 4 });
    expect(types()).toEqual(["stroke", "stroke"]);
  });

  it("colours by tap, names what it colours, and takes it back", async () => {
    show();
    await choose("Colour in");
    tapAt(200, 200);
    expect(last().events[0]).toMatchObject({ type: "fill", object: "a", ink: "red" });
    expect(document.querySelector('[data-object="a"]')).toHaveAttribute("data-ink", "red");
    tapAt(200, 200);
    expect(document.querySelector('[data-object="a"]')).not.toHaveAttribute("data-ink");
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(types()).toEqual(["fill", "fill", "undo"]);
    expect(document.querySelector('[data-object="a"]')).toHaveAttribute("data-ink", "red");
  });

  it("colours from the keyboard, with the chosen ink, and not guides", async () => {
    show();
    await choose("Colour in");
    await choose("blue");
    const star = screen.getByRole("button", { name: "Colour star 2 blue" });
    fireEvent.keyDown(star, { key: "Enter" });
    expect(last().events[0]).toMatchObject({ object: "b", ink: "blue" });
    expect(within(overlay()).getAllByRole("button")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Colour star 2 blue, now blue" })).toBeInTheDocument();
  });

  it("ignores taps that travel, miss, or come from a palm", async () => {
    show();
    await choose("Colour in");
    pointer(overlay(), "pointerdown", 200, 200);
    pointer(overlay(), "pointermove", 240, 200);
    pointer(overlay(), "pointerup", 200, 200);
    tapAt(900, 650);
    tapAt(200, 200, { pointerType: "pen" });
    changed.mockClear();
    tapAt(500, 200, { pointerType: "touch", pointerId: 3 });
    expect(changed).not.toHaveBeenCalled();
  });

  it("stamps and unstamps by tap and keyboard", async () => {
    show();
    await choose("Stamp");
    tapAt(500, 450);
    expect(last().events[0]).toMatchObject({ type: "stamp", id: "s1", kind: "dot", at: [500, 450] });
    tapAt(505, 452);
    expect(last().events[1]).toMatchObject({ type: "unstamp", id: "s1" });
    fireEvent.keyDown(screen.getByRole("button", { name: "Stamp a dot in box 1" }), { key: " " });
    fireEvent.click(screen.getByRole("button", { name: "Stamp a dot in box 1" }), { detail: 0 });
    const ids = last()
      .events.filter((e: CanvasEvent) => e.type === "stamp")
      .map((e: { id: string }) => e.id);
    expect(new Set(ids).size).toBe(3);
    fireEvent.keyDown(screen.getByRole("button", { name: "Remove dot 1" }), { key: "Enter" });
    expect(types().at(-1)).toBe("unstamp");
  });

  it("rubs out lines, stamps and colours", async () => {
    show();
    draw([100, 600], [300, 600]);
    await choose("Colour in");
    tapAt(200, 200);
    await choose("blue");
    tapAt(200, 200);
    await choose("Rubber");
    tapAt(200, 600);
    expect(last().events.at(-1)).toMatchObject({ type: "erase", targets: [1] });
    tapAt(200, 200);
    expect(last().events.at(-1)).toMatchObject({ type: "erase", targets: [2, 3] });
    expect(replayCanvas(last().events)).toMatchObject({ strokes: [], stamps: [] });
    expect(replayCanvas(last().events).fills.size).toBe(0);
  });

  it("asks before clearing, and undo brings the sheet back", async () => {
    show();
    expect(screen.getByRole("button", { name: "Clear" })).toBeDisabled();
    draw([100, 100], [300, 100]);
    await userEvent.click(screen.getByRole("button", { name: "Clear" }));
    await userEvent.click(screen.getByRole("button", { name: "Keep it" }));
    expect(types()).toEqual(["stroke"]);
    await userEvent.click(screen.getByRole("button", { name: "Clear" }));
    await userEvent.click(screen.getByRole("button", { name: "Clear the sheet" }));
    expect(sheet()).toHaveAccessibleName("Worksheet, 0 marks");
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(sheet()).toHaveAccessibleName("Worksheet, 1 mark");
  });

  it("submits the response, carries on from a saved one, and says what the server said", async () => {
    const saved = {
      kind: "canvas",
      version: 1,
      submittedAt: 1,
      events: [{ seq: 7, t: 0, type: "fill", object: "a", ink: "red" }],
    } as const;
    show({
      defaultValue: { ...saved, events: [...saved.events] },
      verdict: { correct: false, score: 0, reason: "wrong_count" },
      feedback: { message: "Count the red ones again.", highlight: ["a"] },
    });
    expect(screen.getByRole("alert")).toHaveTextContent("Count the red ones again.");
    expect(document.querySelector('[data-object="a"]')).toHaveAttribute("data-marked");
    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(done.mock.lastCall![0].events).toHaveLength(1);
    draw([100, 100], [200, 100]);
    expect(last().events[1].seq).toBe(8);
  });

  it("has a plain sentence for a verdict with none", () => {
    show({ verdict: { correct: true, score: 1 } });
    expect(screen.getByRole("alert")).toHaveTextContent("Well done.");
  });

  it("locks when disabled, draws a background under the scene, and shows only what it offers", () => {
    show({
      disabled: true,
      background: <rect data-testid="picture" width={10} height={10} />,
    });
    expect(screen.queryByRole("button", { name: "Done" })).not.toBeInTheDocument();
    expect(screen.getByTestId("pen-canvas-locked")).toBeInTheDocument();
    expect(screen.getByTestId("pen-canvas-scene").firstChild).toBe(screen.getByTestId("picture"));
  });

  it("starts afresh for a new stimulus through the board wrapper", () => {
    const view = render(<PenCanvasBoard stimulus={stimulus} />);
    draw([100, 100], [200, 100]);
    view.rerender(<PenCanvasBoard stimulus={{ ...stimulus, instruction: "Next." }} />);
    expect(sheet()).toHaveAccessibleName("Worksheet, 0 marks");
  });

  it("offers no tool or colour choice where there is only one", () => {
    show({ stimulus: { ...stimulus, tools: ["pen"], inks: ["black"], stamp: undefined } });
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
  });
});

describe("PenCanvas keyboard pencil and feedback", () => {
  it("draws a line from the keyboard and records it as a stroke", () => {
    changed.mockClear();
    show();
    const pencil = screen.getByRole("application", { name: /pencil/i });
    act(() => pencil.focus());
    const key = (k: string, init: KeyboardEventInit = {}) => fireEvent.keyDown(pencil, { key: k, ...init });
    key("ArrowRight"); // moving with the pencil up draws nothing
    key(" ");
    key("ArrowRight");
    key("ArrowDown", { shiftKey: true });
    key("Enter");
    expect(changed).toHaveBeenCalledTimes(1);
    const [stroke] = last().events;
    expect(stroke).toMatchObject({ type: "stroke", pointer: "mouse", ink: "red" });
    expect(stroke.points.map((p: number[]) => [p[0], p[1]])).toEqual([
      [520, 350],
      [540, 350],
      [540, 355],
    ]);
    key(" ");
    key("ArrowUp");
    key("Escape");
    key(" ");
    key(" "); // down and up in one place
    expect(changed).toHaveBeenCalledTimes(1);
    key(" ");
    key("ArrowLeft");
    act(() => pencil.blur()); // leaving lifts it
    expect(changed).toHaveBeenCalledTimes(2);
  });

  it("marks what the server's verdict points at and says its sentence", () => {
    const { container } = show({
      verdict: { correct: false, score: 0, feedback: "Count the red ones again.", highlight: ["a", "box"] },
    });
    expect(screen.getByText("Count the red ones again.")).toBeInTheDocument();
    expect(container.querySelector('[data-object="a"]')).toHaveAttribute("data-marked");
    expect(container.querySelector('[data-object="a"]')!.getAttribute("class")).toContain("beckon");
    expect(container.querySelector('[data-region="box"]')!.getAttribute("class")).toContain("stroke-danger");
  });

  it("does not call a blank sheet wrong", () => {
    show({ verdict: { correct: false, score: 0, reason: "empty" } });
    expect(screen.getByText("There is nothing on the sheet yet.")).toBeInTheDocument();
  });
});

describe("a sheet on the exercise board", () => {
  it("hands its pen recording to the app", async () => {
    const recorder = createInkRecorder();
    render(<ExerciseBoard stimulus={stimulus} recorder={recorder} />);
    await choose("Colour in");
    tapAt(200, 200);
    expect(recorder.take().events.map((e) => e.type)).toContain("fill");
  });

  it("records a line drawn with the keyboard", async () => {
    const recorder = createInkRecorder();
    render(<ExerciseBoard stimulus={stimulus} recorder={recorder} />);
    screen.getByRole("application", { name: /pencil/ }).focus();
    await userEvent.keyboard(" {ArrowRight}{ArrowRight} ");
    const events = recorder.take().events;
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: "stroke", pointer: "mouse", tool: "draw", end: "up" });
    expect((events[0] as unknown as { samples: unknown[] }).samples.length).toBeGreaterThan(1);
  });
});
