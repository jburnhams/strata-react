import * as React from "react";
import { Dialog as AriaDialog, Popover as AriaPopover } from "react-aria-components";
import {
  Brush as BrushIcon,
  Eraser,
  Hand,
  Highlighter,
  MousePointer2,
  PenLine,
  Pencil,
  Redo2,
  Trash2,
  Undo2,
  Paintbrush,
} from "lucide-react";
import { cn } from "../lib/utils";
import { overlaySurface } from "../lib/overlay";
import {
  BRUSHES,
  applyOp,
  currentOf,
  emptyDrawing,
  filterMarkup,
  fitPoints,
  hitsStroke,
  invertOp,
  movePoints,
  newStrokeId,
  pointsBox,
  simplifyPoints,
  strokeAt,
  strokeBox,
  strokeShape,
  type Box,
  type Brush,
  type BrushKind,
  type Drawing,
  type DrawingOp,
  type Nib,
  type Stroke,
  type StrokeChange,
  type StrokePoint,
} from "../lib/drawing";
import { useHistory, type History } from "./history";
import { Button, IconButton } from "./button";
import { Field, Textarea } from "./field";
import { ToggleGroup } from "./toggle";
import { Toolbar, ToolbarSeparator } from "./toolbar";
import { ColorField, Slider } from "./value-controls";

// Drawing on a picture (strata-scan, 2026-11-29: feedback on a compared page drawn as marks over the
// parts that are wrong). Three pieces, so an app takes only what it needs:
// - `useDrawing` holds the document: the strokes (vectors, `lib/drawing.ts`), the log of every
//   operation applied to them, the selection, and the undo history (`useHistory`, so Undo and Redo
//   are named, grouped and can be shared with the rest of an editor's history).
// - `DrawingLayer` is the SVG over the picture that is drawn on: it takes the pointer for the tool
//   in hand (draw, select, erase, or none, when the picture under it keeps its own pan and zoom),
//   draws the strokes with the shapes `strokeShape` gives (the same as `drawingToSvg` exports), lets
//   a chosen stroke be moved and resized by its box, and opens a note box anchored to a stroke.
// - `DrawingToolbar` is the full kit: the tools, colour, width, opacity, hardness and nib, Undo,
//   Redo and Delete. An app that wants one preset (a feedback marker) skips it and draws its own
//   two controls, the layer and the hook do not care.
//
// Input: pointer events on the SVG, not React Aria's `useMove`, because a stroke needs every point
// and the pen's pressure (`useMove` reports deltas only), and a resize needs to know which handle;
// the frame under it (`ViewportFrame`) made the same choice for pan. Each pointer down is stopped
// there while a tool is in hand, so drawing never pans, picks or draws a region box. Pressure: a pen
// gives its own; a mouse or a finger gives none worth having, so for brushes that follow pressure it
// is the slowness of the stroke (fast is thin, as with a real brush).
//
// Keyboard (not optional): with the select tool every stroke is a focusable button named by its
// order and note. Enter or Space chooses it, the arrows move it (Shift for ten times as far), `[`
// and `]` shrink and grow it, Delete or Backspace removes it, N opens its note and Escape lets go.
// Its keys are stopped at the layer so the frame's pan and zoom keys do not also run.
//
// Motion: none; the selection box and handles appear at once (drawn 100+ times a session).

/** Which tool is in hand: `draw` with the brush given, `select` to choose, move and resize strokes, `erase` to remove whole strokes by touching them, `none` to leave the pointer to what is under the layer. */
export type DrawTool = "none" | "draw" | "select" | "erase";

/** Options for `useDrawing`. */
export type DrawingOptions = {
  /** The drawing to start from (a saved one, or `emptyDrawing(w, h)`). Read once, as `useState` does. */
  initial: Drawing | (() => Drawing);
  /** A history to share with the rest of an editor, so one Undo walks back both. Default: a history of its own. */
  history?: History;
  /** With a history of its own: the most steps kept. Default 100. */
  limit?: number;
};

