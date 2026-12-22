import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  BRUSHES,
  SketchPad,
  SizePicker,
  SwatchPicker,
  TilePicker,
  drawingToSvg,
  emptyDrawing,
  eraserBrush,
  movePoints,
  paintStroke,
  strokeShape,
  useDrawing,
  type DrawingState,
  type SketchPadProps,
  type Stroke,
} from "../../src";

let current: DrawingState;

function Pad(props: Partial<SketchPadProps> & { initial?: Stroke[] }) {
  const state = useDrawing({ initial: { ...emptyDrawing(600, 400), strokes: props.initial ?? [] } });
  current = state;
  return <SketchPad brush={BRUSHES.marker} label="My picture" fixedSize {...props} state={state} />;
}

const surface = () => screen.getByRole("img", { name: /^My picture/ });

function pointer(type: string, x: number, y: number, init: PointerEventInit = {}) {
  act(() => {
    surface().dispatchEvent(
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
const drag = (from: [number, number], to: [number, number], init: PointerEventInit = {}) => {
  pointer("pointerdown", ...from, init);
  pointer("pointermove", (from[0] + to[0]) / 2, (from[1] + to[1]) / 2 + 20, init);
  pointer("pointermove", ...to, init);
  pointer("pointerup", ...to, init);
};

// jsdom has no canvas: the pad must keep the drawing right when there is nothing to paint on.
beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  // The sheet on screen at its own size, so a pointer's place is the drawing's.
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(DOMRect.fromRect({ width: 600, height: 400 }));
});
afterEach(() => vi.restoreAllMocks());

describe("SketchPad", () => {
  it("adds one stroke per drag, timed, as one undo step", () => {
    render(<Pad />);
    drag([10, 10], [100, 10]);
    const [stroke] = current.drawing.strokes;
    expect(stroke.points[0].slice(0, 2)).toEqual([10, 10]);
    expect(stroke.points.at(-1)!.slice(0, 2)).toEqual([100, 10]);
    expect(stroke.points.every((p) => typeof p[3] === "number")).toBe(true);
    expect(stroke.at).toBeGreaterThan(0);
    expect(surface()).toHaveAccessibleName("My picture, 1 mark");
    act(() => current.history.undo());
    expect(current.drawing.strokes).toHaveLength(0);
  });

  it("uses a pen's pressure, and ignores fingers while the pen is near", () => {
    render(<Pad />);
    drag([10, 10], [50, 10], { pointerType: "pen", pressure: 0.8 });
    expect(current.drawing.strokes[0].points[0][2]).toBeCloseTo(0.8);
    drag([10, 60], [50, 60], { pointerType: "touch", pointerId: 2 });
    expect(current.drawing.strokes).toHaveLength(1);
  });

  it("drops a finger's line when the pen arrives", () => {
    render(<Pad />);
    pointer("pointerdown", 10, 10, { pointerType: "touch", pointerId: 2 });
    drag([10, 60], [50, 60], { pointerType: "pen", pressure: 0.5 });
    pointer("pointerup", 20, 20, { pointerType: "touch", pointerId: 2 });
    expect(current.drawing.strokes).toHaveLength(1);
    expect(current.drawing.strokes[0].points[0].slice(0, 2)).toEqual([10, 60]);
  });

  it("lets each finger draw its own line, and throws away a cancelled one", () => {
    render(<Pad />);
    pointer("pointerdown", 10, 10, { pointerType: "touch", pointerId: 2 });
    pointer("pointerdown", 10, 90, { pointerType: "touch", pointerId: 3 });
    pointer("pointercancel", 10, 90, { pointerType: "touch", pointerId: 3 });
    pointer("pointerup", 40, 10, { pointerType: "touch", pointerId: 2 });
    expect(current.drawing.strokes).toHaveLength(1);
  });

  it("rubs out with a pen's eraser end in the paper's colour", () => {
    render(<Pad paper="#ffffff" />);
    drag([10, 10], [50, 10], { pointerType: "pen", pressure: 0.5, button: 5, buttons: 32 });
    expect(current.drawing.strokes[0].brush).toEqual(eraserBrush(32));
  });

  it("removes whole lines when the rubber takes strokes", () => {
    const view = render(<Pad rubber="strokes" />);
    drag([10, 100], [200, 100]);
    view.rerender(<Pad rubber="strokes" erasing />);
    drag([100, 20], [100, 160]);
    expect(current.drawing.strokes).toHaveLength(0);
    act(() => current.history.undo());
    expect(current.drawing.strokes).toHaveLength(1);
  });

  it("stamps a picture where the press ends", () => {
    render(<Pad stamp={{ src: "/star.svg", size: 40 }} />);
    drag([10, 10], [70, 80]);
    const [stroke] = current.drawing.strokes;
    expect(stroke).toMatchObject({ stamp: "/star.svg", brush: { width: 40, opacity: 1 } });
    expect(stroke.points).toEqual([[70, 80]]);
  });

  it("ignores the mouse's other buttons", () => {
    render(<Pad />);
    drag([10, 10], [70, 80], { button: 2, buttons: 2 });
    expect(current.drawing.strokes).toHaveLength(0);
  });
});

describe("stamps, rainbows and times in the drawing model", () => {
  const rainbow: Stroke = {
    id: "r",
    brush: { ...BRUSHES.marker, rainbow: true },
    points: [
      [0, 0, 0.5, 0],
      [100, 0, 0.5, 40],
      [200, 0, 0.5, 80],
    ],
  };

  it("exports a rainbow line as pieces of different colours and a stamp as its picture", () => {
    const shape = strokeShape(rainbow);
    expect(new Set(shape.segments!.map((s) => s.colour)).size).toBe(2);
    const svg = drawingToSvg({
      width: 300,
      height: 100,
      strokes: [rainbow, { id: "s", brush: { ...BRUSHES.marker, width: 20 }, points: [[50, 50]], stamp: "/a.svg" }],
    });
    expect(svg).toContain('<image href="/a.svg" x="40" y="40" width="20" height="20"/>');
    expect(svg).toContain("hsl(");
  });

  it("ends a rainbow's pieces as the nib does", () => {
    const square = { ...rainbow, brush: { ...rainbow.brush, nib: "square" as const } };
    expect(drawingToSvg({ width: 300, height: 100, strokes: [square] })).not.toContain('stroke-linecap="round"');
  });

  it("keeps each point's time when a stroke is moved", () => {
    expect(movePoints(rainbow.points, 1, 2)[1]).toEqual([101, 2, 0.5, 40]);
  });

  it("paints a translucent line whole on the scratch canvas, then lays it over once", () => {
    const calls: string[] = [];
    const context = (name: string) =>
      new Proxy({} as Record<string, unknown>, {
        get: (target, key) => target[key as string] ?? (() => void calls.push(`${name}.${String(key)}`)),
        set: (target, key, value) => {
          target[key as string] = value;
          return true;
        },
      }) as unknown as CanvasRenderingContext2D;
    const scratch = { width: 10, height: 10, getContext: () => context("over") } as unknown as HTMLCanvasElement;
    paintStroke(context("main"), { ...rainbow, brush: { ...BRUSHES.marker, opacity: 0.5 } }, scratch);
    expect(calls.filter((c) => c === "over.quadraticCurveTo")).toHaveLength(2);
    expect(calls.filter((c) => c === "main.drawImage")).toHaveLength(1);
    expect(calls).not.toContain("main.stroke");
  });
});

describe("paint pickers", () => {
  it("are radio groups chosen by press and arrows", async () => {
    const user = userEvent.setup();
    function Kit() {
      const [colour, setColour] = React.useState("#ff0000");
      const [size, setSize] = React.useState("s");
      const [tool, setTool] = React.useState("pen");
      return (
        <>
          <SwatchPicker
            label="Colour"
            value={colour}
            onChange={setColour}
            colours={[
              { value: "#ff0000", label: "Red" },
              { value: "#0000ff", label: "Blue" },
            ]}
          />
          <SizePicker
            label="Size"
            value={size}
            onChange={setSize}
            sizes={[
              { value: "s", label: "Thin", dot: 8 },
              { value: "l", label: "Thick", dot: 24 },
            ]}
          />
          <TilePicker
            label="Tool"
            words
            value={tool}
            onChange={setTool}
            tiles={[
              { value: "pen", label: "Pen", picture: "P" },
              { value: "rub", label: "Rubber", picture: "R" },
            ]}
          />
        </>
      );
    }
    render(<Kit />);
    await user.click(screen.getByRole("radio", { name: "Blue" }));
    expect(screen.getByRole("radio", { name: "Blue" })).toBeChecked();
    screen.getByRole("radio", { name: "Thin" }).focus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: "Thick" })).toBeChecked();
    await user.click(screen.getByRole("radio", { name: "Rubber" }));
    expect(screen.getByRole("radio", { name: "Rubber" })).toBeChecked();
  });
});

describe("a line the owner refuses", () => {
  it("paints the sheet again, so no ink is left that is not in the drawing", () => {
    const cleared = vi.fn();
    const stub = new Proxy({} as Record<string | symbol, unknown>, {
      get: (target, key) => (key === "clearRect" ? cleared : (target[key] ??= vi.fn())),
    });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(stub as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(600);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(400);
    // How many canvases are wiped when the pointer lifts, by the owner's answer.
    const wipes = (answer: boolean) => {
      const add = vi.fn(() => answer);
      const state = {
        drawing: emptyDrawing(600, 400),
        add,
        remove: vi.fn(),
        fit: vi.fn(),
        history: { canUndo: false },
      };
      const view = render(<SketchPad brush={BRUSHES.marker} label="My picture" fixedSize state={state} />);
      pointer("pointerdown", 10, 10);
      pointer("pointermove", 50, 50);
      cleared.mockClear();
      pointer("pointerup", 90, 90);
      expect(add).toHaveBeenCalledOnce();
      view.unmount();
      return cleared.mock.calls.length;
    };
    expect(wipes(false)).toBe(wipes(true) + 1);
  });
});
