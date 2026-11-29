import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  BRUSHES,
  Compare,
  DrawingLayer,
  DrawingToolbar,
  applyOp,
  drawingToSvg,
  emptyDrawing,
  feedbackMarker,
  fitPoints,
  hitsStroke,
  invertOp,
  replay,
  rescaleDrawing,
  simplifyPoints,
  strokeAt,
  strokeBox,
  strokeShape,
  useDrawing,
  widthsOf,
  type Brush,
  type DrawTool,
  type Drawing,
  type DrawingOp,
  type DrawingState,
  type Stroke,
} from "../../src";

const pen: Brush = BRUSHES.pen;
const line = (id: string, points: Stroke["points"], brush: Brush = { ...pen, pressure: false }): Stroke => ({
  id,
  brush,
  points,
});

describe("drawing operations", () => {
  const a = line("a", [
    [10, 10],
    [100, 10],
  ]);
  const b = line("b", [
    [10, 50],
    [100, 50],
  ]);
  const start: Drawing = { width: 1000, height: 800, strokes: [a] };

  it("applies every op without changing the drawing given, and each inverse undoes it", () => {
    const ops: DrawingOp[] = [
      { op: "add", stroke: b, index: 1 },
      { op: "change", id: "a", before: { note: "" }, after: { note: "Lost a line" } },
      { op: "remove", stroke: { ...a, note: "Lost a line" }, index: 0 },
    ];
    let d = start;
    for (const op of ops) {
      const next = applyOp(d, op);
      expect(applyOp(next, invertOp(op))).toEqual(d);
      d = next;
    }
    expect(d.strokes.map((s) => s.id)).toEqual(["b"]);
    expect(start.strokes).toEqual([a]);
    // The log replays to the same drawing, and the inverses, newest first, back to the start.
    expect(replay(start, ops)).toEqual(d);
    expect(replay(d, ops.map(invertOp).reverse())).toEqual(start);
  });

  it("keeps a cleared note absent, not empty, and ignores an op for a stroke that is not there", () => {
    const noted = applyOp(start, { op: "change", id: "a", before: {}, after: { note: "x" } });
    const cleared = applyOp(noted, { op: "change", id: "a", before: { note: "x" }, after: { note: "" } });
    expect("note" in cleared.strokes[0]).toBe(false);
    expect(applyOp(start, { op: "change", id: "nope", before: {}, after: { note: "x" } })).toBe(start);
    expect(applyOp(start, { op: "remove", stroke: b, index: 0 })).toBe(start);
  });

  it("rescales points and widths into another coordinate space", () => {
    const r = rescaleDrawing(start, 500, 400);
    expect(r.strokes[0].points).toEqual([
      [5, 5],
      [50, 5],
    ]);
    expect(r.strokes[0].brush.width).toBeCloseTo(pen.width / 2);
    expect(rescaleDrawing(start, 1000, 800)).toBe(start);
  });

  it("keeps a note's clearing through a JSON round trip of the log, so a saved history replays and inverts", () => {
    const add: DrawingOp = { op: "change", id: "a", before: { note: "" }, after: { note: "Lost" } };
    const json = (o: DrawingOp): DrawingOp => JSON.parse(JSON.stringify(o));
    const noted = replay(start, [json(add)]);
    expect(noted.strokes[0].note).toBe("Lost");
    expect(replay(noted, [json(invertOp(add))])).toEqual(start);
  });

  it("hit tests the curve that is drawn, not the straight lines between its points", () => {
    const corner = line("c", [
      [0, 0],
      [100, 0],
      [100, 100],
    ]);
    // The drawn curve passes near (75, 12.5); the polyline's corner (100, 0) is not drawn.
    expect(hitsStroke(corner, 75, 12.5, 6)).toBe(true);
    expect(hitsStroke(corner, 98, 2, 0)).toBe(false);
  });

  it("finds the topmost stroke under a point, within its half width and the slop", () => {
    const d: Drawing = {
      ...start,
      strokes: [
        a,
        line("c", [
          [50, 10],
          [50, 60],
        ]),
      ],
    };
    expect(strokeAt(d, 50, 10)?.id).toBe("c");
    expect(strokeAt(d, 20, 11)?.id).toBe("a");
    expect(strokeAt(d, 20, 20)).toBeUndefined();
    expect(hitsStroke(a, 20, 20, 9)).toBe(true);
    expect(hitsStroke(line("dot", [[0, 0]]), 1, 1)).toBe(true);
  });

  it("simplifies a straight run to its ends but keeps a corner and a change of pressure", () => {
    const straight = Array.from({ length: 20 }, (_, i) => [i * 5, 0, 0.5] as const);
    expect(simplifyPoints(straight, 0.5)).toEqual([straight[0], straight[19]]);
    const corner = [...straight, [95, 50, 0.5] as const];
    expect(simplifyPoints(corner, 0.5)).toHaveLength(3);
    const pressed = straight.map((p, i) => [p[0], p[1], i === 10 ? 1 : 0.5] as const);
    expect(simplifyPoints(pressed, 0.5)).toContainEqual(pressed[10]);
  });

  it("thins a chisel along its angle and a pressed stroke at low pressure", () => {
    const chisel: Brush = { ...BRUSHES.highlighter, nibAngle: 0 };
    const along = widthsOf(
      line(
        "h",
        [
          [0, 0],
          [100, 0],
        ],
        chisel,
      ),
    );
    const across = widthsOf(
      line(
        "v",
        [
          [0, 0],
          [0, 100],
        ],
        chisel,
      ),
    );
    expect(along[0]).toBeCloseTo(chisel.width * 0.2);
    expect(across[0]).toBeCloseTo(chisel.width);
    const soft = widthsOf(
      line(
        "p",
        [
          [0, 0, 0],
          [10, 0, 1],
        ],
        { ...pen, pressure: true },
      ),
    );
    expect(soft).toEqual([pen.width * 0.25, pen.width]);
  });

  it("draws a constant width as one stroked path and a varying one as a filled outline", () => {
    expect(
      strokeShape(
        line("a", [
          [0, 0],
          [10, 0],
          [20, 5],
        ]),
      ).kind,
    ).toBe("line");
    const pressed = strokeShape(
      line(
        "p",
        [
          [0, 0, 0.1],
          [10, 0, 0.9],
          [20, 0, 0.5],
        ],
        { ...pen, pressure: true },
      ),
    );
    expect(pressed.kind).toBe("fill");
    expect(pressed.d).toMatch(/^M.*A.*Z$/);
    expect(strokeShape(line("s", [[0, 0]], BRUSHES.pencil)).grain).toBeGreaterThan(0);
    expect(strokeShape(line("h", [[0, 0]], { ...pen, hardness: 0.2 })).soften).toBeGreaterThan(0);
  });

  it("exports a standalone SVG with each note as the stroke's title, escaped, and filters in the drawing's units", () => {
    const d: Drawing = {
      width: 200,
      height: 100,
      strokes: [
        {
          ...line(
            "a",
            [
              [0, 50],
              [200, 50],
            ],
            { ...pen, hardness: 0.3 },
          ),
          note: 'Lost "the" <line>',
        },
      ],
    };
    const svg = drawingToSvg(d);
    expect(svg).toContain('viewBox="0 0 200 100"');
    expect(svg).toContain("<title>Lost &quot;the&quot; &lt;line&gt;</title>");
    expect(svg).toContain('filterUnits="userSpaceOnUse"');
    expect(svg).toContain('filter="url(#s-f0)"');
  });

  it("maps points from one box onto another, keeping an axis with no extent", () => {
    expect(
      fitPoints(
        [
          [0, 0],
          [10, 10],
        ],
        [0, 0, 10, 10],
        [10, 10, 30, 30],
      ),
    ).toEqual([
      [10, 10],
      [30, 30],
    ]);
    expect(
      fitPoints(
        [
          [0, 5],
          [10, 5],
        ],
        [0, 5, 10, 5],
        [0, 10, 20, 10],
      ),
    ).toEqual([
      [0, 10],
      [20, 10],
    ]);
  });

  it("gives the feedback marker its width for the drawing's size", () => {
    expect(feedbackMarker(2).width).toBe(feedbackMarker().width * 2);
    expect(feedbackMarker().opacity).toBeLessThan(1);
  });
});