/** What `useDrawing` returns. */
export type DrawingState = {
  drawing: Drawing;
  /** Every operation applied since the hook started, in order, undos and redos too (as the inverse ops they apply): `replay(initial, log)` is `drawing`. */
  log: readonly DrawingOp[];
  history: History;
  /** The chosen stroke's id, or null. */
  selected: string | null;
  select: (id: string | null) => void;
  /** Adds a stroke on top. One undo step, named `label` ("draw mark"). */
  add: (stroke: Stroke, label?: string) => void;
  /** Removes strokes by id, as one step. */
  remove: (ids: string | readonly string[], label?: string) => void;
  /** Replaces fields of a stroke (its points after a move, its note, its brush), as one step. Pass `key` to merge a run of changes (a slider) into one. Nothing happens when nothing would change. */
  change: (id: string, change: StrokeChange, label: string, key?: string) => void;
  /** Applies operations made elsewhere (another tab, a server's merge) as one step. */
  apply: (ops: readonly DrawingOp[], label: string) => void;
  /** Removes every stroke, as one step. */
  clear: (label?: string) => void;
  /** Sets the coordinate space of a drawing with no strokes yet (the picture's size, once it is known). Not a step: there is nothing to undo. */
  fit: (width: number, height: number) => void;
};

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** A vector drawing with every change an operation, its log, a selection and undo. Pass the returned state to `DrawingLayer` and `DrawingToolbar`. */
export function useDrawing({ initial, history: shared, limit }: DrawingOptions): DrawingState {
  const own = useHistory({ limit });
  const history = shared ?? own;
  const [state, setState] = React.useState(() => ({
    drawing: typeof initial === "function" ? initial() : initial,
    log: [] as DrawingOp[],
  }));
  const [selected, setSelected] = React.useState<string | null>(null);
  // The latest drawing, read synchronously: an op's `before` must be taken from what is there now,
  // not from the render that made the callback (two quick changes in one event would read stale).
  const latest = React.useRef(state.drawing);

  const run = React.useCallback((ops: readonly DrawingOp[]) => {
    if (!ops.length) return;
    latest.current = ops.reduce(applyOp, latest.current);
    const drawing = latest.current;
    setState((s) => ({ drawing, log: [...s.log, ...ops] }));
    setSelected((id) => (id && drawing.strokes.some((s) => s.id === id) ? id : null));
  }, []);

  const step = React.useCallback(
    (ops: DrawingOp[], label: string, key?: string) => {
      if (!ops.length) return;
      run(ops);
      const undo = ops.map(invertOp).reverse();
      history.push({ label, key, undo: () => run(undo), redo: () => run(ops) });
    },
    [history, run],
  );

  return {
    drawing: state.drawing,
    log: state.log,
    history,
    selected,
    select: setSelected,
    add: (stroke, label = "draw mark") => step([{ op: "add", stroke, index: latest.current.strokes.length }], label),
    remove: (ids, label = "delete mark") => {
      const want = new Set(typeof ids === "string" ? [ids] : ids);
      // Highest index first, so each `index` is where the stroke was when it went, and the inverse
      // (lowest first, after the reverse) puts every one back in its place.
      const ops: DrawingOp[] = latest.current.strokes
        .map((stroke, index) => ({ stroke, index }))
        .filter(({ stroke }) => want.has(stroke.id))
        .reverse()
        .map(({ stroke, index }) => ({ op: "remove", stroke, index }));
      step(ops, label);
    },
    change: (id, change, label, key) => {
      const s = latest.current.strokes.find((x) => x.id === id);
      if (!s) return;
      const before = currentOf(s, change);
      if (same(before, change)) return;
      step([{ op: "change", id, before, after: change }], label, key);
    },
    apply: (ops, label) => step(ops.slice(), label),
    clear: (label = "clear marks") => {
      const ops: DrawingOp[] = latest.current.strokes
        .map((stroke, index): DrawingOp => ({ op: "remove", stroke, index }))
        .reverse();
      step(ops, label);
    },
    fit: (width, height) => {
      const d = latest.current;
      if (d.strokes.length || (d.width === width && d.height === height)) return;
      latest.current = emptyDrawing(width, height);
      const drawing = latest.current;
      setState((s) => ({ ...s, drawing }));
    },
  };
}

/** The words of the note box. */
export type StrokeNoteWords = {
  /** The text box's label: "What is wrong here?". */
  label: string;
  /** Under the box: "Optional". */
  hint?: string;
  /** Default "Done". */
  done?: string;
  /** Default "Delete mark". */
  remove?: string;
};

