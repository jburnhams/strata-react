import * as React from "react";
import { ArrowLeft, ArrowRight, Check, Eraser, PaintBucket, Pencil, Stamp as StampIcon, Undo2 } from "lucide-react";
import {
  CANVAS_LIMITS,
  canvasFull,
  recordPoints,
  replayCanvas,
  undoable,
  type CanvasEvent,
  type CanvasResponse,
  type CanvasSheet,
  type NewCanvasEvent,
} from "../lib/canvas-events";
import { useReader } from "../lib/handwriting/load";
import { read, written } from "../lib/handwriting/letters";
import type { Model } from "../lib/handwriting/model";
import type { InkRecorder, NewInkEvent } from "../lib/ink-recording";
import { BRUSHES, hitsStroke, type Stroke } from "../lib/drawing";
import { cn } from "../lib/utils";
import { Alert } from "./alert";
import { Button } from "./button";
import { AlertDialog } from "./dialog";
import type { ExerciseVerdict } from "./exercise-board";
import { SwatchPicker, TilePicker } from "./paint-pickers";
import { isUnjudged, unjudgedMessage } from "../lib/verdict";
import { useOwnedSay } from "../query/clips";
import { SayAgain } from "./say-again";
import { SketchPad } from "./sketch-pad";
import { InkPatterns, paint, plain, swatchImage, textured, TexturedLine } from "./pen-canvas-inks";
import { DiagramLines, DiagramValues, JoinControls, JoinMarks, useJoining } from "./pen-canvas-join";
import { bounds, centre, colourable, fitted, hit, inside, labelOf, names, points } from "./pen-canvas-shapes";
import { useAdopt } from "./use-draft";

// A printed scene to work on with a pen, a finger or a mouse (the MEP `pen-canvas` component): draw,
// colour, stamp, rub out. It records events and never judges; `strata_python.ink` replays them.
// Shaped that way because:
// - The pen is `SketchPad` (ink painted outside React, palm rejection, one pointer). Colouring by
//   tap, stamps and rubbing are an SVG laid over it while one of those tools is in hand, so a tap
//   there never leaves a line.
// - The event log is the only state: the sheet is `replayCanvas(events)`, so Undo, Clear and the
//   rubber are events too and the server sees exactly what the learner saw.
// - The paper is white with fixed ink colours in both schemes: inks are the answer ("colour three
//   red"), so they must not shift with the theme. The toolbar and feedback use theme roles.
// - Colouring, stamping and rubbing are keyboard buttons on the things themselves (SVG `role=button`,
//   which React Aria's `Button` cannot be). Freehand lines are drawn from the keyboard by a pencil
//   that the arrow keys move and Space puts down and lifts, recorded as any other stroke.
// - After a Done, the server's `highlight` ids are marked and swell once, and the sentence can be heard.
// - The sheet keeps the scene's 1000 by 700 shape at any width, so coordinates do not depend on the
//   screen. Where that would make a cell to copy into under 64px, or a line to write on under 96px,
//   the sheet stays that big and is paged sideways with two buttons (a finger on it draws).
// - Words and numbers to write are read on the device (`lib/handwriting`) and the reading goes with
//   the answer as `read` events naming the strokes read. They are made from the log each time and
//   never kept in it, so Undo and the rubber need not know them. The reading is shown, not marked.

const TAP_MOVE = 12;
const TAP_MS = 500;
const PEN_NEAR_MS = 2000;
/** Half of the 48px a touch target needs. */
const REACH_PX = 24;
const LINE_WIDTH = 8;

/** A point of a sheet, in scene units. */
export type SheetPoint = readonly [number, number];

/** A printed object of a pen-canvas scene: a closed polygon, or a polyline when `line`. */
export type PenCanvasObject = {
  id: string;
  kind: string;
  shape: readonly SheetPoint[];
  line?: boolean;
  fill?: string;
  /** Printed on the object: a sum to work out, a letter. */
  label?: string;
  /** Prints what the learner typed in that box (`values`), in place of `label`. */
  labelFrom?: string;
  /** A picture id, drawn inside the shape when the app's `art` gives an address for it. */
  art?: string;
  /** No outline or printed fill (a word in a passage, a side of a solid); it can still be tapped and coloured. */
  hidden?: boolean;
  /** Where hit areas overlap, a tap takes the highest (1 to 9). */
  priority?: number;
};

/** What the board must know to take one task's answer. Never which answer is right. */
export type PenCanvasTask = {
  id: string;
  type:
    | "colour"
    | "place"
    | "join"
    | "select"
    | "trace"
    | "route"
    | "linesum"
    | "copyrow"
    | "write"
    | "shapes"
    | "group"
    // Answered with pen strokes alone.
    | "points"
    | "containers"
    | "clusters"
    | "copy"
    | "portion"
    | "bridge";
  /** A `place` task that offers "None". */
  none?: boolean;
  /** A `place` task with a box for `<`, `>` or `=`. */
  sign?: boolean;
  /** The region a `write` or `shapes` task is done in. */
  region?: string;
  /** What a `write` task's writing can be read as; absent when the reader cannot help (signs, a mixture). */
  reads?: "numbers" | "letters";
  /** The cells of a `copyrow`; one to go over carries its grey `paths`. */
  cells?: readonly {
    id: string;
    region: string;
    token: string;
    traced: boolean;
    paths?: readonly (readonly SheetPoint[])[];
  }[];
  /** The things a `group` task puts loops round. */
  targets?: readonly string[];
  /** A join whose lines are arrows, from where the line starts to where it ends. */
  directed?: boolean;
  /** Arrows the sheet prints already, as pairs of object ids; on a `group` task, the loops already drawn (locked). */
  given?: readonly (readonly [string, string])[] | readonly { loop: readonly SheetPoint[]; coin: boolean }[];
  /** Cards to choose from, one of each slot, for each choice. */
  slots?: readonly (readonly string[])[];
  /** The places of a line-sum diagram. */
  nodes?: readonly { id: string; symbol?: string; given?: number }[];
  /** The lines of a line-sum diagram, as node ids. */
  lines?: readonly (readonly string[])[];
  /** What each line adds up to, when the sheet says. */
  total?: number;
};

/** A tool of a pen canvas. */
export type PenCanvasTool = "pen" | "fill" | "stamp" | "eraser";

