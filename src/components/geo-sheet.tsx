import * as React from "react";
import { Check, RotateCcw, Trash2, Undo2 } from "lucide-react";
import { useOwnedSay } from "../query/clips";
import { isUnjudged, verdictSentence } from "../lib/verdict";
import { cn } from "../lib/utils";
import { Alert } from "./alert";
import { Button } from "./button";
import type { ExerciseVerdict } from "./exercise-board";
import { Input } from "./field";
import { SayAgain } from "./say-again";
import { useAdopt } from "./use-draft";

// What the geometry boards (ruler, draw and cut, arrange pieces, symmetry) share. Shaped that way because:
// - The server marks the drawing as data, so a board holds its own event log in the sheet's 1000 by 700 scene and
//   never judges. `PenCanvas` cannot carry their events (`segment`, `tick`, `axis`, `place`, `piece`), so the log is
//   held here; the server reads any event order, so Undo restores an earlier list instead of writing `undo` events.
// - A value handed in is sent back exactly as it came until the pupil changes something.
// - Every drawing move also has a keyboard pencil on the sheet, so nothing needs a pointer.

/** A point of the 1000 by 700 sheet. */
export type GeoPoint = readonly [number, number];

/** One event of a drawing sheet: a `stroke`, or a family's own (`segment`, `tick`, `axis`, `fill`, `place`, `piece`, `estimate`). */
export type GeoEvent = { seq: number; t: number; type: string; [field: string]: unknown };

/** An event before it is numbered. */
export type GeoEventInput = { type: string; [field: string]: unknown };

/** The canvas response the drawing families mark (`strata_python.maths._marks`). */
export type GeoResponse = {
  kind: "canvas";
  version: 1;
  events: GeoEvent[];
  inputs?: Record<string, number | string>;
};

export const INK_HEX: Record<string, string> = {
  red: "#d92d20",
  blue: "#1f5fbf",
  green: "#1f8a4c",
  yellow: "#f2c200",
  brown: "#8a5a2b",
  black: "#1b1b1f",
  pink: "#e5589b",
  violet: "#7a3fc4",
};
/** Paper is white in both schemes, so what is printed on it has fixed colours, as on a pen canvas. */
export const PRINT = INK_HEX.black!;

export const distance = (a: GeoPoint, b: GeoPoint) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const round1 = (n: number) => Math.round(n * 10) / 10;
export const svgPoints = (points: readonly GeoPoint[]) => points.map((p) => p.join(",")).join(" ");

export function middle(points: readonly GeoPoint[]): GeoPoint {
  return [points.reduce((n, p) => n + p[0], 0) / points.length, points.reduce((n, p) => n + p[1], 0) / points.length];
}

/** Where `p` falls along the segment a to b (0 to 1 inside it) and how far from its line. */
export function project(p: GeoPoint, a: GeoPoint, b: GeoPoint): { t: number; at: GeoPoint; away: number } {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1);
  const at: GeoPoint = [a[0] + t * dx, a[1] + t * dy];
  return { t, at, away: distance(p, at) };
}

/** The line of a recorded stroke: its points carry times and pressure too. */
export const strokePath = (points: readonly (readonly number[])[]): GeoPoint[] => points.map((p) => [p[0]!, p[1]!]);

/** A stroke event: the path clamped to the sheet, with a time on each point. */
export function strokeEvent(path: readonly GeoPoint[], ink: string, pointer: string) {
  const step = Math.max(1, Math.ceil(path.length / 300));
  return {
    type: "stroke",
    pointer: pointer === "pen" || pointer === "touch" ? pointer : "mouse",
    ink,
    points: path
      .filter((_, i) => i % step === 0 || i === path.length - 1)
      .map(([x, y], i) => [round1(Math.max(0, Math.min(1000, x))), round1(Math.max(0, Math.min(700, y))), i * 16, 0.5]),
  };
}

/** The server refuses more events than this. */
const MAX_EVENTS = 2000;

