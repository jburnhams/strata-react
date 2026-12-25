import type { Stroke } from "./drawing";

// The event log of a `PenCanvas` sheet and what is on the sheet after it. The log is the response
// (`strata_python.ink` replays the same events to mark it), so these rules must match its `replay`:
// `undo` removes one earlier event, `erase` and `unstamp` remove what they name, `clear` removes all
// before it, and a second `fill` of an object in the same ink blanks it. Pure, no DOM.

/** One recorded point: x, y in scene units, milliseconds since the stroke began, pressure 0 to 1. */
export type CanvasPoint = readonly [x: number, y: number, dt: number, pressure: number];

/** What every canvas event carries. */
export type CanvasEventBase = { seq: number; t: number };

/** One event of a pen-canvas sheet. */
export type CanvasEvent = CanvasEventBase &
  (
    | { type: "stroke"; pointer: "pen" | "touch" | "mouse"; ink: string; points: CanvasPoint[] }
    | { type: "fill"; object: string; ink: string }
    | { type: "stamp"; id: string; kind: string; at: [number, number]; ink?: string }
    | { type: "unstamp"; id: string }
    /** A number typed on a node of a line-sum diagram; `null` empties it. */
    | { type: "value"; node: string; value: number | null }
    /** One choice of cards, one from each slot. */
    | { type: "combo"; ids: string[] }
    /** What the device read in the `strokes` (their `seq`s) of a `write` task's writing. */
    | { type: "read"; task: string; text: string; strokes: number[] }
    /** "None" pressed on a `place` task: nothing is the answer. */
    | { type: "none"; task: string }
    /** The sign written for a `place` task; the latest wins. */
    | { type: "sign"; task: string; value: "<" | ">" | "=" }
    | { type: "erase"; targets: number[] }
    | { type: "undo"; target: number }
    | { type: "clear" }
  );

/** An event before it has its place in the log. */
export type NewCanvasEvent = CanvasEvent extends infer E
  ? E extends CanvasEvent
    ? Omit<E, "seq" | "t">
    : never
  : never;

/** The `canvas` response: what `strata_python.ink` scores. */
export type CanvasResponse = { kind: "canvas"; version: 1; events: CanvasEvent[]; submittedAt: number };

/** The limits the server refuses a response beyond. */
export const CANVAS_LIMITS = { events: 2000, points: 40_000, bytes: 1_000_000 } as const;

/** One type of canvas event. */
export type CanvasEventOf<T extends CanvasEvent["type"]> = Extract<CanvasEvent, { type: T }>;

/** What is on the sheet. */
export type CanvasSheet = {
  strokes: CanvasEventOf<"stroke">[];
  stamps: CanvasEventOf<"stamp">[];
  /** Object id to the ink it is coloured and the event that coloured it. */
  fills: Map<string, { ink: string; seq: number }>;
  /** Node id to the number typed on it. */
  values: Map<string, number>;
  combos: CanvasEventOf<"combo">[];
  /** Task id to the event that answered "None". */
  nones: Map<string, number>;
  /** Task id to the sign chosen. */
  signs: Map<string, "<" | ">" | "=">;
};

function undone(events: readonly CanvasEvent[]): Set<number> {
  return new Set(events.flatMap((e) => (e.type === "undo" ? [e.target] : [])));
}

/** The sheet after every event, in order. */
export function replayCanvas(events: readonly CanvasEvent[]): CanvasSheet {
  const skip = undone(events);
  const live = new Map<number, CanvasEventOf<"stroke" | "stamp" | "fill" | "value" | "combo" | "none" | "sign">>();
  for (const e of events) {
    if (e.type === "undo" || e.type === "read" || skip.has(e.seq)) continue;
    if (e.type === "clear") live.clear();
    else if (e.type === "erase") for (const seq of e.targets) live.delete(seq);
    else if (e.type === "unstamp") {
      for (const [seq, other] of live) if (other.type === "stamp" && other.id === e.id) live.delete(seq);
    } else live.set(e.seq, e);
  }
  const sheet: CanvasSheet = {
    strokes: [],
    stamps: [],
    fills: new Map(),
    values: new Map(),
    combos: [],
    nones: new Map(),
    signs: new Map(),
  };
  for (const e of live.values()) {
    if (e.type === "stroke") sheet.strokes.push(e);
    else if (e.type === "stamp") sheet.stamps.push(e);
    else if (e.type === "combo") sheet.combos.push(e);
    else if (e.type === "none") sheet.nones.set(e.task, e.seq);
    else if (e.type === "sign") sheet.signs.set(e.task, e.value);
    else if (e.type === "value") {
      if (e.value === null) sheet.values.delete(e.node);
      else sheet.values.set(e.node, e.value);
    } else if (sheet.fills.get(e.object)?.ink === e.ink) sheet.fills.delete(e.object);
    else sheet.fills.set(e.object, { ink: e.ink, seq: e.seq });
  }
  return sheet;
}

/** The event Undo would take back: the latest mark that is not already undone. A reading is not a mark. */
export function undoable(events: readonly CanvasEvent[]): number | undefined {
  const skip = undone(events);
  return events.findLast((e) => e.type !== "undo" && e.type !== "read" && !skip.has(e.seq))?.seq;
}

const one = (n: number, max: number) => Math.round(Math.max(0, Math.min(max, n)) * 10) / 10;

/** A drawn stroke as recorded: at most one point every 8 ms (the ends always), 1 decimal, on the sheet. */
export function recordPoints(points: Stroke["points"]): CanvasPoint[] {
  const out: CanvasPoint[] = [];
  let last = -Infinity;
  points.forEach(([x, y, pressure = 0.5, time = 0], i) => {
    if (i !== points.length - 1 && time - last < 8) return;
    last = time;
    out.push([one(x, 1000), one(y, 700), Math.max(0, Math.round(time)), one(pressure, 1)]);
  });
  return out;
}

const encoder = new TextEncoder();
const sizes = new WeakMap<object, number>();
function size(value: object): number {
  let n = sizes.get(value);
  if (n === undefined) sizes.set(value, (n = encoder.encode(JSON.stringify(value)).length + 1));
  return n;
}

/** True when another event would take the response past what the server accepts. */
export function canvasFull(events: readonly CanvasEvent[], next: NewCanvasEvent): boolean {
  if (events.length >= CANVAS_LIMITS.events) return true;
  const points = events.reduce((n, e) => n + (e.type === "stroke" ? e.points.length : 0), 0);
  if (next.type === "stroke" && points + next.points.length > CANVAS_LIMITS.points) return true;
  // The response as JSON writes it, with the widest `seq`, `t` and `submittedAt` there can be.
  const max = Number.MAX_SAFE_INTEGER;
  const around = size({ kind: "canvas", version: 1, events: [], submittedAt: max });
  const bytes = events.reduce((n, e) => n + size(e), around + size({ ...next, seq: max, t: max }));
  return bytes > CANVAS_LIMITS.bytes;
}