/** `strata.maths.pen_canvas@1` stimulus payload. */
export type PenCanvasStimulus = {
  kind: "pen_canvas";
  scene: {
    size: readonly [number, number];
    objects: readonly PenCanvasObject[];
    /** A `hidden` region is never outlined: that would give the place away. */
    regions: readonly { id: string; polygon: readonly SheetPoint[]; hidden?: boolean }[];
  };
  tools: readonly PenCanvasTool[];
  inks: readonly string[];
  instruction: string;
  tasks: readonly PenCanvasTask[];
  stamp?: { kind: string };
  /** The pencil's width in scene units, 8 by default; a wide one is a crayon for colouring in, and darkens rather than covers. */
  line_width?: number;
  /** A blank sheet may be the answer: Done asks "Nothing to colour?" once before it hands one in. */
  allow_blank?: boolean;
  /** Things are crossed out on this sheet, so a tap of the pencil draws a cross. */
  tap_crosses?: boolean;
  /** A tap is a mark (a dot asked for), so the keyboard's pencil makes one too. */
  taps?: boolean;
};

/** The server's sentence about the first thing to mend, and the ids to mark (`strata_python.ink.feedback`). */
export type PenCanvasFeedback = { message: string; highlight?: readonly string[] };

/** Props of `PenCanvas`. */
export type PenCanvasProps = {
  stimulus: PenCanvasStimulus;
  /** The sheet shown, when the app holds it: a change the sheet did not report replaces what is on screen. */
  value?: CanvasResponse;
  /** A saved response to carry on from. Read once. */
  defaultValue?: CanvasResponse;
  /** Called after every change with the whole response. */
  onChange?: (response: CanvasResponse) => void;
  /** Called by Done. Without it there is no Done button. */
  onSubmit?: (response: CanvasResponse) => void;
  verdict?: ExerciseVerdict | null;
  feedback?: PenCanvasFeedback | null;
  disabled?: boolean;
  /** Records every raw sample, cancelled contacts, undo, rubbing out and clearing (`createInkRecorder`). Reset it for a new sheet. */
  recorder?: InkRecorder;
  /** What the learner typed elsewhere on the screen, by box id, for objects labelled `labelFrom`. */
  values?: Readonly<Record<string, string>>;
  /** Where the picture of an object's `art` id is. */
  art?: (id: string) => string | undefined;
  /** Drawn under the scene's own shapes (a `PictureScene`); it should fill the 1000 by 700 sheet. */
  background?: React.ReactNode;
  /** Drawn over the ink (a fold line, a ruler); take pointer events only where something is to be held. */
  foreground?: React.ReactNode;
  /** The sheet is never drawn narrower than this many CSS px; a narrower screen pages it sideways. */
  minWidth?: number;
  /** Names the sheet. Default "Worksheet". */
  label?: string;
  className?: string;
};

/** How far an arrow key moves the pencil, in scene units (a quarter of it with Shift). */
const KEY_STEP = 20;

/** A dot shorter than this, in scene units, is a tap, and a tap crosses the thing out where a sheet asks for crosses. */
const DOT = 8;
const CROSS = [
  [-22, -22],
  [22, 22],
  [0, 0],
  [22, -22],
  [-22, 22],
] as const;

const SIGNS = [
  { value: "<", label: "Less than", picture: <span className="type-title">&lt;</span> },
  { value: ">", label: "Greater than", picture: <span className="type-title">&gt;</span> },
  { value: "=", label: "Equals", picture: <span className="type-title">=</span> },
];

/** The least radius a hidden thing's colour is drawn at, in scene units. */
const SPECK = 10;
const speck = (o: PenCanvasObject) => {
  const { w, h } = bounds(o.shape);
  return !!o.hidden && !o.line && Math.max(w, h) < SPECK * 2;
};

const BLANK_QUESTION = "Nothing to colour?";
/** The least a cell to copy into, and a line to write on, may be high in CSS px. */
const CELL_PX = 64;
const LINE_PX = 96;
/** The widest a sheet is stretched for its cards; a card too small for that is still reached by its 64px hit area. */
const CARDS_MOST_PX = 1600;

/** The least width the sheet may be drawn at, in CSS px, for its cells and writing lines to be big enough. */
function leastWidth({ scene, tasks }: PenCanvasStimulus): number | undefined {
  const high = (id: string) => bounds(scene.regions.find((r) => r.id === id)?.polygon ?? []).h;
  const needed = tasks.flatMap((t) => [
    ...(t.cells ?? []).map((c) => (CELL_PX * 1000) / high(c.region)),
    ...(t.type === "write" && t.region ? [(LINE_PX * 1000) / high(t.region)] : []),
  ]);
  // Cards that are joined or numbered are drawn at least as large as a cell.
  const nodes = tasks.flatMap((t) => (t.type === "linesum" ? (t.nodes ?? []).map((n) => n.id) : []));
  const joins = tasks.filter((t) => t.type === "join");
  // Where one card of each slot is chosen, nothing outside the slots can be picked.
  const slots = joins.find((t) => t.slots)?.slots?.flat();
  const cards = scene.objects
    .filter((o) =>
      slots
        ? slots.includes(o.id)
        : joins.length
          ? !o.line && o.kind !== "guide" && o.kind !== "decor"
          : nodes.includes(o.id),
    )
    .map((o) => bounds(o.shape));
  for (const { w, h } of cards) needed.push(Math.min((CELL_PX * 1000) / Math.min(w, h), CARDS_MOST_PX));
  const width = Math.max(0, ...needed.filter(Number.isFinite));
  // Up, so that rounding never leaves a card a fraction of a pixel short.
  return width ? Math.ceil(width) : undefined;
}

/** The writing lines of a region: the baseline, and the height of a small letter above it. */
function ruled(polygon: readonly SheetPoint[]) {
  const { x, y, w, h } = bounds(polygon);
  return { x, w, base: y + h * 0.65, unit: h * 0.25 };
}

/** The strokes the server will count as written in a region: most of the line inside it, a resting hand left out. */
function inRegion(sheet: CanvasSheet, polygon: readonly SheetPoint[]) {
  return sheet.strokes.filter((e) => {
    const xy = e.points.map(([x, y]) => [x, y] as const);
    const length = xy.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - xy[i]![0], p[1] - xy[i]![1]), 0);
    if (length < DOT && (e.points.at(-1)?.[2] ?? 0) >= TAP_MS) return false;
    // Sampled along the line, as the server samples it, so a long straight stroke counts by length.
    const samples = xy.flatMap((b, i) => {
      const a = xy[i - 1] ?? b;
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 5));
      return Array.from({ length: n }, (_, k): SheetPoint => {
        const t = (k + 1) / n;
        return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      });
    });
    return samples.filter((p) => inside(p, polygon)).length > samples.length / 2;
  });
}

