import * as React from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  BRUSHES,
  Compare,
  DrawingLayer,
  DrawingToolbar,
  IconButton,
  Toggle,
  Toolbar,
  emptyDrawing,
  feedbackMarker,
  useDrawing,
  type Brush,
  type CompareMode,
  type DrawTool,
  type Drawing,
  type Stroke,
} from "../src";
import { Highlighter, Undo2 } from "lucide-react";

// Drawing on a picture: the full kit (every tool, colour, width, opacity, hardness, nib, select,
// move, resize, erase, notes) on a plain sheet, and the one-marker feedback form an app makes from
// it, over a `Compare` (strata-scan: a scanned page against the same page set again in type). The
// strokes are fixed data so the screenshots are the same every run.

const meta = {
  title: "Data/Drawing",
  parameters: { layout: "padded" },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const wave = (y: number, n = 24, amp = 18, x0 = 60, x1 = 540): [number, number, number][] =>
  Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    return [x0 + (x1 - x0) * t, y + Math.sin(t * Math.PI * 2) * amp, 0.3 + 0.7 * Math.sin(t * Math.PI)];
  });

const sample: Drawing = {
  width: 600,
  height: 400,
  strokes: [
    { id: "pen", brush: BRUSHES.pen, points: wave(50) },
    { id: "pencil", brush: BRUSHES.pencil, points: wave(110) },
    { id: "marker", brush: BRUSHES.marker, points: wave(170, 24, 10) },
    { id: "brush", brush: BRUSHES.brush, points: wave(240) },
    { id: "highlighter", brush: BRUSHES.highlighter, points: wave(310, 2, 0) },
    {
      id: "soft",
      brush: { ...BRUSHES.marker, colour: "#1f9d55", hardness: 0.1, width: 24, opacity: 0.7 },
      points: [
        [90, 365],
        [510, 365],
      ],
      note: "A soft edge: hardness 10%",
    },
  ],
};

function Kit({ initial, tool: startTool = "draw", select }: { initial: Drawing; tool?: DrawTool; select?: string }) {
  const state = useDrawing({ initial });
  const [kit, setKit] = React.useState<{ tool: DrawTool; brush: Brush }>({ tool: startTool, brush: BRUSHES.pen });
  const [note, setNote] = React.useState<string | null>(null);
  const chose = React.useRef(false);
  React.useEffect(() => {
    if (select && !chose.current) {
      chose.current = true;
      state.select(select);
    }
  }, [select, state]);
  return (
    <div className="grid max-w-3xl gap-3">
      <DrawingToolbar state={state} tool={kit.tool} brush={kit.brush} onChange={setKit} onNote={setNote} scale={0.6} />
      <div className="relative aspect-[3/2] w-full rounded-surface border border-border bg-background">
        <DrawingLayer
          state={state}
          tool={kit.tool}
          brush={kit.brush}
          label="Sketch"
          noteFor={note}
          onNoteClose={() => setNote(null)}
          onNoteRequest={setNote}
          noteWords={{ label: "Note", hint: "Optional" }}
        />
      </div>
      <p className="type-caption text-muted-foreground">
        {state.drawing.strokes.length} strokes; {state.log.length} operations this session.
      </p>
    </div>
  );
}

/** Every tool and control, on an empty sheet with the pen in hand. Draw, then Select a stroke to move, resize or restyle it. */
export const Empty: Story = { render: () => <Kit initial={emptyDrawing(600, 400)} /> };
/** One stroke of each brush: pen and pencil with pressure, a marker, a soft brush, a chisel highlighter, a soft-edged marker. */
export const EveryBrush: Story = { render: () => <Kit initial={sample} /> };
/** A stroke chosen with the select tool: its box and corner handles, its controls, Note and Delete. */
export const Selected: Story = { render: () => <Kit initial={sample} tool="select" select="brush" /> };

// The feedback form: a page and its rebuild, one preset marker, Undo, and a note box per mark.
const pageSvg = (finished: boolean) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="${finished ? "#ffffff" : "#f3ead4"}"/>${[
      40, 70, 100, 130, 160, 190, 220,
    ]
      .map((y, i) => `<rect x="40" y="${y}" width="${finished && i === 3 ? 180 : 320}" height="10" fill="#333"/>`)
      .join("")}</svg>`,
  )}`;

function Feedback({ marks = [], mode: start = "side" }: { marks?: Stroke[]; mode?: CompareMode }) {
  const state = useDrawing({ initial: { width: 400, height: 300, strokes: marks } });
  const [marking, setMarking] = React.useState(true);
  const [mode, setMode] = React.useState<CompareMode>(start);
  const [note, setNote] = React.useState<string | null>(null);
  const brush = feedbackMarker(0.4);
  return (
    <div className="grid max-w-4xl gap-3">
      <Toolbar label="Feedback" className="items-center gap-2">
        <Toggle size="sm" icon={Highlighter} label="Mark issues" pressed={marking} onChange={setMarking} />
        <IconButton
          size="sm"
          variant="ghost"
          icon={Undo2}
          label={state.history.undoLabel ? `Undo ${state.history.undoLabel}` : "Nothing to undo"}
          disabled={!state.history.canUndo}
          onPress={state.history.undo}
        />
      </Toolbar>
      <Compare
        label="Page 4, scan and finished"
        blind={false}
        missing="Picture not drawn yet"
        mode={mode}
        onModeChange={setMode}
        modes={["side", "stack", "swipe", "fade"]}
        keys={false}
        a={{
          id: "scan",
          label: "Scan",
          media: { kind: "image", src: pageSvg(false), alt: "Page 4 as scanned", size: [400, 300] },
        }}
        b={{
          id: "finished",
          label: "Finished",
          media: { kind: "image", src: pageSvg(true), alt: "Page 4 as finished", size: [400, 300] },
        }}
        markup={({ size, primary }) => (
          <DrawingLayer
            state={state}
            tool={marking ? "draw" : "none"}
            brush={brush}
            size={size}
            label={primary ? "Marks on page 4" : "Marks on page 4, finished"}
            onDrawn={primary ? (s) => setNote(s.id) : undefined}
            noteFor={primary ? note : null}
            onNoteClose={() => setNote(null)}
            noteWords={{ label: "What is wrong here?", hint: "Optional" }}
          />
        )}
      />
    </div>
  );
}

const lostLine: Stroke = {
  id: "m1",
  brush: feedbackMarker(0.4),
  points: [
    [220, 135],
    [360, 135],
  ],
  note: "The end of this line is missing",
};

/** Nothing marked yet, the marker in hand. */
export const FeedbackEmpty: Story = { render: () => <Feedback /> };
/** One mark on the line the rebuild cut short, shown on both pages. */
export const FeedbackMarked: Story = { render: () => <Feedback marks={[lostLine]} /> };
/** The same mark over the pages laid one on the other. */
export const FeedbackFade: Story = { render: () => <Feedback marks={[lostLine]} mode="fade" /> };