/** A response held here, or handed in, with Undo. */
export function useGeoState<R>(
  value: R | undefined,
  initial: () => R,
  onChange?: (next: R) => void,
  /** What Undo leaves as it is now. */
  keep?: (before: R, now: R) => R,
) {
  const [own, setOwn] = React.useState<R>(() => value ?? initial());
  const [past, setPast] = React.useState<readonly R[]>([]);
  const latest = React.useRef(own);
  latest.current = own;
  /** Takes on an answer from outside: nothing is reported, and Undo cannot reach behind it. */
  const reset = (next: R) => {
    latest.current = next;
    setOwn(next);
    setPast([]);
  };
  const adopted = useAdopt(value, reset);
  const show = (next: R) => {
    latest.current = next;
    setOwn(next);
    adopted(next);
    onChange?.(next);
  };
  return {
    state: own,
    /** The state now, for handlers that run faster than renders. */
    now: () => latest.current,
    set: (next: R, undoable = true) => {
      // Read now: the updater runs after `show` has moved on.
      const before = latest.current;
      if (undoable) setPast((p) => [...p.slice(-60), before]);
      show(next);
    },
    reset,
    canUndo: past.length > 0,
    undo: () => {
      const before = past.at(-1);
      if (before === undefined) return;
      setPast(past.slice(0, -1));
      show(keep ? keep(before, latest.current) : before);
    },
  };
}

/** The log of a drawing sheet and the boxes beside it. */
export function useGeoLog(value: GeoResponse | undefined, onChange?: (next: GeoResponse) => void) {
  const empty = (): GeoResponse => ({ kind: "canvas", version: 1, events: [], inputs: {} });
  // Boxes are typed outside the drawing's history, so Undo leaves them.
  const held = useGeoState(value, empty, onChange, (before, now) => ({ ...before, inputs: now.inputs }));
  const [cleared, setCleared] = React.useState(0);
  const started = React.useRef(Date.now());
  const events = held.state.events;
  const stamp = (list: GeoEvent[], added: GeoEventInput[]): GeoEvent[] => {
    let seq = list.reduce((n, e) => Math.max(n, e.seq), 0);
    return [...list, ...added.map((e) => ({ ...e, seq: ++seq, t: Date.now() - started.current }))];
  };
  return {
    ...held,
    events,
    /** How often Start again has been pressed, so a sheet drops a line it had half begun. */
    cleared,
    /** Said when no more can be drawn. */
    full: events.length >= MAX_EVENTS ? "The sheet is full. Use Undo or Start again." : undefined,
    inputs: held.state.inputs ?? {},
    of: (type: string) => events.filter((e) => e.type === type),
    /** Adds events, after taking away those `drop` picks. */
    add: (added: GeoEventInput | GeoEventInput[], drop?: (e: GeoEvent) => boolean, undoable?: boolean) => {
      const now = held.now();
      const kept = drop ? now.events.filter((e) => !drop(e)) : now.events;
      const next = stamp(kept, Array.isArray(added) ? added : [added]).slice(0, MAX_EVENTS);
      held.set({ ...now, events: next }, undoable);
    },
    remove: (drop: (e: GeoEvent) => boolean) => {
      const now = held.now();
      held.set({ ...now, events: now.events.filter((e) => !drop(e)) });
    },
    /** Locked estimates stay: the server never lets them go either. */
    clear: () => {
      const now = held.now();
      held.set({ ...now, events: now.events.filter((e) => e.type === "estimate") });
      setCleared((n) => n + 1);
    },
    /** `asText` keeps digits as typed, for a box that may hold words or a number with its unit. */
    setInput: (id: string, text: string, asText?: boolean) => {
      const now = held.now();
      const inputs = { ...now.inputs };
      if (text === "") delete inputs[id];
      else inputs[id] = !asText && String(Number(text)) === text ? Number(text) : text;
      held.set({ ...now, inputs }, false);
    },
  };
}