type Reading = { task: string; kind: "numbers" | "letters"; text: string; strokes: number[] };

function readings(stimulus: PenCanvasStimulus, sheet: CanvasSheet, model: Model | null): Reading[] {
  return stimulus.tasks.flatMap((t) => {
    const region = stimulus.scene.regions.find((r) => r.id === t.region);
    if (t.type !== "write" || !t.reads || !region) return [];
    const strokes = inRegion(sheet, region.polygon);
    if (!strokes.length) return [];
    const ink = strokes.map((s) => s.points.map(([x, y]) => [x, y]));
    const text = model ? written(read(model, ink, { kind: t.reads, lines: ruled(region.polygon) })) : "";
    return [{ task: t.id, kind: t.reads, text: text.slice(0, 200), strokes: strokes.map((s) => s.seq) }];
  });
}

/** The log without the readings, which are made again from what is on the sheet. */
const marks = (events: readonly CanvasEvent[]) => events.filter((e) => e.type !== "read");

/** A sheet wider than its place is paged sideways: a finger on the sheet draws, so it cannot also scroll it. */
function Paged({ minWidth, children }: { minWidth: number | undefined; children: React.ReactNode }) {
  const scroller = React.useRef<HTMLDivElement>(null);
  const [over, setOver] = React.useState(false);
  React.useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || !minWidth) return setOver(false);
    const measure = () => setOver(el.clientWidth > 0 && el.clientWidth < minWidth);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [minWidth]);
  const page = (way: number) => {
    const el = scroller.current;
    el?.scrollBy?.({ left: way * el.clientWidth * 0.8, behavior: "smooth" });
  };
  return (
    <>
      <div ref={scroller} className="overflow-x-auto">
        <div style={{ minWidth }}>{children}</div>
      </div>
      {over && (
        <div className="flex justify-center gap-3">
          <Button variant="outline" onPress={() => page(-1)}>
            <ArrowLeft aria-hidden />
            Show the left
          </Button>
          <Button variant="outline" onPress={() => page(1)}>
            Show the right
            <ArrowRight aria-hidden />
          </Button>
        </div>
      )}
    </>
  );
}

/** A pencil for the keyboard: arrows move it, Space or Enter puts it down and lifts it, Escape drops the line. */
function KeyboardPencil({
  label,
  colour,
  dots = false,
  stamps,
  onLine,
}: {
  label: string;
  /** Places a stamp instead: Space puts one where the pointer is. */
  stamps?: string;
  colour: string;
  /** A pencil put down and lifted in one place is reported too. */
  dots?: boolean;
  onLine: (line: readonly SheetPoint[]) => void;
}) {
  const [at, setAt] = React.useState<SheetPoint>([500, 350]);
  const [line, setLine] = React.useState<readonly SheetPoint[] | null>(null);
  const [focused, setFocused] = React.useState(false);
  const tip = React.useRef<SVGCircleElement>(null);
  // On a paged sheet the pencil can be moved out of sight: the sheet follows it.
  React.useEffect(() => {
    if (focused) tip.current?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [at, focused]);
  const lift = () => {
    // A pencil put down and lifted in one place leaves nothing, unless a tap means something.
    if (line && (line.length > 1 || dots)) onLine(line);
    setLine(null);
  };
  const key = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? KEY_STEP / 4 : KEY_STEP;
    const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (move) {
      const next: SheetPoint = [
        Math.max(0, Math.min(1000, at[0] + move[0]! * step)),
        Math.max(0, Math.min(700, at[1] + move[1]! * step)),
      ];
      setAt(next);
      if (line) setLine([...line, next]);
    } else if (e.key === " " || e.key === "Enter") {
      if (stamps) onLine([at]);
      else if (line) lift();
      else setLine([at]);
    } else if (e.key === "Escape") setLine(null);
    else return;
    e.preventDefault();
  };
  return (
    <svg viewBox="0 0 1000 700" className="pointer-events-none absolute inset-0 size-full">
      <rect
        x={4}
        y={4}
        width={992}
        height={692}
        role="application"
        tabIndex={0}
        aria-label={
          stamps
            ? `${label}: ${stamps} stamp. Arrow keys move it, Space stamps or takes a stamp off.`
            : `${label}: pencil. Arrow keys move it, Space puts it down and lifts it.`
        }
        className="fill-transparent focus-visible:stroke-ring focus-visible:outline-none"
        strokeWidth={8}
        onKeyDown={key}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          lift();
          setFocused(false);
        }}
      />
      {line && <polyline data-pencil-line points={points(line)} fill="none" stroke={colour} strokeWidth={LINE_WIDTH} />}
      {focused && (
        <circle
          ref={tip}
          data-pencil={line ? "down" : "up"}
          cx={at[0]}
          cy={at[1]}
          r={14}
          fill={line ? colour : "none"}
          stroke={colour}
          strokeWidth={5}
        />
      )}
    </svg>
  );
}

// The outlines `strata_python.pen_canvas` draws its objects with, so a stamped star is the star asked for.
function outline(kind: string): readonly SheetPoint[] | null {
  const ring = (n: number, r: (i: number) => number) =>
    Array.from({ length: n }, (_, i): SheetPoint => {
      const a = (i * 2 * Math.PI) / n;
      return [Math.sin(a) * r(i), -Math.cos(a) * r(i)];
    });
  if (kind === "star") return ring(10, (i) => (i % 2 ? 0.45 : 1));
  if (kind === "square")
    return [
      [-0.85, -0.85],
      [0.85, -0.85],
      [0.85, 0.85],
      [-0.85, 0.85],
    ];
  if (kind === "triangle")
    return [
      [0, -1],
      [0.95, 0.75],
      [-0.95, 0.75],
    ];
  if (kind === "heart")
    return [
      [0, 1],
      [-1, 0],
      [-0.95, -0.6],
      [-0.5, -0.85],
      [0, -0.4],
      [0.5, -0.85],
      [0.95, -0.6],
      [1, 0],
    ];
  return null;
}

/** A stamp of a coin: "2p", "£1". */
const COIN = /^(£\d+|\d+p)$/;

function CoinStamp({ id, kind, at: [x, y] }: { id?: string; kind: string; at: SheetPoint }) {
  return (
    <g data-stamp={id} data-kind={kind} className="origin-center enter-moment" style={{ transformBox: "fill-box" }}>
      <circle cx={x} cy={y} r={28} fill="#e9d9a8" stroke="#1b1b1f" strokeWidth={4} />
      <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={24} fill="#1b1b1f">
        {kind}
      </text>
    </g>
  );
}

