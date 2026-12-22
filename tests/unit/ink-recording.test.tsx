import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  BRUSHES,
  PenCanvas,
  SketchPad,
  createInkRecorder,
  emptyDrawing,
  inkDrawing,
  inkDuration,
  inkStrokes,
  paceInk,
  replayInk,
  useDrawing,
  type InkRecorder,
  type InkSample,
  type PenCanvasStimulus,
} from "../../src";

const samples = (x: number): InkSample[] => [
  [x, 10, 0, 0.5, 1, 2],
  [x + 50, 10, 100, 0.7, 1, 2],
];
const stroke = (recorder: InkRecorder, x: number, at: number, end: "up" | "cancel" = "up") =>
  recorder.add({
    type: "stroke",
    pointer: "pen",
    tool: "draw",
    ink: "#000000",
    width: 8,
    end,
    samples: samples(x),
    at,
  });

describe("an ink recording", () => {
  it("replays undo, redo, rubbing out and clearing, and leaves out cancelled contacts", () => {
    const recorder = createInkRecorder();
    const start = recorder.take().startedAt;
    const a = stroke(recorder, 0, start + 100);
    const b = stroke(recorder, 100, start + 1100);
    stroke(recorder, 200, start + 1200, "cancel");
    const live = () => replayInk(recorder.take()).map((e) => e.seq);
    expect(live()).toEqual([a, b]);
    recorder.add({ type: "erase", targets: [a], at: start + 1300 });
    expect(live()).toEqual([b]);
    recorder.add({ type: "undo", at: start + 1400 });
    expect(live()).toEqual([a, b]);
    recorder.add({ type: "redo", at: start + 1500 });
    expect(live()).toEqual([b]);
    recorder.add({ type: "clear", at: start + 1600 });
    expect(live()).toEqual([]);
    recorder.add({ type: "undo", at: start + 1700 });
    expect(live()).toEqual([b]);
  });

  it("shows the sheet part way through, and can cut the waits short", () => {
    const recorder = createInkRecorder({ width: 600, height: 400 });
    const start = recorder.take().startedAt;
    stroke(recorder, 0, start + 100);
    stroke(recorder, 100, start + 9100);
    const all = recorder.take();
    expect(inkStrokes(all, 50)[0].points).toHaveLength(1);
    expect(inkStrokes(all, 5000)).toHaveLength(1);
    expect(inkDrawing(all)).toMatchObject({ width: 600, height: 400 });
    expect(inkStrokes(all)[1].points[1]).toEqual([150, 10, 0.7, 100]);
    expect(inkStrokes(all)[1].at).toBe(start + 9000);
    expect(inkDuration(all)).toBe(9100);
    expect(inkDuration(paceInk(all, 300))).toBe(500);
    recorder.reset();
    expect(recorder.take().events).toEqual([]);
  });
});

const surface = () => screen.getByRole("img", { name: /^(My picture|Worksheet)/ });
function pointer(type: string, x: number, y: number, init: PointerEventInit = {}) {
  act(() => {
    surface().dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        pointerId: 1,
        pointerType: "pen",
        button: type === "pointermove" ? -1 : 0,
        buttons: type === "pointerup" ? 0 : 1,
        clientX: x,
        clientY: y,
        pressure: 0.25,
        tiltX: 10,
        tiltY: -5,
        ...init,
      }),
    );
  });
}

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(DOMRect.fromRect({ width: 1000, height: 700 }));
});
afterEach(() => vi.restoreAllMocks());

function Pad({ recorder }: { recorder: InkRecorder }) {
  const state = useDrawing({ initial: emptyDrawing(1000, 700) });
  return <SketchPad brush={BRUSHES.marker} label="My picture" fixedSize recorder={recorder} state={state} />;
}

describe("recording a surface", () => {
  it("keeps every sample with its pressure and tilt, and marks a cancelled contact", () => {
    const recorder = createInkRecorder();
    render(<Pad recorder={recorder} />);
    pointer("pointerdown", 10, 10);
    pointer("pointermove", 10, 10);
    pointer("pointermove", 40, 10);
    pointer("pointerup", 40, 10, { pressure: 0 });
    pointer("pointerdown", 100, 100, { pointerType: "mouse" });
    pointer("pointercancel", 100, 100, { pointerType: "mouse" });
    const [first, second] = recorder.take().events;
    expect(first).toMatchObject({ type: "stroke", pointer: "pen", end: "up" });
    expect(first.type === "stroke" && first.samples.map((s) => [s[0], s[3], s[4], s[5]])).toEqual([
      [10, 0.25, 10, -5],
      [10, 0.25, 10, -5],
      [40, 0.25, 10, -5],
      [40, 0, 10, -5],
    ]);
    expect(second).toMatchObject({ pointer: "mouse", end: "cancel" });
    expect(second.type === "stroke" && second.samples[0].slice(3)).toEqual([null, null, null]);
  });

  it("keeps a painting rubber's line, and leaves out one the sheet would not take", () => {
    const recorder = createInkRecorder();
    const state = { drawing: emptyDrawing(1000, 700), history: { canUndo: false }, fit: () => {}, remove: () => {} };
    let full = false;
    render(
      <SketchPad
        brush={BRUSHES.marker}
        label="My picture"
        fixedSize
        recorder={recorder}
        state={{ ...state, add: () => !full }}
      />,
    );
    // A pen's eraser end.
    pointer("pointerdown", 10, 10, { button: 5, buttons: 32 });
    pointer("pointerup", 40, 10);
    full = true;
    pointer("pointerdown", 10, 50);
    pointer("pointerup", 40, 50);
    expect(inkStrokes(recorder.take()).map((s) => s.brush.colour)).toEqual(["#ffffff"]);
  });

  it("follows a worksheet's undo, so replaying it gives what is on the sheet", async () => {
    const recorder = createInkRecorder();
    const stimulus: PenCanvasStimulus = {
      kind: "pen_canvas",
      scene: { size: [1000, 700], objects: [], regions: [] },
      tools: ["pen"],
      inks: ["black"],
      instruction: "",
      tasks: [],
      line_width: 36,
    };
    render(<PenCanvas stimulus={stimulus} recorder={recorder} />);
    for (const x of [100, 300]) {
      pointer("pointerdown", x, 100);
      pointer("pointermove", x + 100, 100);
      pointer("pointerup", x + 100, 100);
    }
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    const recording = recorder.take();
    expect(recording.events.map((e) => e.type)).toEqual(["stroke", "stroke", "undo"]);
    expect(inkStrokes(recording).map((s) => [s.points[0][0], s.brush.width])).toEqual([[100, 36]]);
  });
});