/** Props for `DrawingLayer`. */
export type DrawingLayerProps = {
  state: DrawingState;
  tool: DrawTool;
  /** The brush a `draw` stroke is made with. */
  brush: Brush;
  /** Names the drawing for screen readers: "Marks on page 12". Required. */
  label: string;
  /** The picture's size, so a drawing with no strokes yet takes its coordinate space (`fit`). */
  size?: readonly [number, number];
  /** Called with each stroke just drawn (after it is added): open its note, say. */
  onDrawn?: (stroke: Stroke) => void;
  /** The stroke whose note box is open, or null. Give it to one layer only when several show one drawing. */
  noteFor?: string | null;
  /** The note box was closed (Done, Escape, a press outside, or its stroke deleted). The note is already saved. */
  onNoteClose?: () => void;
  /** With the select tool, N on a stroke asks for its note. */
  onNoteRequest?: (id: string) => void;
  /** The note box's words. */
  noteWords?: StrokeNoteWords;
  /** Short names for strokes in the select tool's labels: "Mark". Default "Mark". */
  noun?: string;
  className?: string;
};

type Drag =
  | { kind: "draw"; id: number; points: StrokePoint[]; last: { x: number; y: number; t: number; p: number } }
  | { kind: "move"; id: number; stroke: Stroke; from: { x: number; y: number }; points: readonly StrokePoint[] }
  | { kind: "resize"; id: number; stroke: Stroke; fixed: { x: number; y: number }; points: readonly StrokePoint[] }
  | { kind: "erase"; id: number; hit: Set<string>; last: { x: number; y: number } };

/** Screen pixels within which a press still counts as on a thin stroke or a handle. */
const SLOP_PX = 6;
const HANDLE_PX = 9;