// jsdom does no layout: the layer's SVG is 500 px square on screen, drawing 1000 units, so a unit is half a pixel.
const rect = { left: 0, top: 0, width: 500, height: 500, right: 500, bottom: 500, x: 0, y: 0, toJSON: () => ({}) };
beforeEach(() => {
  vi.spyOn(SVGSVGElement.prototype, "getBoundingClientRect").mockReturnValue(rect as DOMRect);
});
afterEach(() => vi.restoreAllMocks());

let latest: DrawingState | null = null;
function Editor({
  tool = "draw",
  initial = emptyDrawing(1000, 1000),
  noteOnDraw = false,
  toolbar = false,
}: {
  tool?: DrawTool;
  initial?: Drawing;
  noteOnDraw?: boolean;
  toolbar?: boolean;
}) {
  const state = useDrawing({ initial });
  latest = state;
  const [kit, setKit] = React.useState<{ tool: DrawTool; brush: Brush }>({ tool, brush: BRUSHES.pen });
  const [note, setNote] = React.useState<string | null>(null);
  return (
    <div>
      {toolbar && <DrawingToolbar state={state} tool={kit.tool} brush={kit.brush} onChange={setKit} onNote={setNote} />}
      <div style={{ position: "relative" }}>
        <DrawingLayer
          state={state}
          tool={kit.tool}
          brush={kit.brush}
          label="Marks"
          onDrawn={noteOnDraw ? (s) => setNote(s.id) : undefined}
          noteFor={note}
          onNoteClose={() => setNote(null)}
          onNoteRequest={setNote}
          noteWords={{ label: "What is wrong here?" }}
        />
      </div>
    </div>
  );
}