/** A small box to write a number (or a number sentence) in. */
export function AnswerBox({
  label,
  value,
  onChange,
  disabled,
  wrong,
  wide,
}: {
  label: string;
  value: unknown;
  onChange: (text: string) => void;
  disabled?: boolean;
  wrong?: boolean;
  wide?: boolean;
}) {
  return (
    <label className="flex items-center gap-2 type-label">
      {label}
      <Input
        aria-label={label}
        aria-invalid={wrong || undefined}
        inputMode={wide ? "text" : "decimal"}
        autoComplete="off"
        className={wide ? "w-56" : "w-24"}
        maxLength={wide ? 100 : 12}
        disabled={disabled}
        value={value === undefined || value === null ? "" : String(value)}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

/** How far a press may move and still be a tap, in sheet units. */
const TAP = 12;
const PEN_NEAR_MS = 2000;

/** A held thing's moves; a cancelled one (a second finger, the board locking) must change nothing. */
export type Drag = (at: GeoPoint, done: boolean, cancelled?: boolean) => void;

/** Props of `Sheet`. */
export type SheetProps = {
  label: string;
  /** Without these the sheet is only looked at. */
  onLine?: (path: GeoPoint[], pointer: string) => void;
  onTap?: (at: GeoPoint, pointer: string) => void;
  /** Takes over a press that starts on something held; return handlers, or null to draw. */
  grab?: (at: GeoPoint, target: Element) => Drag | null;
  /** Changes when a half-drawn line should be dropped. */
  epoch?: number;
  /** Two fingers turned by this many degrees. */
  onTwist?: (degrees: number) => void;
  disabled?: boolean;
  /** The keyboard pencil's step, and where it starts. */
  step?: number;
  start?: GeoPoint;
  /** Never drawn narrower than this many CSS px; a narrower screen pages it sideways. */
  minWidth?: number;
  view?: readonly [number, number, number, number];
  ink?: string;
  children: React.ReactNode;
  /** HTML laid over the paper, placed in percentages of it. */
  overlay?: React.ReactNode;
};

/**
 * The paper: an SVG in scene units that reports lines and taps. Arrows move the keyboard pencil (Shift for a quarter
 * step), Space puts it down and lifts it (a line), Enter taps.
 */
export function Sheet({
  label,
  onLine,
  onTap,
  grab,
  onTwist,
  epoch,
  disabled,
  step = 20,
  start = [500, 350],
  minWidth,
  view = [0, 0, 1000, 700],
  ink = PRINT,
  children,
  overlay,
}: SheetProps) {
  const press = React.useRef<{
    id: number;
    path: GeoPoint[];
    drag: Drag | null;
    moved: boolean;
  } | null>(null);
  const fingers = React.useRef(new Map<number, GeoPoint>());
  const twisting = React.useRef(false);
  const screenX = React.useRef(new Map<number, number>());
  const penAt = React.useRef(-Infinity);
  const [live, setLive] = React.useState<GeoPoint[] | null>(null);
  const [cursor, setCursor] = React.useState<GeoPoint>(start);
  const [down, setDown] = React.useState<GeoPoint | null>(null);
  const [focused, setFocused] = React.useState(false);
  const active = !disabled && !!(onLine || onTap || grab);
  const drop = () => {
    const p = press.current;
    press.current = null;
    setLive(null);
    p?.drag?.(p.path.at(-1)!, true, true);
  };
  React.useEffect(() => {
    if (active) return;
    drop();
    setDown(null);
  }, [active]);
  React.useEffect(() => setDown(null), [epoch]);

  const at = (e: React.PointerEvent<SVGSVGElement>): GeoPoint => {
    const box = e.currentTarget.getBoundingClientRect();
    const k = box.width ? view[2] / box.width : 1;
    return [view[0] + (e.clientX - box.left) * k, view[1] + (e.clientY - box.top) * k];
  };
  const angle = () => {
    const [a, b] = [...fingers.current.values()];
    return a && b ? (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI : 0;
  };
  const end = (e: React.PointerEvent<SVGSVGElement>, cancelled: boolean) => {
    fingers.current.delete(e.pointerId);
    screenX.current.delete(e.pointerId);
    if (!fingers.current.size) twisting.current = false;
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    press.current = null;
    setLive(null);
    const here = at(e);
    const off = cancelled || !active;
    if (p.drag) return p.drag(off ? p.path.at(-1)! : here, true, off);
    if (off) return;
    if (p.moved) onLine?.([...p.path, here], e.pointerType);
    else onTap?.(here, e.pointerType);
  };

  const svg = (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the keyboard pencil.
    <svg
      viewBox={view.join(" ")}
      role="group"
      aria-label={active ? `${label}: arrows move the pencil, Space draws a line, Enter taps` : label}
      tabIndex={active ? 0 : undefined}
      className={cn(
        "block w-full rounded-surface border border-border select-none focus-visible:outline-2 focus-visible:outline-ring",
        active && "touch-none",
      )}
      style={{ aspectRatio: `${view[2]} / ${view[3]}` }}
      onPointerDown={(e) => {
        if (!active || e.button > 0) return;
        if (e.pointerType === "pen") penAt.current = e.timeStamp;
        else if (e.pointerType === "touch" && e.timeStamp - penAt.current < PEN_NEAR_MS) return;
        const here = at(e);
        if (e.pointerType === "touch") {
          fingers.current.set(e.pointerId, here);
          screenX.current.set(e.pointerId, e.clientX);
          if (fingers.current.size === 2) {
            // The first finger was not drawing after all.
            drop();
            twisting.current = true;
            return;
          }
        }
        if (press.current || twisting.current) return;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        const drag = grab?.(here, e.target as Element) ?? null;
        press.current = { id: e.pointerId, path: [here], drag, moved: false };
      }}
      onPointerMove={(e) => {
        if (e.pointerType === "pen") penAt.current = e.timeStamp;
        if (twisting.current && fingers.current.has(e.pointerId)) {
          const before = angle();
          // The sheet takes every touch, so two fingers are also how a wide one is slid across.
          const pager = e.currentTarget.closest("[data-pager]");
          if (pager) pager.scrollLeft -= (e.clientX - screenX.current.get(e.pointerId)!) / 2;
          screenX.current.set(e.pointerId, e.clientX);
          fingers.current.set(e.pointerId, at(e));
          onTwist?.(((angle() - before + 540) % 360) - 180);
          return;
        }
        const p = press.current;
        if (!active || !p || p.id !== e.pointerId) return;
        const here = at(e);
        p.path.push(here);
        if (distance(p.path[0]!, here) >= TAP) p.moved = true;
        if (p.drag) p.drag(here, false);
        else if (p.moved && onLine) setLive([...p.path]);
      }}
      onPointerUp={(e) => end(e, false)}
      onPointerCancel={(e) => end(e, true)}
      onFocus={(e) => setFocused(e.target === e.currentTarget && e.currentTarget.matches(":focus-visible"))}
      onBlur={() => setFocused(false)}
      onKeyDown={(e) => {
        if (!active || e.target !== e.currentTarget) return;
        const k = e.shiftKey ? step / 4 : step;
        const move = { ArrowLeft: [-k, 0], ArrowRight: [k, 0], ArrowUp: [0, -k], ArrowDown: [0, k] }[e.key];
        if (move) {
          e.preventDefault();
          setFocused(true);
          setCursor(([x, y]) => [
            Math.max(view[0], Math.min(view[0] + view[2], x + move[0]!)),
            Math.max(view[1], Math.min(view[1] + view[3], y + move[1]!)),
          ]);
        } else if (e.key === " " && onLine) {
          e.preventDefault();
          if (!down) setDown(cursor);
          else {
            setDown(null);
            if (distance(down, cursor) >= 1) onLine([down, cursor], "mouse");
          }
        } else if (e.key === "Enter") {
          e.preventDefault();
          onTap?.(cursor, "mouse");
        } else if (e.key === "Escape") setDown(null);
      }}
    >
      <rect x={view[0]} y={view[1]} width={view[2]} height={view[3]} fill="#fff" />
      {children}
      {live && (
        <polyline
          data-live-stroke
          points={svgPoints(live)}
          fill="none"
          stroke={ink}
          strokeWidth={6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {down && <line x1={down[0]} y1={down[1]} x2={cursor[0]} y2={cursor[1]} stroke={ink} strokeWidth={4} />}
      {focused && active && (
        <circle data-cursor cx={cursor[0]} cy={cursor[1]} r={10} fill="none" stroke="#1f5fbf" strokeWidth={4} />
      )}
    </svg>
  );
  if (!minWidth && !overlay) return svg;
  return (
    <div data-pager className="max-w-full overflow-x-auto">
      <div className="relative" style={{ minWidth }}>
        {svg}
        {overlay}
      </div>
    </div>
  );
}

/** Props of `GeoFrame`. */
export type GeoFrameProps = {
  prompt: string;
  verdict?: ExerciseVerdict | null;
  disabled?: boolean;
  onSubmit?: () => void;
  canSubmit?: boolean;
  submitLabel?: string;
  onUndo?: () => void;
  canUndo?: boolean;
  onClear?: () => void;
  onRemove?: () => void;
  removeLabel?: string;
  tools?: React.ReactNode;
  /** A sentence about the last move, such as why a line was not taken. */
  hint?: string;
  className?: string;
  children: React.ReactNode;
};

/** The question, the board, its tools and the server's sentence about the answer. */
export function GeoFrame({
  prompt,
  verdict,
  disabled,
  onSubmit,
  canSubmit = true,
  submitLabel = "Check",
  onUndo,
  canUndo,
  onClear,
  onRemove,
  removeLabel = "Remove",
  tools,
  hint,
  className,
  children,
}: GeoFrameProps) {
  const say = useOwnedSay();
  const unjudged = isUnjudged(verdict) || verdict?.reason === "empty";
  const sentence = verdict ? verdictSentence(verdict) : "";
  React.useEffect(() => {
    if (hint) say(hint);
  }, [hint]);
  const locked = disabled || !!verdict?.correct || isUnjudged(verdict);
  return (
    <div className={cn("mx-auto flex w-full max-w-4xl flex-col gap-3", className)}>
      <div className="flex items-center gap-2">
        <SayAgain text={prompt} />
        <p className="type-heading">{prompt}</p>
      </div>
      {children}
      {!locked && (
        <div className="flex flex-wrap items-center justify-center gap-3">
          {tools}
          {onRemove && (
            <Button variant="outline" onPress={onRemove}>
              <Trash2 aria-hidden />
              {removeLabel}
            </Button>
          )}
          {onUndo && (
            <Button variant="outline" disabled={!canUndo} onPress={onUndo}>
              <Undo2 aria-hidden />
              Undo
            </Button>
          )}
          {onClear && (
            <Button variant="outline" onPress={onClear}>
              <RotateCcw aria-hidden />
              Start again
            </Button>
          )}
          {onSubmit && (
            <Button variant="default" size="lg" disabled={!canSubmit} onPress={onSubmit}>
              <Check aria-hidden />
              {submitLabel}
            </Button>
          )}
        </div>
      )}
      {hint && !locked && (
        <p role="status" className="type-body-sm text-center">
          {hint}
        </p>
      )}
      {verdict && (
        <Alert tone={verdict.correct ? "success" : unjudged ? "info" : "danger"} announce className="enter-moment">
          {sentence}
        </Alert>
      )}
    </div>
  );
}

/** The ids the server points at. */
export const marked = (verdict: ExerciseVerdict | null | undefined) =>
  new Set((verdict && !isUnjudged(verdict) ? verdict.highlight : undefined) ?? []);