/** The SVG layer a drawing is made on, laid over a picture of the same shape (inside a `ViewportFrame` it zooms and pans with it). */
export function DrawingLayer({
  state,
  tool,
  brush,
  label,
  size,
  onDrawn,
  noteFor = null,
  onNoteClose,
  onNoteRequest,
  noteWords = { label: "Note" },
  noun = "Mark",
  className,
}: DrawingLayerProps) {
  const { drawing, selected } = state;
  const svgRef = React.useRef<SVGSVGElement>(null);
  const anchorRef = React.useRef<HTMLSpanElement>(null);
  const prefix = React.useId().replace(/:/g, "");
  const [drag, setDrag] = React.useState<Drag | null>(null);
  const dragRef = React.useRef(drag);
  dragRef.current = drag;

  const fitRef = React.useRef(state.fit);
  fitRef.current = state.fit;
  const [sw, sh] = size ?? [0, 0];
  React.useEffect(() => {
    if (sw && sh) fitRef.current(sw, sh);
  }, [sw, sh]);

  // Drawing units per screen pixel, for slop and handle sizes that stay the same on screen at any zoom.
  const unitsPerPx = () => {
    const r = svgRef.current?.getBoundingClientRect();
    return r && r.width > 0 ? drawing.width / r.width : 1;
  };
  const toUnits = (e: { clientX: number; clientY: number }) => {
    const r = svgRef.current!.getBoundingClientRect();
    return {
      x: r.width > 0 ? ((e.clientX - r.left) / r.width) * drawing.width : 0,
      y: r.height > 0 ? ((e.clientY - r.top) / r.height) * drawing.height : 0,
    };
  };

  const chosen = selected ? drawing.strokes.find((s) => s.id === selected) : undefined;

  const handleAt = (x: number, y: number): { x: number; y: number } | null => {
    if (!chosen) return null;
    const [x0, y0, x1, y1] = strokeBox(chosen);
    const reach = HANDLE_PX * unitsPerPx();
    for (const [hx, hy, ox, oy] of [
      [x0, y0, x1, y1],
      [x1, y0, x0, y1],
      [x0, y1, x1, y0],
      [x1, y1, x0, y0],
    ] as const)
      if (Math.abs(x - hx) <= reach && Math.abs(y - hy) <= reach) return { x: ox, y: oy };
    return null;
  };

  const pressureOf = (e: React.PointerEvent, at: { x: number; y: number }, prev?: Drag & { kind: "draw" }) => {
    if (e.pointerType === "pen" && e.pressure > 0) return e.pressure;
    if (!prev) return 0.5;
    // Slow is full width, fast thins to a fifth; eased so one quick event does not snap it.
    const dt = Math.max(1, e.timeStamp - prev.last.t);
    const speed = Math.hypot(at.x - prev.last.x, at.y - prev.last.y) / unitsPerPx() / dt; // px per ms
    const target = Math.max(0.2, Math.min(1, 1.1 - speed / 2.5));
    return prev.last.p + (target - prev.last.p) * 0.3;
  };

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (tool === "none" || e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const at = toUnits(e);
    const slop = SLOP_PX * unitsPerPx();
    if (tool === "draw") {
      const p = pressureOf(e, at);
      setDrag({ kind: "draw", id: e.pointerId, points: [[at.x, at.y, p]], last: { ...at, t: e.timeStamp, p } });
    } else if (tool === "erase") {
      const hit = new Set<string>();
      const s = strokeAt(drawing, at.x, at.y, slop);
      if (s) hit.add(s.id);
      setDrag({ kind: "erase", id: e.pointerId, hit, last: at });
    } else {
      const fixed = handleAt(at.x, at.y);
      if (chosen && fixed) {
        setDrag({ kind: "resize", id: e.pointerId, stroke: chosen, fixed, points: chosen.points });
        return;
      }
      const s = strokeAt(drawing, at.x, at.y, slop);
      state.select(s?.id ?? null);
      if (s) setDrag({ kind: "move", id: e.pointerId, stroke: s, from: at, points: s.points });
    }
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    e.stopPropagation();
    // Coalesced events are the points the browser saw between frames: a fast stroke stays smooth.
    const events = (e.nativeEvent.getCoalescedEvents?.() ?? []) as PointerEvent[];
    const all = events.length ? events : [e.nativeEvent];
    if (d.kind === "draw") {
      let next = d;
      for (const ev of all) {
        const at = toUnits(ev);
        const p = pressureOf({ ...e, pressure: ev.pressure, timeStamp: ev.timeStamp } as React.PointerEvent, at, next);
        next = { ...next, points: [...next.points, [at.x, at.y, p]], last: { ...at, t: ev.timeStamp, p } };
      }
      setDrag(next);
    } else if (d.kind === "erase") {
      // Along the path between events, not only at them: a quick swipe across a thin line still takes it.
      const slop = SLOP_PX * unitsPerPx();
      const hit = new Set(d.hit);
      let last = d.last;
      for (const ev of all) {
        const at = toUnits(ev);
        const steps = Math.max(1, Math.ceil(Math.hypot(at.x - last.x, at.y - last.y) / Math.max(slop, 1e-6)));
        for (let k = 1; k <= steps; k++) {
          const x = last.x + ((at.x - last.x) * k) / steps;
          const y = last.y + ((at.y - last.y) * k) / steps;
          for (const s of drawing.strokes) if (hitsStroke(s, x, y, slop)) hit.add(s.id);
        }
        last = at;
      }
      setDrag({ ...d, hit, last });
    } else if (d.kind === "move") {
      const at = toUnits(e);
      setDrag({ ...d, points: movePoints(d.stroke.points, at.x - d.from.x, at.y - d.from.y) });
    } else {
      const at = toUnits(e);
      const from = pointsBox(d.stroke.points);
      // The ink box's corner follows the pointer; the points' box moves with it less the half width.
      const h = d.stroke.brush.width / 2;
      const x0 = Math.min(at.x, d.fixed.x);
      const x1 = Math.max(at.x, d.fixed.x);
      const y0 = Math.min(at.y, d.fixed.y);
      const y1 = Math.max(at.y, d.fixed.y);
      const to: Box = [x0 + h, y0 + h, Math.max(x0 + h, x1 - h), Math.max(y0 + h, y1 - h)];
      setDrag({ ...d, points: fitPoints(d.stroke.points, from, to) });
    }
  };

  const finish = (e: React.PointerEvent<SVGSVGElement>, cancelled: boolean) => {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    e.stopPropagation();
    setDrag(null);
    if (cancelled) return;
    if (d.kind === "draw") {
      const stroke: Stroke = {
        id: newStrokeId(),
        brush,
        points: simplifyPoints(d.points, 0.4 * unitsPerPx()),
      };
      state.add(stroke, `draw ${noun.toLowerCase()}`);
      onDrawn?.(stroke);
    } else if (d.kind === "erase") {
      if (d.hit.size) state.remove([...d.hit], d.hit.size > 1 ? `erase ${d.hit.size} marks` : "erase mark");
    } else if (d.points !== d.stroke.points) {
      state.change(d.stroke.id, { points: d.points }, d.kind === "move" ? "move mark" : "resize mark");
    }
  };

  const onKeyDown = (e: React.KeyboardEvent, s: Stroke) => {
    const step = (e.shiftKey ? 0.1 : 0.01) * drawing.width;
    const move = (dx: number, dy: number) =>
      state.change(s.id, { points: movePoints(s.points, dx, dy) }, "move mark", `key-move-${s.id}`);
    const scale = (k: number) => {
      const b = pointsBox(s.points);
      const cx = (b[0] + b[2]) / 2;
      const cy = (b[1] + b[3]) / 2;
      const to: Box = [cx + (b[0] - cx) * k, cy + (b[1] - cy) * k, cx + (b[2] - cx) * k, cy + (b[3] - cy) * k];
      state.change(s.id, { points: fitPoints(s.points, b, to) }, "resize mark", `key-size-${s.id}`);
    };
    if (e.key === "Enter" || e.key === " ") state.select(s.id);
    else if (e.key === "ArrowLeft") move(-step, 0);
    else if (e.key === "ArrowRight") move(step, 0);
    else if (e.key === "ArrowUp") move(0, -step);
    else if (e.key === "ArrowDown") move(0, step);
    else if (e.key === "[") scale(1 / 1.1);
    else if (e.key === "]") scale(1.1);
    else if (e.key === "Delete" || e.key === "Backspace") state.remove(s.id);
    else if (e.key === "Escape") state.select(null);
    else if ((e.key === "n" || e.key === "N") && onNoteRequest) onNoteRequest(s.id);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };

  // What is drawn: the drawing, with the stroke being dragged in its new place and the strokes an eraser has touched faded.
  const live = drag?.kind === "draw" ? ({ id: "live", brush, points: drag.points } satisfies Stroke) : null;
  const shown = drawing.strokes.map((s) =>
    (drag?.kind === "move" || drag?.kind === "resize") && drag.stroke.id === s.id ? { ...s, points: drag.points } : s,
  );
  const box = chosen && tool === "select" ? strokeBox(shown.find((s) => s.id === chosen.id) ?? chosen) : null;
  const handle = HANDLE_PX * unitsPerPx();
  const noteStroke = noteFor ? drawing.strokes.find((s) => s.id === noteFor) : undefined;
  const noteBox = noteStroke ? strokeBox(noteStroke) : null;

  return (
    <div className={cn("pointer-events-none absolute inset-0", className)}>
      <svg
        ref={svgRef}
        role="group"
        aria-label={label}
        viewBox={`0 0 ${drawing.width || 1} ${drawing.height || 1}`}
        preserveAspectRatio="none"
        className={cn(
          "absolute inset-0 size-full overflow-visible",
          tool === "none" ? "pointer-events-none" : "pointer-events-auto",
          tool === "draw" && "cursor-crosshair",
          tool === "erase" && "cursor-cell",
        )}
        style={{ touchAction: tool === "none" ? undefined : "none" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(e) => finish(e, false)}
        onPointerCancel={(e) => finish(e, true)}
        onDoubleClick={(e) => tool !== "none" && e.stopPropagation()}
      >
        {shown.map((s, i) => (
          <StrokeView
            key={s.id}
            stroke={s}
            filterId={`${prefix}-${i}`}
            faded={drag?.kind === "erase" && drag.hit.has(s.id)}
            focusable={tool === "select"}
            label={`${noun} ${i + 1}${s.note ? `: ${s.note}` : ""}`}
            selected={s.id === selected}
            onKeyDown={(e) => onKeyDown(e, s)}
            onFocus={() => tool === "select" && state.select(s.id)}
          />
        ))}
        {live && <StrokeView stroke={live} filterId={`${prefix}-live`} />}
        {box && (
          <g aria-hidden className="pointer-events-none">
            <rect
              x={box[0]}
              y={box[1]}
              width={box[2] - box[0]}
              height={box[3] - box[1]}
              fill="none"
              className="stroke-foreground"
              strokeWidth={1.5}
              strokeDasharray="4 3"
              vectorEffect="non-scaling-stroke"
            />
            {(
              [
                [box[0], box[1]],
                [box[2], box[1]],
                [box[0], box[3]],
                [box[2], box[3]],
              ] as const
            ).map(([x, y], i) => (
              <rect
                key={i}
                x={x - handle / 2}
                y={y - handle / 2}
                width={handle}
                height={handle}
                className="fill-background stroke-foreground"
                strokeWidth={1.5}
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </g>
        )}
      </svg>
      {noteBox && (
        <span
          ref={anchorRef}
          aria-hidden
          className="absolute"
          style={{
            left: `${(noteBox[0] / (drawing.width || 1)) * 100}%`,
            top: `${(noteBox[1] / (drawing.height || 1)) * 100}%`,
            width: `${((noteBox[2] - noteBox[0]) / (drawing.width || 1)) * 100}%`,
            height: `${((noteBox[3] - noteBox[1]) / (drawing.height || 1)) * 100}%`,
          }}
        />
      )}
      {noteStroke && (
        <StrokeNote
          key={noteStroke.id}
          stroke={noteStroke}
          anchor={anchorRef}
          words={noteWords}
          onSave={(note) => state.change(noteStroke.id, { note: note.trim() }, "note")}
          onRemove={() => state.remove(noteStroke.id)}
          onClose={() => onNoteClose?.()}
        />
      )}
    </div>
  );
}

/** One stroke in the layer: its group (opacity, blend, filter) and its path, focusable as a button for the select tool. */
function StrokeView({
  stroke,
  filterId,
  faded,
  focusable,
  label,
  selected,
  onKeyDown,
  onFocus,
}: {
  stroke: Stroke;
  filterId: string;
  faded?: boolean;
  focusable?: boolean;
  label?: string;
  selected?: boolean;
  onKeyDown?: (e: React.KeyboardEvent) => void;
  onFocus?: () => void;
}) {
  const shape = strokeShape(stroke);
  const filter = filterMarkup(shape, filterId, strokeBox(stroke));
  return (
    <g
      data-stroke={stroke.id}
      opacity={faded ? shape.opacity * 0.25 : shape.opacity}
      style={shape.blend === "multiply" ? { mixBlendMode: "multiply" } : undefined}
      filter={filter ? `url(#${filterId})` : undefined}
      role={focusable ? "button" : undefined}
      tabIndex={focusable ? 0 : undefined}
      aria-label={focusable ? label : undefined}
      aria-pressed={focusable ? !!selected : undefined}
      onKeyDown={focusable ? onKeyDown : undefined}
      onFocus={focusable ? onFocus : undefined}
      className="outline-none focus-visible:outline-2 focus-visible:outline-ring"
    >
      {/* The filter is built by the same function the export uses; it is markup of our own making, never the user's. */}
      {filter && <defs dangerouslySetInnerHTML={{ __html: filter }} />}
      {shape.image ? (
        <image
          href={shape.image.href}
          x={shape.image.x}
          y={shape.image.y}
          width={shape.image.size}
          height={shape.image.size}
        />
      ) : shape.segments ? (
        shape.segments.map((g, i) => (
          <path key={i} d={g.d} fill="none" stroke={g.colour} strokeWidth={g.width} strokeLinecap={shape.cap} />
        ))
      ) : shape.kind === "line" ? (
        <path
          d={shape.d}
          fill="none"
          stroke={shape.colour}
          strokeWidth={shape.width}
          strokeLinecap={shape.cap}
          strokeLinejoin="round"
        />
      ) : (
        <path d={shape.d} fill={shape.colour} />
      )}
    </g>
  );
}

/** The note box for one stroke, anchored to the stroke's box. The text is saved when it closes, however it closes. */
function StrokeNote({
  stroke,
  anchor,
  words,
  onSave,
  onRemove,
  onClose,
}: {
  stroke: Stroke;
  anchor: React.RefObject<HTMLSpanElement | null>;
  words: StrokeNoteWords;
  onSave: (note: string) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const [text, setText] = React.useState(stroke.note ?? "");
  const removed = React.useRef(false);
  const close = () => {
    if (!removed.current) onSave(text);
    onClose();
  };
  // The anchor is drawn in the same render as this; the popover is opened once it is in the page.
  const [ready, setReady] = React.useState(false);
  React.useEffect(() => setReady(true), []);
  if (!ready || !anchor.current) return null;
  return (
    <AriaPopover
      triggerRef={anchor as React.RefObject<HTMLElement>}
      isOpen
      onOpenChange={(open) => !open && close()}
      placement="bottom start"
      offset={6}
      className={cn("layer-overlay w-72 p-3", overlaySurface)}
    >
      <AriaDialog aria-label={words.label} className="grid gap-3 outline-none">
        <Field label={words.label} hint={words.hint}>
          <Textarea
            autoFocus
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              // Ctrl or Cmd with Enter is Done, as in a chat box; a plain Enter is a new line.
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                close();
              }
            }}
          />
        </Field>
        <div className="flex justify-between gap-2">
          <Button
            variant="ghost"
            size="sm"
            onPress={() => {
              removed.current = true;
              onRemove();
              onClose();
            }}
          >
            <Trash2 aria-hidden className="size-4" />
            {words.remove ?? "Delete mark"}
          </Button>
          <Button size="sm" onPress={close}>
            {words.done ?? "Done"}
          </Button>
        </div>
      </AriaDialog>
    </AriaPopover>
  );
}

/** A tool the toolbar offers: a brush kind to draw with, or `select`, `erase`, or `none` ("Look", the pointer left to the picture). */
export type ToolChoice = BrushKind | "select" | "erase" | "none";

/** A brush control the toolbar shows. */
export type BrushControl = "colour" | "width" | "opacity" | "hardness" | "nib";

const TOOL_WORDS: Record<ToolChoice, { label: string; icon: React.ComponentType<{ className?: string }> }> = {
  none: { label: "Look", icon: Hand },
  select: { label: "Select", icon: MousePointer2 },
  pen: { label: "Pen", icon: PenLine },
  pencil: { label: "Pencil", icon: Pencil },
  marker: { label: "Marker", icon: Paintbrush },
  highlighter: { label: "Highlighter", icon: Highlighter },
  brush: { label: "Brush", icon: BrushIcon },
  erase: { label: "Eraser", icon: Eraser },
};

const NIB_WORDS: Record<Nib, string> = { round: "Round", square: "Square", chisel: "Chisel" };

/** Props for `DrawingToolbar`. */
export type DrawingToolbarProps = {
  state: DrawingState;
  tool: DrawTool;
  brush: Brush;
  /** The tool and brush chosen; a brush kind starts from its `BRUSHES` defaults (scaled) with the colour kept. */
  onChange: (next: { tool: DrawTool; brush: Brush }) => void;
  /** Which tools to offer, in order. Default all: Look, Select, the five brushes, Eraser. */
  tools?: readonly ToolChoice[];
  /** Which brush controls to show. Default all. */
  controls?: readonly BrushControl[];
  /** Colours offered as swatches, `#rrggbb`. */
  palette?: readonly string[];
  /** The widest a stroke may be, in drawing units. Default 60 × `scale`. */
  maxWidth?: number;
  /** The drawing's width over 1000: the default brushes' widths are scaled by it. Default 1. */
  scale?: number;
  /** Called with the stroke to annotate when Note is pressed with one chosen. Without it there is no Note button. */
  onNote?: (id: string) => void;
  className?: string;
};

const DEFAULT_TOOLS: readonly ToolChoice[] = [
  "none",
  "select",
  "pen",
  "pencil",
  "marker",
  "highlighter",
  "brush",
  "erase",
];
const DEFAULT_CONTROLS: readonly BrushControl[] = ["colour", "width", "opacity", "hardness", "nib"];
const isBrushKind = (t: string): t is BrushKind => t in BRUSHES;

/** The whole drawing kit: tools, colour, width, opacity, hardness and nib, with Undo, Redo and Delete for the chosen stroke. */
export function DrawingToolbar({
  state,
  tool,
  brush,
  onChange,
  tools = DEFAULT_TOOLS,
  controls = DEFAULT_CONTROLS,
  palette,
  maxWidth,
  scale = 1,
  onNote,
  className,
}: DrawingToolbarProps) {
  const choice: ToolChoice = tool === "draw" ? brush.kind : tool;
  const most = maxWidth ?? 60 * scale;
  const { history, selected } = state;
  const choose = (t: string) => {
    if (isBrushKind(t)) {
      const base = BRUSHES[t];
      onChange({ tool: "draw", brush: { ...base, width: base.width * scale, colour: brush.colour } });
    } else onChange({ tool: t as DrawTool, brush });
  };
  // With a stroke chosen the controls show and change that stroke's brush (one step per control,
  // merged while a slider is dragged); otherwise they set the brush the next stroke is drawn with.
  const chosen = tool === "select" && selected ? state.drawing.strokes.find((x) => x.id === selected) : undefined;
  const shown = chosen?.brush ?? brush;
  const set = (part: Partial<Brush>) => {
    if (chosen)
      state.change(
        chosen.id,
        { brush: { ...chosen.brush, ...part } },
        "restyle mark",
        `restyle-${chosen.id}-${Object.keys(part).join()}`,
      );
    else onChange({ tool, brush: { ...brush, ...part } });
  };
  const showBrush = tool === "draw" || chosen !== undefined;
  return (
    <div className={cn("grid gap-2", className)}>
      <Toolbar label="Drawing tools" className="flex-wrap items-center gap-2">
        {tools.length > 1 && (
          <ToggleGroup
            label="Tool"
            size="sm"
            value={choice}
            onChange={choose}
            options={tools.map((t) => ({
              value: t,
              label: TOOL_WORDS[t].label,
              icon: TOOL_WORDS[t].icon,
              iconOnly: true,
            }))}
          />
        )}
        <ToolbarSeparator />
        <IconButton
          size="sm"
          variant="ghost"
          icon={Undo2}
          label={history.undoLabel ? `Undo ${history.undoLabel}` : "Nothing to undo"}
          disabled={!history.canUndo}
          onPress={history.undo}
        />
        <IconButton
          size="sm"
          variant="ghost"
          icon={Redo2}
          label={history.redoLabel ? `Redo ${history.redoLabel}` : "Nothing to redo"}
          disabled={!history.canRedo}
          onPress={history.redo}
        />
        {selected && (
          <>
            <ToolbarSeparator />
            {onNote && (
              <Button size="sm" variant="ghost" onPress={() => onNote(selected)}>
                Note
              </Button>
            )}
            <IconButton
              size="sm"
              variant="ghost"
              icon={Trash2}
              label="Delete mark"
              onPress={() => state.remove(selected)}
            />
          </>
        )}
      </Toolbar>
      {showBrush && controls.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {controls.includes("colour") && (
            <ColorField
              aria-label="Colour"
              value={shown.colour}
              onChange={(c) => c && set({ colour: c })}
              suggestions={palette}
              className="w-56"
            />
          )}
          {controls.includes("width") && (
            <Labelled text="Width">
              <Slider
                aria-label="Width"
                value={Math.round(shown.width * 10) / 10}
                onChange={(w) => set({ width: w })}
                min={Math.max(0.5, scale)}
                max={most}
                step={0.5}
                className="w-36"
              />
            </Labelled>
          )}
          {controls.includes("opacity") && (
            <Labelled text="Opacity">
              <Slider
                aria-label="Opacity"
                value={Math.round(shown.opacity * 100)}
                onChange={(o) => set({ opacity: o / 100 })}
                min={5}
                max={100}
                unit="%"
                className="w-36"
              />
            </Labelled>
          )}
          {controls.includes("hardness") && (
            <Labelled text="Hardness">
              <Slider
                aria-label="Hardness"
                value={Math.round(shown.hardness * 100)}
                onChange={(h) => set({ hardness: h / 100 })}
                min={0}
                max={100}
                unit="%"
                className="w-36"
              />
            </Labelled>
          )}
          {controls.includes("nib") && (
            <ToggleGroup
              label="Nib"
              size="sm"
              value={shown.nib}
              onChange={(n) => set({ nib: n as Nib })}
              options={(Object.keys(NIB_WORDS) as Nib[]).map((n) => ({ value: n, label: NIB_WORDS[n] }))}
            />
          )}
        </div>
      )}
    </div>
  );
}

function Labelled({ text, children }: { text: string; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span aria-hidden className="type-caption text-muted-foreground">
        {text}
      </span>
      {children}
    </span>
  );
}