const svg = () => screen.getByRole("group", { name: "Marks" });
function drag(points: [number, number][], target: Element = svg()) {
  const [first, ...rest] = points;
  fireEvent.pointerDown(target, { pointerId: 1, button: 0, clientX: first[0], clientY: first[1] });
  for (const [x, y] of rest) fireEvent.pointerMove(target, { pointerId: 1, clientX: x, clientY: y });
  const last = points[points.length - 1];
  fireEvent.pointerUp(target, { pointerId: 1, clientX: last[0], clientY: last[1] });
}

describe("DrawingLayer", () => {
  it("draws a stroke in the drawing's units, as one undoable step, and logs every op", () => {
    render(<Editor />);
    drag([
      [10, 10],
      [60, 10],
      [60, 60],
    ]);
    const d = latest!.drawing;
    expect(d.strokes).toHaveLength(1);
    expect(d.strokes[0].points[0].slice(0, 2)).toEqual([20, 20]);
    expect(d.strokes[0].points.at(-1)!.slice(0, 2)).toEqual([120, 120]);
    expect(latest!.history.undoLabel).toBe("draw mark");
    act(() => latest!.history.undo());
    expect(latest!.drawing.strokes).toHaveLength(0);
    act(() => latest!.history.redo());
    expect(latest!.drawing.strokes).toHaveLength(1);
    expect(latest!.log.map((o) => o.op)).toEqual(["add", "remove", "add"]);
    expect(replay(emptyDrawing(1000, 1000), latest!.log)).toEqual(latest!.drawing);
  });

  it("opens the note box on a new stroke and saves what is typed when Done is pressed", async () => {
    const user = userEvent.setup();
    render(<Editor noteOnDraw />);
    drag([
      [10, 10],
      [80, 10],
    ]);
    const box = await screen.findByRole("textbox", { name: "What is wrong here?" });
    expect(box).toHaveFocus();
    await user.type(box, "The line is lost");
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(latest!.drawing.strokes[0].note).toBe("The line is lost");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    // The note is its own step: undo takes it back and leaves the stroke.
    expect(latest!.history.undoLabel).toBe("note");
    act(() => latest!.history.undo());
    expect(latest!.drawing.strokes[0].note).toBeUndefined();
  });

  it("deletes the stroke from its note box", async () => {
    const user = userEvent.setup();
    render(<Editor noteOnDraw />);
    drag([
      [10, 10],
      [80, 10],
    ]);
    await user.click(await screen.findByRole("button", { name: "Delete mark" }));
    expect(latest!.drawing.strokes).toHaveLength(0);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("erases every stroke the eraser touches as one step", () => {
    const initial: Drawing = {
      width: 1000,
      height: 1000,
      strokes: [
        line("a", [
          [100, 100],
          [300, 100],
        ]),
        line("b", [
          [100, 300],
          [300, 300],
        ]),
        line("c", [
          [800, 800],
          [900, 800],
        ]),
      ],
    };
    render(<Editor tool="erase" initial={initial} />);
    drag([
      [100, 40],
      [100, 160],
    ]);
    expect(latest!.drawing.strokes.map((s) => s.id)).toEqual(["c"]);
    expect(latest!.history.undoLabel).toBe("erase 2 marks");
    act(() => latest!.history.undo());
    expect(latest!.drawing.strokes.map((s) => s.id)).toEqual(["a", "b", "c"]);
  });

  it("selects a stroke by pressing it, moves it by dragging, and resizes it by a corner", () => {
    const initial: Drawing = {
      width: 1000,
      height: 1000,
      strokes: [
        line("a", [
          [100, 100],
          [300, 300],
        ]),
      ],
    };
    render(<Editor tool="select" initial={initial} />);
    drag([
      [100, 100],
      [150, 100],
    ]);
    expect(latest!.selected).toBe("a");
    expect(latest!.drawing.strokes[0].points).toEqual([
      [200, 100],
      [400, 300],
    ]);
    expect(latest!.history.undoLabel).toBe("move mark");
    // The ink box's bottom right corner, at (400 + half width) units = 201.5 px.
    const h = pen.width / 2;
    const corner = (400 + h) / 2;
    drag([
      [corner, (300 + h) / 2],
      [corner + 100, (300 + h) / 2 + 100],
    ]);
    const [x0, y0, x1, y1] = strokeBox(latest!.drawing.strokes[0]);
    expect(x0).toBeCloseTo(200 - h);
    expect(y0).toBeCloseTo(100 - h);
    expect(x1).toBeCloseTo(600 + h);
    expect(y1).toBeCloseTo(500 + h);
    expect(latest!.history.undoLabel).toBe("resize mark");
    // A press on nothing lets go.
    drag([[450, 20]]);
    expect(latest!.selected).toBeNull();
  });

  it("works from the keyboard: focus chooses, arrows move, brackets resize, N opens the note, Delete removes", async () => {
    const user = userEvent.setup();
    const initial: Drawing = {
      width: 1000,
      height: 1000,
      strokes: [
        {
          ...line("a", [
            [100, 100],
            [300, 300],
          ]),
          note: "Smudge",
        },
      ],
    };
    render(<Editor tool="select" initial={initial} />);
    const mark = screen.getByRole("button", { name: "Mark 1: Smudge" });
    act(() => mark.focus());
    expect(latest!.selected).toBe("a");
    await user.keyboard("{ArrowRight}{ArrowRight}{Shift>}{ArrowDown}{/Shift}");
    expect(latest!.drawing.strokes[0].points[0]).toEqual([120, 200]);
    // Repeated key moves merge into one step.
    expect(latest!.history.past.filter((l) => l === "move mark").length).toBe(1);
    await user.keyboard("]");
    const [x0, , x1] = strokeBox(latest!.drawing.strokes[0]);
    expect(x1 - x0).toBeCloseTo(220 + pen.width);
    await user.keyboard("n");
    expect(await screen.findByRole("textbox", { name: "What is wrong here?" })).toHaveValue("Smudge");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    act(() => screen.getByRole("button", { name: "Mark 1: Smudge" }).focus());
    await user.keyboard("{Delete}");
    expect(latest!.drawing.strokes).toHaveLength(0);
  });

  it("takes no pointer with no tool in hand, so the picture under it keeps its pan", () => {
    render(<Editor tool="none" />);
    expect(svg()).toHaveClass("pointer-events-none");
    drag([
      [10, 10],
      [50, 50],
    ]);
    expect(latest!.drawing.strokes).toHaveLength(0);
  });

  it("takes the picture's size while it has no strokes", () => {
    function Sized() {
      const state = useDrawing({ initial: emptyDrawing(1, 1) });
      latest = state;
      return <DrawingLayer state={state} tool="draw" brush={pen} label="Marks" size={[640, 480]} />;
    }
    render(<Sized />);
    expect(latest!.drawing).toEqual(emptyDrawing(640, 480));
    expect(svg()).toHaveAttribute("viewBox", "0 0 640 480");
  });
});

describe("DrawingToolbar", () => {
  it("chooses a brush with its defaults and the colour kept, restyles the chosen stroke, and names Undo", async () => {
    const user = userEvent.setup();
    render(<Editor toolbar tool="draw" />);
    await user.click(screen.getByRole("radio", { name: "Highlighter" }));
    drag([
      [10, 10],
      [80, 10],
    ]);
    const s = latest!.drawing.strokes[0];
    expect(s.brush.kind).toBe("highlighter");
    expect(s.brush.colour).toBe(pen.colour);
    expect(screen.getByRole("button", { name: "Undo draw mark" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Nothing to redo" })).toBeDisabled();
    await user.click(screen.getByRole("radio", { name: "Select" }));
    act(() => latest!.select(s.id));
    await user.click(screen.getByRole("radio", { name: "Chisel" }));
    expect(latest!.drawing.strokes[0].brush.nib).toBe("chisel");
    await user.click(screen.getByRole("button", { name: "Delete mark" }));
    expect(latest!.drawing.strokes).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Undo delete mark" }));
    expect(latest!.drawing.strokes).toHaveLength(1);
  });

  it("offers only the tools and controls asked for", () => {
    function One() {
      const state = useDrawing({ initial: emptyDrawing(1000, 1000) });
      return (
        <DrawingToolbar
          state={state}
          tool="draw"
          brush={feedbackMarker()}
          onChange={() => {}}
          tools={["marker"]}
          controls={[]}
        />
      );
    }
    render(<One />);
    expect(screen.queryByRole("radiogroup", { name: "Tool" })).not.toBeInTheDocument();
    expect(screen.queryByRole("slider")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Nothing to undo" })).toBeDisabled();
  });
});

describe("Compare with a drawing", () => {
  it("draws the layer over both pictures side by side, sized to the picture, and once in a view of one frame", () => {
    function Pair({ mode }: { mode: "side" | "fade" }) {
      const state = useDrawing({
        initial: {
          width: 400,
          height: 300,
          strokes: [
            line("a", [
              [10, 10],
              [50, 50],
            ]),
          ],
        },
      });
      return (
        <Compare
          label="Page 1"
          blind={false}
          missing="Not drawn"
          mode={mode}
          onModeChange={() => {}}
          keys={false}
          a={{ id: "a", label: "Scan", media: { kind: "image", src: "a.png", alt: "Scan", size: [400, 300] } }}
          b={{ id: "b", label: "Finished", media: { kind: "image", src: "b.png", alt: "Finished", size: [400, 300] } }}
          markup={({ primary }) => (
            <DrawingLayer state={state} tool="none" brush={pen} label={primary ? "Marks" : "Marks, again"} />
          )}
        />
      );
    }
    const { rerender } = render(<Pair mode="side" />);
    expect(screen.getByRole("group", { name: "Marks" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Marks, again" })).toBeInTheDocument();
    expect(document.querySelectorAll("[data-stroke='a']")).toHaveLength(2);
    rerender(<Pair mode="fade" />);
    expect(document.querySelectorAll("[data-stroke='a']")).toHaveLength(1);
  });
});