function StampArt({ id, kind, at: [x, y], fill }: { id: string; kind: string; at: SheetPoint; fill: string }) {
  if (COIN.test(kind)) return <CoinStamp id={id} kind={kind} at={[x, y]} />;
  const shape = outline(kind);
  return shape ? (
    <polygon
      data-stamp={id}
      data-kind={kind}
      points={points(shape.map(([dx, dy]) => [x + dx * 28, y + dy * 28]))}
      fill={fill}
    />
  ) : (
    <circle data-stamp={id} data-kind={kind} cx={x} cy={y} r={24} fill={fill} />
  );
}

/** A printed scene to draw, colour, stamp and join on; it reports a `canvas` response and never marks it. */
export function PenCanvas({
  stimulus,
  value,
  defaultValue,
  onChange,
  onSubmit,
  verdict,
  feedback,
  disabled = false,
  values,
  art,
  background,
  foreground,
  minWidth,
  recorder,
  label = "Worksheet",
  className,
}: PenCanvasProps) {
  const { scene, tools, inks, instruction, stamp, line_width: width = LINE_WIDTH } = stimulus;
  // The recorder numbers its own events; this is which of them each canvas event is.
  const recorded = React.useRef(new Map<number, number>());
  const [events, setEvents] = React.useState<readonly CanvasEvent[]>(() =>
    marks((value ?? defaultValue)?.events ?? []),
  );
  const latest = React.useRef(events);
  const [tool, setTool] = React.useState<PenCanvasTool>(tools[0] ?? "pen");
  const [ink, setInk] = React.useState(inks[0] ?? "black");
  const [full, setFull] = React.useState(false);
  const [asked, setAsked] = React.useState(false);
  // Through the clips, so an app's recording of the question is used.
  const say = useOwnedSay();
  const shown = React.useRef(Date.now());
  const pointer = React.useRef<"pen" | "touch" | "mouse">("mouse");
  const penAt = React.useRef(-Infinity);
  const press = React.useRef<{ id: number; at: SheetPoint; time: number; moved: boolean } | null>(null);
  const cache = React.useRef(new Map<CanvasEvent, Stroke>());
  const sheet = React.useMemo(() => replayCanvas(events), [events]);
  const diagram = stimulus.tasks.some((t) => t.type === "linesum");
  // Ids for this sheet's textures: several sheets may share a page.
  const textures = `ink${React.useId().replace(/[^\w-]/g, "")}`;
  const noneTasks = stimulus.tasks.filter((t) => t.type === "place" && t.none);
  const signTasks = stimulus.tasks.filter((t) => t.type === "place" && t.sign);
  const labels = React.useMemo(() => names(scene.objects), [scene.objects]);

  const reads = stimulus.tasks.some((t) => t.type === "write" && !!t.reads);
  const { model, failed } = useReader(reads);
  const found = React.useMemo(() => readings(stimulus, sheet, model), [stimulus, sheet, model]);
  const respond = (next: readonly CanvasEvent[]): CanvasResponse => {
    const t = Date.now() - shown.current;
    let seq = next.at(-1)?.seq ?? 0;
    const events = [...next];
    for (const { task, text, strokes } of readings(stimulus, replayCanvas(next), model)) {
      const said = { type: "read" as const, task, text, strokes };
      // A full log takes no more: the writing is then left unread rather than the whole answer refused.
      if (text && !canvasFull(events, said)) events.push({ ...said, seq: ++seq, t });
    }
    return { kind: "canvas", version: 1, events, submittedAt: t };
  };
  const adopted = useAdopt(value, (next) => {
    latest.current = marks(next.events);
    setEvents(latest.current);
    setFull(false);
    setAsked(false);
    join.clear();
  });
  const commit = (next: readonly CanvasEvent[]) => {
    latest.current = next;
    setEvents(next);
    setAsked(false);
    join.clear();
    const made = respond(next);
    adopted(made);
    onChange?.(made);
  };
  // The reader may arrive after the writing did: the answer is then reported again, now with what it says.
  React.useEffect(() => {
    if (!model || !found.some((r) => r.text)) return;
    const made = respond(latest.current);
    adopted(made);
    onChange?.(made);
    // Only the reader arriving: every change of the sheet reports for itself.
  }, [model]);
  /** `contact` false: the line was not drawn by a pointer (two cards joined), so the recording has no stroke for it yet. */
  const record = (event: NewCanvasEvent, t = Date.now() - shown.current, contact = true) => {
    const now = latest.current;
    if (canvasFull(now, event)) {
      setFull(true);
      return false;
    }
    const seq = (now.at(-1)?.seq ?? 0) + 1;
    commit([...now, { ...event, seq, t: Math.max(0, t) } as CanvasEvent]);
    if (recorder) recorded.current.set(seq, mirror(event, contact));
    return true;
  };
  /** The canvas event's place in the recording (0: none). A drawn stroke is there already: the surface added it. */
  const mirror = (event: NewCanvasEvent, contact: boolean): number => {
    const add = (e: NewInkEvent) => recorder!.add(e);
    const seqs = (canvas: readonly number[]) => canvas.flatMap((seq) => recorded.current.get(seq) || []);
    const erase = (targets: number[]) => (targets.length ? add({ type: "erase", targets }) : 0);
    switch (event.type) {
      case "stroke":
        if (!contact)
          return add({
            type: "stroke",
            pointer: event.pointer,
            tool: "draw",
            ink: plain(event.ink),
            width,
            end: "up",
            samples: event.points.map(([x, y, dt, p]) => [x, y, dt, p, null, null] as const),
          });
        return recorder!.take().events.findLast((e) => e.type === "stroke" && e.tool === "draw")?.seq ?? 0;
      case "fill":
        return add({ type: "fill", object: event.object, ink: event.ink });
      case "stamp":
        return add({ type: "stamp", kind: event.kind, place: event.at });
      case "unstamp":
        return erase(seqs(latest.current.flatMap((e) => (e.type === "stamp" && e.id === event.id ? [e.seq] : []))));
      case "erase":
        return erase(seqs(event.targets));
      case "value":
      case "none":
      case "sign":
      case "combo":
      case "read":
        // Not pen marks: the recording of the ink has nothing to hold for them.
        return 0;
      case "undo":
        // Taking back something the ink never held (a number, a choice) must not take back a pen stroke.
        return recorded.current.get(event.target) ? add({ type: "undo" }) : 0;
      default:
        return add({ type: event.type });
    }
  };

  // The pad's canvas is over the SVG, so once one line is textured every line is drawn in the SVG, in order.
  const under = sheet.strokes.some((e) => textured(e.ink));
  const strokes = sheet.strokes.map((e) => {
    const colour = under ? "transparent" : plain(e.ink);
    let s = cache.current.get(e);
    if (!s || s.brush.colour !== colour) {
      s = {
        id: String(e.seq),
        brush: { ...BRUSHES.marker, colour, width, opacity: 1 },
        points: e.points.map(([x, y, dt, p]) => [x, y, p, dt] as const),
      };
      cache.current.set(e, s);
    }
    return s;
  });
  /** A tap, where the sheet crosses things out, is drawn as a cross. */
  const crossed = (drawn: Stroke["points"]): Stroke["points"] => {
    const first = drawn[0];
    if (!stimulus.tap_crosses || !first) return drawn;
    if (!drawn.every(([x, y]) => Math.hypot(x - first[0], y - first[1]) < DOT)) return drawn;
    return CROSS.map(([dx, dy], i) => [first[0] + dx, first[1] + dy, 0.5, i * 16] as const);
  };
  const pad = {
    drawing: { width: 1000, height: 700, strokes },
    history: { canUndo: events.length > 0 },
    fit: () => {},
    add: (stroke: Stroke) => {
      // Refused, so the pad wipes the live ink: a tap leaves no mark, and a line it makes is recorded by the join.
      if (join.tapped(stroke)) return false;
      const recorded = recordPoints(crossed(stroke.points));
      return record(
        { type: "stroke", pointer: pointer.current, ink, points: recorded },
        (stroke.at ?? Date.now()) - shown.current,
      );
    },
    remove: (ids: string | readonly string[]) =>
      record({ type: "erase", targets: (typeof ids === "string" ? [ids] : ids).map(Number) }),
  };

  const free = (prefix: string) => {
    const used = new Set(latest.current.flatMap((e) => (e.type === "stamp" ? [e.id] : [])));
    let n = used.size + 1;
    while (used.has(`${prefix}${n}`)) n++;
    return `${prefix}${n}`;
  };
  /** A free place inside a region for a keyboard stamp: the middle first, then outwards on a grid. */
  const spot = (polygon: readonly SheetPoint[]): SheetPoint => {
    const [cx, cy] = centre(polygon);
    const places: SheetPoint[] = [];
    for (let i = -8; i <= 8; i++)
      for (let j = -8; j <= 8; j++) {
        const p = [cx + i * 30, cy + j * 30] as const;
        if (inside(p, polygon)) places.push(p);
      }
    if (!places.length) return polygon[0]!;
    const stamps = replayCanvas(latest.current).stamps;
    const room = (p: SheetPoint) => Math.min(48, ...stamps.map((s) => Math.hypot(s.at[0] - p[0], s.at[1] - p[1])));
    places.sort((a, b) => Math.hypot(a[0] - cx, a[1] - cy) - Math.hypot(b[0] - cx, b[1] - cy));
    return places.reduce((best, p) => (room(p) > room(best) ? p : best));
  };
  const addStamp = ([x, y]: SheetPoint) =>
    stamp &&
    record({
      type: "stamp",
      id: free("s"),
      kind: stamp.kind,
      at: [Math.round(x * 10) / 10, Math.round(y * 10) / 10],
      ink,
    });
  const colour = (object: string) => record({ type: "fill", object, ink });
  const join = useJoining({ stimulus, sheet, values, record, ink, pointer: () => pointer.current });

  /** What a tap at `at` does with the tool in hand; `reach` is half a touch target in scene units. */
  const tap = (at: SheetPoint, reach: number) => {
    const now = replayCanvas(latest.current);
    const stamped = now.stamps.findLast((s) => Math.hypot(s.at[0] - at[0], s.at[1] - at[1]) <= Math.max(30, reach));
    const object = hit(scene.objects.filter(colourable), at, reach);
    if (tool === "fill") {
      if (object) colour(object.id);
    } else if (tool === "stamp") {
      if (stamped) record({ type: "unstamp", id: stamped.id });
      else addStamp(at);
    } else if (tool === "eraser") {
      const line = now.strokes.findLast((e) =>
        hitsStroke(
          { id: "", brush: { ...BRUSHES.marker, width }, points: e.points.map(([x, y]) => [x, y]) },
          at[0],
          at[1],
          reach / 2,
        ),
      );
      const seq = stamped?.seq ?? line?.seq ?? (object && now.fills.get(object.id)?.seq);
      if (seq !== undefined) rubOut(seq);
    }
  };
  // Rubbing a colour takes every fill of that object, or an earlier one would show through.
  const rubOut = (seq: number) => {
    const hit = latest.current.find((e) => e.seq === seq);
    const targets =
      hit?.type === "fill"
        ? latest.current.flatMap((e) => (e.type === "fill" && e.object === hit.object ? [e.seq] : []))
        : [seq];
    record({ type: "erase", targets });
  };

  const locate = (e: React.PointerEvent<Element>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const k = rect.width ? 1000 / rect.width : 1;
    return { at: [(e.clientX - rect.left) * k, (e.clientY - rect.top) * k] as const, reach: REACH_PX * k };
  };
  const overlay = {
    onPointerDown: (e: React.PointerEvent<SVGSVGElement>) => {
      if (e.button !== 0 || press.current) return;
      if (e.pointerType === "touch" && e.timeStamp - penAt.current < PEN_NEAR_MS) return;
      // Capture, so a rub or a tap that slides off the sheet still ends here.
      e.currentTarget.setPointerCapture?.(e.pointerId);
      press.current = { id: e.pointerId, at: locate(e).at, time: e.timeStamp, moved: false };
    },
    onPointerMove: (e: React.PointerEvent<SVGSVGElement>) => {
      const p = press.current;
      if (!p || p.id !== e.pointerId) return;
      const { at, reach } = locate(e);
      if (Math.hypot(at[0] - p.at[0], at[1] - p.at[1]) >= TAP_MOVE) p.moved = true;
      if (tool === "eraser" && p.moved) tap(at, reach);
    },
    onPointerUp: (e: React.PointerEvent<SVGSVGElement>) => {
      const p = press.current;
      if (!p || p.id !== e.pointerId) return;
      press.current = null;
      const { at, reach } = locate(e);
      if (!p.moved && e.timeStamp - p.time < TAP_MS) tap(at, reach);
    },
    onPointerCancel: () => (press.current = null),
  };
  /** A thing in the overlay worked by keyboard or a screen reader's click. */
  const button = (name: string, act: () => void) => ({
    role: "button",
    tabIndex: 0,
    "aria-label": name,
    className: "cursor-pointer fill-transparent focus-visible:stroke-ring focus-visible:outline-none",
    strokeWidth: 8,
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      act();
    },
    // A pointer's click has a `detail`; those are taps, handled above.
    onClick: (e: React.MouseEvent) => e.detail === 0 && act(),
  });

  const marked = new Set(feedback?.highlight ?? verdict?.highlight ?? []);
  // A blank sheet was not judged wrong: it was not judged.
  const unjudged = isUnjudged(verdict) || verdict?.reason === "empty";
  const undo = undoable(events);
  const clear = () => {
    // A full log cannot take one more event, so clearing then starts it again.
    if (full || canvasFull(latest.current, { type: "clear" })) {
      recorder?.add({ type: "clear" });
      commit([]);
    } else record({ type: "clear" });
    setFull(false);
  };
  const done = () => {
    const now = replayCanvas(latest.current);
    const blank = !now.strokes.length && !now.stamps.length && !now.fills.size && !now.nones.size && !now.signs.size;
    if (stimulus.allow_blank && !asked && blank && !now.values.size && !now.combos.length) {
      setAsked(true);
      say(BLANK_QUESTION);
    } else onSubmit?.(respond(latest.current));
  };
  const message =
    feedback?.message ??
    verdict?.feedback ??
    (verdict?.correct
      ? "Well done."
      : isUnjudged(verdict)
        ? unjudgedMessage(verdict?.reason)
        : unjudged
          ? "There is nothing on the sheet yet."
          : "Not quite. Have another look.");
  // Where "None" can be said, an empty sheet is not an answer until it is.
  const unsaid =
    noneTasks.length > 0 &&
    !stimulus.allow_blank &&
    !sheet.strokes.length &&
    !sheet.stamps.length &&
    !sheet.fills.size &&
    !sheet.values.size &&
    !sheet.combos.length &&
    !sheet.nones.size &&
    !sheet.signs.size;
  // "Have another look" keeps a wrong sheet open; a right or unjudged one is finished.
  const active = !disabled && !verdict?.correct && !isUnjudged(verdict);
  const toolTiles = {
    pen: { value: "pen", label: "Pencil", picture: <Pencil /> },
    fill: { value: "fill", label: "Colour in", picture: <PaintBucket /> },
    stamp: {
      value: "stamp",
      label: stamp && COIN.test(stamp.kind) ? `${stamp.kind} coin` : "Stamp",
      picture: <StampIcon />,
    },
    eraser: { value: "eraser", label: "Rubber", picture: <Eraser /> },
  } as const;

  return (
    <div className={cn("mx-auto flex w-full max-w-4xl flex-col gap-3", className)}>
      {instruction && (
        <div className="flex items-center gap-2">
          <SayAgain text={instruction} />
          <p className="type-heading">{instruction}</p>
        </div>
      )}
      <Paged minWidth={minWidth ?? leastWidth(stimulus)}>
        <div
          className="relative w-full rounded-surface border border-border"
          style={{ aspectRatio: "10 / 7" }}
          onPointerUpCapture={join.press.onPointerUpCapture}
          onPointerCancelCapture={join.press.onPointerCancelCapture}
          onPointerDownCapture={(e) => {
            join.press.onPointerDownCapture(e);
            if (e.pointerType === "pen") penAt.current = e.timeStamp;
            // A palm resting while the pen writes must not rename the pen's line.
            else if (e.timeStamp - penAt.current < PEN_NEAR_MS) return;
            pointer.current = e.pointerType === "pen" || e.pointerType === "touch" ? e.pointerType : "mouse";
          }}
          onPointerMoveCapture={(e) => {
            join.press.onPointerMoveCapture(e);
            if (e.pointerType === "pen") penAt.current = e.timeStamp;
          }}
        >
          <SketchPad
            className="absolute inset-0"
            state={pad}
            label={label}
            brush={{ ...BRUSHES.marker, colour: plain(ink), width, opacity: 1 }}
            multiply={width > LINE_WIDTH}
            recorder={recorder}
            rubber="strokes"
            keepAllPoints
            fixedSize
            onePointer
            penNearMs={PEN_NEAR_MS}
            underlay={
              <svg viewBox="0 0 1000 700" className="size-full" aria-hidden data-testid="pen-canvas-scene">
                {background}
                <InkPatterns id={textures} />
                {scene.regions.flatMap((r) =>
                  r.hidden
                    ? []
                    : [
                        <polygon
                          key={r.id}
                          data-region={r.id}
                          points={points(r.polygon)}
                          fill="none"
                          stroke="#8a8f98"
                          strokeWidth={3}
                          strokeDasharray="12 10"
                          className={cn(marked.has(r.id) && "origin-center stroke-danger beckon")}
                          style={{ transformBox: "fill-box" }}
                        />,
                      ],
                )}
                {stimulus.tasks.map((t) => {
                  const region = t.type === "write" && scene.regions.find((r) => r.id === t.region);
                  if (!region) return null;
                  const { x, w, base, unit } = ruled(region.polygon);
                  return (
                    <g key={t.id} data-ruled={t.id} stroke="#8a8f98">
                      <line x1={x} x2={x + w} y1={base - unit} y2={base - unit} strokeWidth={2} strokeDasharray="8 8" />
                      <line x1={x} x2={x + w} y1={base} y2={base} strokeWidth={3} />
                    </g>
                  );
                })}
                {stimulus.tasks.flatMap((t) =>
                  (t.cells ?? []).flatMap((c) =>
                    (c.paths ?? []).map((path, i) => (
                      <polyline
                        key={`${c.id}-${i}`}
                        data-traced={c.id}
                        points={points(path)}
                        fill="none"
                        stroke="#b4b9c1"
                        strokeWidth={12}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )),
                  ),
                )}
                <DiagramLines stimulus={stimulus} />
                {scene.objects.map((o) => {
                  // A hidden thing shows only what the learner put on it, and the mark after marking.
                  const filled = sheet.fills.get(o.id)?.ink ?? (o.hidden ? undefined : o.fill);
                  const Shape = o.line ? "polyline" : "polygon";
                  const edged = o.hidden
                    ? o.line && filled
                      ? paint(filled, textures)
                      : "none"
                    : o.kind === "guide"
                      ? "#b4b9c1"
                      : "#1b1b1f";
                  // A hidden corner is a few units across, or a single point: its colour is a dot that can be seen.
                  if (speck(o))
                    return (
                      <circle
                        key={o.id}
                        data-object={o.id}
                        data-ink={sheet.fills.get(o.id)?.ink}
                        data-marked={marked.has(o.id) || undefined}
                        cx={centre(o.shape)[0]}
                        cy={centre(o.shape)[1]}
                        r={SPECK}
                        fill={filled ? paint(filled, textures) : "none"}
                        className={cn(marked.has(o.id) && "stroke-danger beckon")}
                        stroke="none"
                        strokeWidth={6}
                        style={{ transformBox: "fill-box", transformOrigin: "center" }}
                      />
                    );
                  return (
                    <Shape
                      key={o.id}
                      data-object={o.id}
                      data-ink={sheet.fills.get(o.id)?.ink}
                      data-marked={marked.has(o.id) || undefined}
                      points={points(o.shape)}
                      fill={
                        o.line || !filled
                          ? // A diagram's lines run behind its places.
                            diagram && !o.line && !o.hidden && o.kind !== "guide"
                            ? "#fff"
                            : "none"
                          : paint(filled, textures)
                      }
                      stroke={edged}
                      strokeWidth={marked.has(o.id) || (o.hidden && o.line) ? 10 : o.kind === "guide" ? 12 : 4}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className={cn(marked.has(o.id) && "origin-center stroke-danger beckon")}
                      style={{ transformBox: "fill-box" }}
                    />
                  );
                })}
                {art &&
                  scene.objects.map((o) => {
                    const href = o.art && art(o.art);
                    if (!href) return null;
                    const { x, y, w, h } = bounds(o.shape);
                    return (
                      <image
                        key={o.id}
                        data-art={o.id}
                        href={href}
                        x={x + w * 0.1}
                        y={y + h * 0.1}
                        width={w * 0.8}
                        height={h * 0.8}
                      />
                    );
                  })}
                <DiagramValues stimulus={stimulus} sheet={sheet} />
                {scene.objects.map((o) => {
                  const text = labelOf(o, values);
                  if (!text) return null;
                  const [x, y] = centre(o.shape);
                  const { size, lines } = fitted(text, o.shape);
                  return (
                    <text
                      key={o.id}
                      data-label={o.id}
                      x={x}
                      y={y}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={size}
                      fill="#1b1b1f"
                      stroke="#fff"
                      strokeWidth={6}
                      paintOrder="stroke"
                    >
                      {lines.length === 1
                        ? text
                        : lines.map((line, i) => (
                            <tspan key={i} x={x} y={y + (i - (lines.length - 1) / 2) * size * 1.15}>
                              {line}
                            </tspan>
                          ))}
                    </text>
                  );
                })}
                {stimulus.tasks.flatMap((t) =>
                  t.type === "group"
                    ? ((t.given ?? []) as readonly { loop: readonly SheetPoint[]; coin: boolean }[]).map((g, i) => {
                        const box = bounds(g.loop);
                        return (
                          <g key={`${t.id}:${i}`} data-given-loop={i}>
                            <polygon points={points(g.loop)} fill="none" stroke="#1b1b1f" strokeWidth={4} />
                            {g.coin && stamp && (
                              <CoinStamp kind={stamp.kind} at={[box.x + box.w + 34, box.y + box.h / 2]} />
                            )}
                          </g>
                        );
                      })
                    : [],
                )}
                {under &&
                  sheet.strokes.map((e) => {
                    const xy = e.points.map(([x, y]) => [x, y] as const);
                    const line = points(xy.length > 1 ? xy : [xy[0]!, xy[0]!]);
                    return textured(e.ink) ? (
                      <TexturedLine
                        key={e.seq}
                        data-textured={e.seq}
                        points={line}
                        ink={e.ink}
                        id={textures}
                        width={width}
                      />
                    ) : (
                      <polyline
                        key={e.seq}
                        data-line={e.seq}
                        points={line}
                        fill="none"
                        stroke={plain(e.ink)}
                        strokeWidth={width}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        style={width > LINE_WIDTH ? { mixBlendMode: "multiply" } : undefined}
                      />
                    );
                  })}
                {sheet.stamps.map((s) => (
                  <StampArt key={s.seq} id={s.id} kind={s.kind} at={s.at} fill={paint(s.ink ?? "black", textures)} />
                ))}
              </svg>
            }
          />
          {foreground}
          {active && tool !== "pen" && (
            <svg
              viewBox="0 0 1000 700"
              className="absolute inset-0 size-full touch-none select-none"
              role="group"
              aria-label={`${label}: ${toolTiles[tool].label}`}
              data-testid="pen-canvas-overlay"
              {...overlay}
            >
              {(tool === "fill" || tool === "eraser") &&
                scene.objects.filter(colourable).map((o) => {
                  const fill = sheet.fills.get(o.id);
                  if (tool === "eraser" && !fill) return null;
                  const text = labelOf(o, values);
                  const name = text ? `${labels.get(o.id)!} (${text})` : labels.get(o.id)!;
                  const act =
                    tool === "fill"
                      ? button(`Colour ${name} ${ink}${fill ? `, now ${fill.ink}` : ""}`, () => colour(o.id))
                      : button(`Rub out the colour of ${name}`, () => rubOut(fill!.seq));
                  if (speck(o)) {
                    const [cx, cy] = centre(o.shape);
                    return <circle key={o.id} cx={cx} cy={cy} r={SPECK} {...act} />;
                  }
                  const Area = o.line ? "polyline" : "polygon";
                  return <Area key={o.id} points={points(o.shape)} {...act} />;
                })}
              {tool === "stamp" &&
                stamp &&
                scene.regions
                  .filter((r) => !r.hidden)
                  .map((r, i) => (
                    <polygon
                      key={r.id}
                      points={points(r.polygon)}
                      {...button(`Stamp a ${stamp.kind} in box ${i + 1}`, () => addStamp(spot(r.polygon)))}
                    />
                  ))}
              {tool === "stamp" &&
                stamp &&
                !scene.regions.length &&
                sheet.strokes.map((e, i) => {
                  const xs = e.points.map((p) => p[0]);
                  const ys = e.points.map((p) => p[1]);
                  // Beside the line just drawn, for a keyboard: the server says whether it is nearest its own loop.
                  const at: SheetPoint = [Math.min(970, Math.max(...xs) + 32), (Math.min(...ys) + Math.max(...ys)) / 2];
                  return (
                    <circle
                      key={e.seq}
                      cx={at[0]}
                      cy={at[1]}
                      r={22}
                      {...button(`Put a ${stamp.kind} beside line ${i + 1}`, () => addStamp(at))}
                    />
                  );
                })}
              {(tool === "stamp" || tool === "eraser") &&
                sheet.stamps.map((s, i) => (
                  <circle
                    key={s.seq}
                    cx={s.at[0]}
                    cy={s.at[1]}
                    r={30}
                    {...button(`Remove ${s.kind} ${i + 1}`, () =>
                      tool === "stamp" ? record({ type: "unstamp", id: s.id }) : rubOut(s.seq),
                    )}
                  />
                ))}
              {tool === "eraser" &&
                sheet.strokes.map((e, i) => (
                  <circle
                    key={e.seq}
                    cx={e.points[0]![0]}
                    cy={e.points[0]![1]}
                    r={24}
                    {...button(`Rub out line ${i + 1}`, () => rubOut(e.seq))}
                  />
                ))}
            </svg>
          )}
          <JoinMarks join={join} active={active} label={label} />
          {/* A hidden place has no button of its own: the stamp is moved there instead. */}
          {active && tool === "stamp" && stamp && scene.regions.some((r) => r.hidden) && (
            <KeyboardPencil
              stamps={stamp.kind}
              label={label}
              colour={plain(ink)} // As a tap does: Space on a stamp takes it off.
              onLine={([at]) => tap(at!, 30)}
            />
          )}
          {active && tool === "pen" && join.draws && (
            <KeyboardPencil
              dots={stimulus.tap_crosses || stimulus.taps}
              label={label}
              colour={plain(ink)}
              onLine={(line) =>
                // No pointer drew it, so the recording takes the stroke from here.
                record(
                  {
                    type: "stroke",
                    pointer: "mouse",
                    ink,
                    points: recordPoints(crossed(line.map(([x, y], i) => [x, y, 0.5, i * 16] as const))),
                  },
                  undefined,
                  false,
                )
              }
            />
          )}
          {!active && <div className="absolute inset-0" data-testid="pen-canvas-locked" />}
        </div>
      </Paged>
      {active && <JoinControls join={join} />}
      {active &&
        found.map((r) => (
          <p key={r.task} role="status" className="type-body-sm text-center">
            {failed
              ? "Writing cannot be read here. It still counts as written."
              : !model
                ? "Getting ready to read…"
                : !r.text
                  ? "I cannot read that yet."
                  : r.text.includes("?")
                    ? `I cannot read all of that: ${r.text}.`
                    : `I read ${r.text}.`}
          </p>
        ))}
      {active && (noneTasks.length > 0 || signTasks.length > 0) && (
        <div className="flex flex-wrap items-center justify-center gap-3">
          {signTasks.map((t, i) => (
            <TilePicker
              key={t.id}
              label={signTasks.length > 1 ? `Sign ${i + 1}` : "Sign"}
              value={sheet.signs.get(t.id) ?? ""}
              onChange={(v) => record({ type: "sign", task: t.id, value: v as "<" | ">" | "=" })}
              tiles={SIGNS}
            />
          ))}
          {noneTasks.map((t, i) => {
            const seq = sheet.nones.get(t.id);
            return (
              <Button
                key={t.id}
                variant="outline"
                aria-pressed={seq !== undefined}
                // Pressed again, it is taken back.
                onPress={() => record(seq === undefined ? { type: "none", task: t.id } : { type: "undo", target: seq })}
              >
                {seq !== undefined && <Check aria-hidden />}
                {noneTasks.length > 1 ? `None in box ${i + 1}` : "None"}
              </Button>
            );
          })}
        </div>
      )}
      {active && (
        <div className="flex flex-wrap items-center justify-center gap-3">
          {tools.length > 1 && (
            <TilePicker
              label="Tool"
              words
              value={tool}
              onChange={(v) => setTool(v as PenCanvasTool)}
              tiles={tools.map((t) => toolTiles[t])}
            />
          )}
          {(tool === "pen" || tool === "fill" || tool === "stamp") && inks.length > 1 && (
            <SwatchPicker
              label="Colour"
              size="lg"
              value={ink}
              onChange={setInk}
              colours={inks.map((name) => ({
                value: name,
                label: name,
                colour: name === "white" ? "#ffffff" : plain(name),
                image: swatchImage(name),
              }))}
            />
          )}
          <Button
            variant="outline"
            disabled={undo === undefined}
            onPress={() => record({ type: "undo", target: undo! })}
          >
            <Undo2 aria-hidden />
            Undo
          </Button>
          <AlertDialog
            title="Clear the sheet?"
            description="Everything you have drawn and coloured goes."
            confirm="Clear the sheet"
            cancel="Keep it"
            onConfirm={clear}
            trigger={
              <Button
                variant="outline"
                // A full log can leave nothing to see, and Clear is then the only way on.
                disabled={
                  !(full || events.length >= CANVAS_LIMITS.events) &&
                  !sheet.strokes.length &&
                  !sheet.stamps.length &&
                  !sheet.fills.size &&
                  !sheet.values.size &&
                  !sheet.combos.length &&
                  !sheet.nones.size &&
                  !sheet.signs.size
                }
              >
                Clear
              </Button>
            }
          />
          {onSubmit && (
            // Writing handed in before the reader has arrived would go unread.
            <Button disabled={unsaid || (!model && !failed && found.length > 0)} onPress={done}>
              Done
            </Button>
          )}
        </div>
      )}
      {asked && active && (
        <Alert tone="info" announce>
          {BLANK_QUESTION} Press Done again.
        </Alert>
      )}
      {full && (
        <Alert tone="warning" announce>
          The sheet is full. Press Clear to start again.
        </Alert>
      )}
      {(feedback || verdict) && (
        <div className="flex items-center gap-2 enter-moment">
          <Alert tone={verdict?.correct ? "success" : unjudged ? "info" : "danger"} announce className="min-w-0 flex-1">
            {message}
          </Alert>
          <SayAgain text={message} />
        </div>
      )}
    </div>
  );
}

/** `PenCanvas` with the board registry's props; a new stimulus starts afresh. */
export function PenCanvasBoard(props: Omit<PenCanvasProps, "defaultValue">) {
  return <PenCanvas key={JSON.stringify(props.stimulus)} {...props} />;
}
