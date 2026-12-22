import * as React from "react";
import { cn } from "../lib/utils";
import { TAP_SLOP_PX } from "../lib/gesture";
import { numberWord } from "../lib/number-words";
import { Button } from "./button";
import { CheckRow, DigitBox, statusClass, useBoardValue, type ItemStatus } from "./rule-parts";
import type { ExerciseVerdict } from "./exercise-board";
import { Connectors, gestureBoxes, LiveStroke, useStroke } from "./use-stroke";

// Mark, label, colour, hop along and join to points on number lines (`strata.maths.number_line_marking@1`). The server
// owns generation and checking (`strata_python.maths.number_line_marking`); this draws, snaps and reports. Shaped
// that way because:
// - `NumberLine` was considered and left alone: it is a static straight picture (`role="img"`), and input needs
//   snapping, four line shapes and several lines. It stays the picture to use when nothing is tapped.
// - A pointer is snapped to the nearest tick by geometry on the whole surface, not by a button per tick: 31 ticks on a
//   360px screen are 11px apart, far under a 48px target, so a magnifier shows the number under the finger and the
//   choice is made when it lifts. The buttons stay for the keyboard and screen readers (arrows move, Enter chooses).
// - One pure reducer (`applyNumberLineEvent`) makes the response, and the component only ever changes it through that,
//   so replaying the recorded events gives the submitted response exactly (the spec's acceptance check).
// - A touch is ignored while a pen is down on any line (a palm). No cue of right or wrong before the server says so.
// - Gestures: swipe to colour every tick passed, draw an arc to hop (its ends snap), drag from a card to join it (the
//   line stays drawn). Tapping does each of them too, and is the keyboard's way.
// - After a wrong mark the right lines and cards are kept; when the app clears the verdict for another go, the wrong
//   ones are taken off (as recorded events). `verdict.demo` shows one correct item after a second miss.
// - Colour names are the round's data; they are drawn in theme status roles and also lettered, so no one needs to
//   see the difference between two hues.

/** Which kind of number-line question it is. */
export type NumberLineTask = "mark" | "label" | "colour" | "join-point" | "join-line" | "jumps" | "show";

/** How a line is drawn. */
export type NumberLineShape = "straight" | "vertical" | "zigzag" | "spiral";

/** One line of a number-line-marking stimulus. */
export type NumberLineSpec = {
  id: string;
  start: number;
  end: number;
  step: number;
  shape: NumberLineShape;
  labels: readonly number[];
  dots: readonly number[];
  spare?: boolean;
};

/** `strata.maths.number_line_marking@1` stimulus payload. */
export type NumberLineMarkingStimulus = {
  kind: "number_line_marking";
  task: NumberLineTask;
  instruction: string;
  lines: readonly NumberLineSpec[];
  palette?: readonly string[];
  cards?: readonly { id: string; label: string; pupil?: boolean }[];
  starts?: readonly number[];
  arcs?: readonly (readonly (readonly [number, number])[])[];
};

/** One correct item shown after a second miss (`verdict.demo`). */
export type NumberLineDemo = {
  line?: number;
  marks?: readonly number[];
  labels?: Readonly<Record<string, number>>;
  colours?: Readonly<Record<string, string>>;
  join?: NumberLineJoin;
  jumps?: readonly (readonly [number, number])[];
};

/** A card joined to a point (`value`) or a whole line (`line`). */
export type NumberLineJoin = { card: string; value?: number; line?: string };

/** The response `check()` reads: only the fields of the task. */
export type NumberLineMarkingResponse = {
  marks?: number[][];
  labels?: (number | null)[][];
  colours?: Record<string, string>[];
  joins?: NumberLineJoin[];
  results?: Record<string, number>;
  jumps?: [number, number][][];
};

/** One semantic action, in the shared pointer event record of the manipulatives spec. */
export type NumberLineEvent = {
  seq: number;
  t_ms: number;
  pointer: "touch" | "pen" | "mouse" | "key";
  action: "mark" | "unmark" | "colour" | "label" | "join" | "hop" | "undo" | "input" | "check";
  target?: { line?: number; value?: number; card?: string };
  item?: string;
};

/** Props of `NumberLineMarkingBoard`. */
export type NumberLineMarkingBoardProps = {
  stimulus: NumberLineMarkingStimulus;
  value?: NumberLineMarkingResponse;
  onChange?: (next: NumberLineMarkingResponse) => void;
  onSubmit?: (response: NumberLineMarkingResponse) => void;
  /** Called with each action, for the event log. */
  onEvent?: (event: NumberLineEvent) => void;
  verdict?: ExerciseVerdict | null;
  disabled?: boolean;
  label?: string;
  className?: string;
};

/** The empty response of a stimulus. */
export function emptyNumberLineResponse(stimulus: NumberLineMarkingStimulus): NumberLineMarkingResponse {
  const { lines } = stimulus;
  switch (stimulus.task) {
    case "mark":
      return { marks: lines.map(() => []) };
    case "label":
      return { labels: lines.map((l) => Array.from({ length: tickCount(l) + (l.spare ? 1 : 0) }, () => null)) };
    case "colour":
      return { colours: lines.map(() => ({})) };
    case "join-point":
    case "join-line":
      return { joins: [] };
    case "jumps":
      return { jumps: lines.map(() => []) };
    default:
      return {};
  }
}

/** The response after one event; unrelated or impossible events leave it as it was. */
export function applyNumberLineEvent(
  stimulus: NumberLineMarkingStimulus,
  response: NumberLineMarkingResponse,
  event: NumberLineEvent,
): NumberLineMarkingResponse {
  const { line, value, card } = event.target ?? {};
  const at = <T,>(list: readonly T[], i: number, next: T) => list.map((item, j) => (j === i ? next : item));
  switch (event.action) {
    case "mark":
    case "unmark": {
      const row = response.marks?.[line ?? -1];
      if (!row || value === undefined) return response;
      const without = row.filter((v) => v !== value);
      const next = event.action === "mark" ? [...without, value].sort((a, b) => a - b) : without;
      return { ...response, marks: at(response.marks!, line!, next) };
    }
    case "colour": {
      const row = response.colours?.[line ?? -1];
      if (!row || value === undefined || !event.item) return response;
      const next = { ...row };
      if (event.item === "eraser") delete next[String(value)];
      else next[String(value)] = event.item;
      return { ...response, colours: at(response.colours!, line!, next) };
    }
    case "label": {
      const row = response.labels?.[line ?? -1];
      const spec = stimulus.lines[line ?? -1];
      if (!row || !spec || value === undefined) return response;
      const i = (value - spec.start) / spec.step;
      if (!Number.isInteger(i) || i < 0 || i >= row.length) return response;
      const typed = event.item === undefined || event.item === "" ? null : Number(event.item);
      return { ...response, labels: at(response.labels!, line!, at(row, i, typed)) };
    }
    case "join": {
      if (!response.joins || !card) return response;
      const spec = line === undefined ? undefined : stimulus.lines[line];
      const join: NumberLineJoin | undefined =
        stimulus.task === "join-line"
          ? spec && { card, line: spec.id }
          : value === undefined
            ? undefined
            : { card, value };
      // No target takes the card's join off.
      if (!join && line === undefined && value === undefined)
        return { ...response, joins: response.joins.filter((j) => j.card !== card) };
      if (!join) return response;
      return { ...response, joins: [...response.joins.filter((j) => j.card !== card), join] };
    }
    case "input": {
      if (!card) return response;
      const results = { ...response.results };
      if (event.item) results[card] = Number(event.item);
      else delete results[card];
      return { ...response, results };
    }
    case "hop": {
      const row = response.jumps?.[line ?? -1];
      if (!row || value === undefined) return response;
      // A drawn arc names where it began; a tap hops on from the last landing.
      const from = event.item ? Number(event.item) : row.length ? row[row.length - 1]![1] : stimulus.starts?.[line!];
      if (from === undefined || from === value) return response;
      return { ...response, jumps: at(response.jumps!, line!, [...row, [from, value] as [number, number]]) };
    }
    case "undo": {
      const row = response.jumps?.[line ?? -1];
      if (!row) return response;
      return { ...response, jumps: at(response.jumps!, line!, row.slice(0, -1)) };
    }
    default:
      return response;
  }
}

/** The response that replaying `events` in `seq` order gives. */
export function replayNumberLineEvents(
  stimulus: NumberLineMarkingStimulus,
  events: readonly NumberLineEvent[],
): NumberLineMarkingResponse {
  return [...events]
    .sort((a, b) => a.seq - b.seq)
    .reduce((r, e) => applyNumberLineEvent(stimulus, r, e), emptyNumberLineResponse(stimulus));
}

const WIDTH = 360;
const HIT_PX = 22;
const SMALL_PX = 44;

function tickCount(line: NumberLineSpec): number {
  return Math.round((line.end - line.start) / line.step) + 1;
}

/** Where each tick sits, in view units (360 wide), and the drawing's height. */
export function numberLineLayout(line: NumberLineSpec): { height: number; points: [number, number][] } {
  const n = tickCount(line);
  const along = (i: number, from: number, to: number) => from + ((to - from) * i) / (n - 1);
  const index = Array.from({ length: n }, (_, i) => i);
  if (line.shape === "vertical") {
    const height = Math.max(240, (n - 1) * 30 + 60);
    return { height, points: index.map((i) => [WIDTH / 2, along(i, height - 30, 30)]) };
  }
  if (line.shape === "zigzag") return { height: 130, points: index.map((i) => [along(i, 20, 340), i % 2 ? 35 : 90]) };
  if (line.shape === "spiral") {
    // Equal distances along an Archimedean spiral, outwards from the centre.
    const turns = n > 15 ? 2.5 : 1.5;
    const samples = Array.from({ length: 601 }, (_, i) => {
      const t = i / 600;
      const radius = 45 + 110 * t;
      const angle = turns * 2 * Math.PI * t - Math.PI / 2;
      return [180 + radius * Math.cos(angle), 180 + radius * Math.sin(angle)] as [number, number];
    });
    const lengths = [0];
    for (let i = 1; i < samples.length; i++)
      lengths.push(
        lengths[i - 1]! + Math.hypot(samples[i]![0] - samples[i - 1]![0], samples[i]![1] - samples[i - 1]![1]),
      );
    const total = lengths[lengths.length - 1]!;
    return {
      height: 360,
      points: index.map((i) => samples[lengths.findIndex((l) => l >= along(i, 0, total) - 1e-6)]!),
    };
  }
  return { height: 100, points: index.map((i) => [along(i, 20, 340), 55]) };
}

// A label must not sit on its own line: below a straight one, beside an upright one, above the peaks of a zigzag and
// outwards from a spiral. A long line staggers every other one lower: two-figure numbers run together on a phone.
function labelAt(shape: NumberLineShape | undefined, x: number, y: number, low: boolean) {
  if (shape === "vertical") return { x: x + 14, y: y + 5, textAnchor: "start" as const };
  if (shape === "zigzag" && y < 60) return { x, y: y - 12, textAnchor: "middle" as const };
  if (shape === "spiral") {
    const away = 17 / (Math.hypot(x - 180, y - 180) || 1);
    return { x: x + (x - 180) * away, y: y + (y - 180) * away + 5, textAnchor: "middle" as const };
  }
  return { x, y: y + (low ? 34 : 22), textAnchor: "middle" as const };
}

/** The tick index under a point of the surface (view units), or `null` when none is within reach. */
export function snapToTick(points: readonly [number, number][], x: number, y: number, unitsPerPx = 1): number | null {
  let best = 0;
  let bestDistance = Infinity;
  let spacing = Infinity;
  points.forEach(([px, py], i) => {
    const d = Math.hypot(px - x, py - y);
    if (d < bestDistance) [best, bestDistance] = [i, d];
    if (i) spacing = Math.min(spacing, Math.hypot(px - points[i - 1]![0], py - points[i - 1]![1]));
  });
  return bestDistance <= Math.max(spacing / 2, HIT_PX * unitsPerPx) ? best : null;
}

function swatch(colour: string): string {
  return (
    { green: "fill-success", red: "fill-danger", blue: "fill-info", yellow: "fill-warning" }[colour] ?? "fill-primary"
  );
}

const say = (n: number) => numberWord(n) ?? String(n);

type Mark = { value: number; kind: "mark" | "colour" | "badge"; colour?: string; text?: string };

function LineSurface({
  line,
  index,
  marks,
  entered,
  arcs,
  interactive,
  disabled,
  status,
  selected,
  onCommit,
  onArc,
  pen,
  demo,
}: {
  line: NumberLineSpec;
  index: number;
  marks: readonly Mark[];
  entered: Readonly<Record<number, number>>;
  arcs: readonly (readonly [number, number])[];
  interactive: boolean;
  disabled: boolean;
  status: ItemStatus;
  selected: number | null;
  onCommit: (value: number, pointer: NumberLineEvent["pointer"], swiping: boolean) => void;
  /** Given for a jumping line: an arc drawn from one tick to another. */
  onArc?: (from: number, to: number, pointer: NumberLineEvent["pointer"]) => void;
  /** Shared by every line: a pen is down somewhere. */
  pen: React.RefObject<boolean>;
  demo?: NumberLineDemo;
}) {
  const { height, points } = numberLineLayout(line);
  const ticks = points.map((_, i) => line.start + i * line.step);
  const [focus, setFocus] = React.useState(0);
  const [pressed, setPressed] = React.useState<number | null>(null);
  const [magnify, setMagnify] = React.useState(false);
  const [arc, setArc] = React.useState<[number, number][] | null>(null);
  const drawing = React.useRef<{ from: number | null; points: [number, number][] } | null>(null);
  const last = React.useRef<number | null>(null);
  const buttons = React.useRef<(HTMLButtonElement | null)[]>([]);
  const at = (value: number) => points[Math.round((value - line.start) / line.step)]!;

  const locate = (e: React.PointerEvent): number | null => {
    const rect = e.currentTarget.getBoundingClientRect();
    const scale = rect.width ? WIDTH / rect.width : 1;
    const spacing = points.length > 1 ? Math.hypot(points[1]![0] - points[0]![0], points[1]![1] - points[0]![1]) : 100;
    setMagnify(spacing / scale < SMALL_PX);
    return snapToTick(points, (e.clientX - rect.left) * scale, (e.clientY - rect.top) * scale, scale);
  };
  const kind = (e: React.PointerEvent): NumberLineEvent["pointer"] =>
    e.pointerType === "pen" || e.pointerType === "touch" ? e.pointerType : "mouse";
  const palm = (e: React.PointerEvent) => pen.current && e.pointerType === "touch";
  const view = (e: React.PointerEvent): [number, number] => {
    const rect = e.currentTarget.getBoundingClientRect();
    const scale = rect.width ? WIDTH / rect.width : 1;
    return [(e.clientX - rect.left) * scale, (e.clientY - rect.top) * scale];
  };
  /** The stroke drawn so far, if it has gone further than a tap. */
  const drawn = () => {
    const p = drawing.current?.points;
    if (!p?.length) return null;
    const [x, y] = p[0]!;
    return p.some(([a, b]) => Math.hypot(a - x, b - y) > TAP_SLOP_PX * 2) ? p : null;
  };
  const live = interactive && !disabled;

  const step = (from: number, delta: number) => {
    const next = Math.min(ticks.length - 1, Math.max(0, from + delta));
    setFocus(next);
    buttons.current[next]?.focus();
  };

  return (
    <div
      role="group"
      aria-label={`Line ${index + 1}, ${say(line.start)} to ${say(line.end)}${status ? `, ${status}` : ""}`}
      data-gesture={`line:${index}`}
      data-line={index}
      data-shape={line.shape}
      className={cn(
        "relative mx-auto w-full max-w-2xl touch-none select-none rounded-surface border border-border",
        line.shape === "vertical" && "max-w-xs",
        line.shape === "spiral" && "max-w-md",
        statusClass(status),
      )}
      onPointerDown={(e) => {
        if (!live || palm(e)) return;
        if (e.pointerType === "pen") pen.current = true;
        const i = locate(e);
        setPressed(i);
        last.current = i;
        if (onArc) {
          drawing.current = { from: i === null ? null : ticks[i]!, points: [view(e)] };
          e.currentTarget.setPointerCapture?.(e.pointerId);
        }
      }}
      onPointerMove={(e) => {
        if (!live || palm(e)) return;
        if (drawing.current) {
          drawing.current.points.push(view(e));
          const p = drawn();
          if (p) setArc([...p]);
        }
        if (last.current === null) return;
        const i = locate(e);
        setPressed(i);
        // A swipe colours each tick it passes; other tasks choose only on lift.
        if (i !== null && i !== last.current) {
          // A fast swipe skips ticks between two events: every one in between was passed over.
          const by = Math.sign(i - last.current);
          for (let k = last.current; ; k += by) {
            onCommit(ticks[k]!, kind(e), true);
            if (k === i) break;
          }
          last.current = i;
        }
      }}
      onPointerUp={(e) => {
        if (!live || palm(e)) return;
        const i = locate(e);
        if (e.pointerType === "pen") pen.current = false;
        setPressed(null);
        last.current = null;
        const stroke = drawn();
        const from = drawing.current?.from ?? null;
        drawing.current = null;
        setArc(null);
        if (stroke && onArc) {
          if (from !== null && i !== null && from !== ticks[i]) onArc(from, ticks[i]!, kind(e));
          return;
        }
        if (i !== null) onCommit(ticks[i]!, kind(e), false);
      }}
      onPointerCancel={() => {
        pen.current = false;
        last.current = null;
        drawing.current = null;
        setArc(null);
        setPressed(null);
      }}
    >
      <svg viewBox={`0 0 ${WIDTH} ${height}`} aria-hidden className="block w-full">
        <polyline
          points={points.map((p) => p.join(",")).join(" ")}
          className="fill-none stroke-foreground"
          strokeWidth={3}
          strokeLinejoin="round"
        />
        {arcs.map(([from, to], i) => {
          const [x1, y1] = at(from);
          const [x2, y2] = at(to);
          return (
            <path
              key={i}
              data-arc={`${from}-${to}`}
              d={`M${x1} ${y1} Q${(x1 + x2) / 2} ${(y1 + y2) / 2 - 45} ${x2} ${y2}`}
              pathLength={1}
              className="draw-on fill-none stroke-primary"
              strokeWidth={3}
            />
          );
        })}
        {arc && (
          <polyline
            data-live-arc
            points={arc.map((p) => p.join(",")).join(" ")}
            className="fill-none stroke-primary"
            strokeWidth={3}
          />
        )}
        {demo?.jumps?.map(([from, to], i) => {
          const [x1, y1] = at(from);
          const [x2, y2] = at(to);
          return (
            <path
              key={`demo-${i}`}
              data-demo-arc={`${from}-${to}`}
              d={`M${x1} ${y1} Q${(x1 + x2) / 2} ${(y1 + y2) / 2 - 45} ${x2} ${y2}`}
              pathLength={1}
              style={{ animationDelay: `${i * 0.5}s` }}
              className="draw-on fill-none stroke-ring"
              strokeWidth={4}
            />
          );
        })}
        {[
          ...(demo?.marks ?? []).map((v) => [v, ""] as const),
          ...Object.entries(demo?.labels ?? {}).map(([v, t]) => [Number(v), String(t)] as const),
          ...Object.entries(demo?.colours ?? {}).map(([v, t]) => [Number(v), t] as const),
        ].map(([value, text], i) => {
          const [x, y] = at(value);
          return (
            <g
              key={`demo-${value}`}
              data-demo={value}
              className="appear origin-center [transform-box:fill-box]"
              style={{ animationDelay: `${i * 0.4}s` }}
            >
              <circle cx={x} cy={y} r={11} className="fill-none stroke-ring" strokeWidth={3} />
              {text && (
                <text x={x} y={y - 16} textAnchor="middle" fontSize={11} className="fill-foreground">
                  {text}
                </text>
              )}
            </g>
          );
        })}
        {ticks.map((value, i) => {
          const [x, y] = points[i]!;
          const printed = line.labels.includes(value);
          return (
            <g key={value}>
              <circle cx={x} cy={y} r={line.dots.includes(value) ? 6 : 3} className="fill-foreground" />
              {(printed || entered[value] !== undefined) && (
                <text
                  {...labelAt(line.shape, x, y, points.length > 21 && i % 2 === 1)}
                  fontSize={points.length > 21 ? 10 : 14}
                  className={printed ? "fill-foreground" : "fill-primary"}
                >
                  {printed ? value : entered[value]}
                </text>
              )}
              {selected === value && (
                <circle cx={x} cy={y} r={10} className="fill-none stroke-primary" strokeWidth={2} />
              )}
            </g>
          );
        })}
        {marks.map((mark, i) => {
          const [x, y] = at(mark.value);
          return (
            <g key={i} data-mark={mark.value}>
              <circle
                cx={x}
                cy={mark.kind === "badge" ? y - 16 : y}
                r={mark.kind === "badge" ? 9 : 8}
                className={mark.colour ? swatch(mark.colour) : "fill-primary"}
              />
              {(mark.colour || mark.text) && (
                <text
                  x={x}
                  y={(mark.kind === "badge" ? y - 16 : y) + 4}
                  textAnchor="middle"
                  fontSize={11}
                  className="fill-background"
                >
                  {mark.text ?? mark.colour![0]!.toUpperCase()}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {interactive &&
        ticks.map((value, i) => {
          const [x, y] = points[i]!;
          const colour = marks.find((m) => m.value === value && m.kind === "colour")?.colour;
          const marked = marks.some((m) => m.value === value && m.kind === "mark");
          return (
            <button
              key={value}
              ref={(el) => {
                buttons.current[i] = el;
              }}
              type="button"
              data-gesture={`tick:${index}:${value}`}
              disabled={disabled}
              tabIndex={i === focus ? 0 : -1}
              aria-label={`Line ${index + 1}, number ${say(value)}${marked ? ", marked" : ""}${colour ? `, ${colour}` : ""}`}
              className="pointer-events-none absolute size-6 -translate-x-1/2 -translate-y-1/2 rounded-pill opacity-0 focus-visible:opacity-100"
              style={{ left: `${(x / WIDTH) * 100}%`, top: `${(y / height) * 100}%` }}
              onFocus={() => setFocus(i)}
              onKeyDown={(e) => {
                const delta = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, Home: -99, End: 99 }[e.key];
                if (delta === undefined) return;
                e.preventDefault();
                step(i, delta);
              }}
              onClick={() => onCommit(value, "key", false)}
            />
          );
        })}
      {magnify && pressed !== null && (
        <output
          aria-live="polite"
          data-magnifier
          className="pointer-events-none absolute -top-10 -translate-x-1/2 rounded-control border border-border bg-card px-3 py-1 type-title"
          style={{ left: `${(points[pressed]![0] / WIDTH) * 100}%` }}
        >
          {ticks[pressed]}
        </output>
      )}
    </div>
  );
}

function Question({
  stimulus,
  value,
  onChange,
  onSubmit,
  onEvent,
  verdict = null,
  disabled = false,
  label,
  className,
}: NumberLineMarkingBoardProps) {
  const { task, lines } = stimulus;
  const [response, setResponse] = useBoardValue(value, () => emptyNumberLineResponse(stimulus), onChange);
  const latest = React.useRef(response);
  latest.current = response;
  const [tool, setTool] = React.useState(stimulus.palette?.[0] ?? "eraser");
  const [card, setCard] = React.useState<string | null>(null);
  const [selected, setSelected] = React.useState<{ line: number; value: number } | null>(null);
  const seq = React.useRef(0);
  const started = React.useRef<number | null>(null);
  React.useEffect(() => {
    started.current ??= performance.now();
  }, []);
  const off = disabled || !!verdict;
  const statuses = verdict?.item_statuses;
  const joining = task === "join-point" || task === "join-line";
  const pen = React.useRef(false);

  const act = (
    action: NumberLineEvent["action"],
    pointer: NumberLineEvent["pointer"],
    target?: NumberLineEvent["target"],
    item?: string,
  ) => {
    const event: NumberLineEvent = {
      seq: ++seq.current,
      t_ms: Math.max(0, Math.round(performance.now() - (started.current ?? performance.now()))),
      pointer,
      action,
      ...(target ? { target } : {}),
      ...(item === undefined ? {} : { item }),
    };
    const next = applyNumberLineEvent(stimulus, latest.current, event);
    onEvent?.(event);
    if (next !== latest.current) {
      latest.current = next;
      setResponse(next);
    }
  };

  const commit = (line: number, v: number, pointer: NumberLineEvent["pointer"], swiping: boolean) => {
    const target = { line, value: v };
    if (task === "colour") {
      if (latest.current.colours?.[line]?.[String(v)] !== (tool === "eraser" ? undefined : tool))
        act("colour", pointer, target, tool);
      return;
    }
    if (swiping) return;
    if (task === "mark") act(latest.current.marks?.[line]?.includes(v) ? "unmark" : "mark", pointer, target);
    else if (task === "label") {
      if (!lines[line]!.labels.includes(v)) setSelected(target);
    } else if (joining && card) {
      act("join", pointer, { ...target, card });
      setCard(null);
    } else if (task === "jumps") act("hop", pointer, target);
  };

  // A drag from a card to a point or a line joins them.
  const cardDrag = useStroke((path, pointer, surface) => {
    const boxes = gestureBoxes(surface);
    const inBox = (b: (typeof boxes)[number], [x, y]: readonly [number, number]) =>
      x >= b.left && x <= b.right && y >= b.top && y <= b.bottom;
    const from = boxes.find((b) => b.id.startsWith("card:") && inBox(b, path[0]!));
    const to = boxes.find((b) => b.id.startsWith("line:") && inBox(b, path[path.length - 1]!));
    if (!from || !to) return;
    const line = Number(to.id.slice(5));
    const scale = to.right > to.left ? WIDTH / (to.right - to.left) : 1;
    const [x, y] = path[path.length - 1]!;
    const i = snapToTick(numberLineLayout(lines[line]!).points, (x - to.left) * scale, (y - to.top) * scale, scale);
    if (task === "join-point" && i === null) return;
    act("join", pointer, { card: from.id.slice(5), line, value: lines[line]!.start + (i ?? 0) * lines[line]!.step });
    setCard(null);
  }, off || !joining);

  // Another go after a wrong mark: what was right stays, what was wrong comes off.
  const marked = React.useRef<ExerciseVerdict | null>(null);
  React.useEffect(() => {
    if (verdict) {
      marked.current = verdict;
      return;
    }
    const wrong = marked.current?.correct === false ? (marked.current.item_statuses ?? []) : [];
    marked.current = null;
    wrong.forEach((status, n) => {
      if (status !== "wrong") return;
      const now = latest.current;
      if (joining) {
        const card = stimulus.cards?.[n]?.id;
        if (card) act("join", "key", { card });
      } else if (task === "mark") now.marks?.[n]?.forEach((v) => act("unmark", "key", { line: n, value: v }));
      else if (task === "colour")
        Object.keys(now.colours?.[n] ?? {}).forEach((v) =>
          act("colour", "key", { line: n, value: Number(v) }, "eraser"),
        );
      else if (task === "label")
        now.labels?.[n]?.forEach((v, k) => {
          if (v !== null) act("label", "key", { line: n, value: lines[n]!.start + k * lines[n]!.step }, "");
        });
      else if (task === "jumps") now.jumps?.[n]?.forEach(() => act("undo", "key", { line: n }));
    });
    // Only the change of verdict matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verdict]);
  const demo = verdict && !verdict.correct ? (verdict.demo as NumberLineDemo | undefined) : undefined;
  const connectors = [...(response.joins ?? []), ...(demo?.join ? [demo.join] : [])].flatMap((j) => {
    const line =
      j.line !== undefined
        ? lines.findIndex((l) => l.id === j.line)
        : lines.findIndex(
            (l) =>
              j.value !== undefined && j.value >= l.start && j.value <= l.end && (j.value - l.start) % l.step === 0,
          );
    if (line < 0) return [];
    return [[`card:${j.card}`, j.line !== undefined ? `line:${line}` : `tick:${line}:${j.value}`] as const];
  });

  const marksFor = (i: number): Mark[] => {
    const out: Mark[] = [];
    for (const v of response.marks?.[i] ?? []) out.push({ value: v, kind: "mark" });
    for (const [v, colour] of Object.entries(response.colours?.[i] ?? {}))
      out.push({ value: Number(v), kind: "colour", colour });
    for (const join of response.joins ?? []) {
      const n = stimulus.cards?.findIndex((c) => c.id === join.card) ?? -1;
      if (task === "join-point" && join.value !== undefined && n >= 0)
        out.push({ value: join.value, kind: "badge", text: String.fromCharCode(65 + n) });
    }
    return out;
  };

  const enteredFor = (i: number) => {
    const out: Record<number, number> = {};
    response.labels?.[i]?.forEach((v, n) => {
      if (v !== null) out[lines[i]!.start + n * lines[i]!.step] = v;
    });
    return out;
  };

  const arcsFor = (i: number) => (task === "show" ? (stimulus.arcs?.[i] ?? []) : (response.jumps?.[i] ?? []));

  return (
    <div
      role="group"
      aria-label={label ?? stimulus.instruction}
      className={cn("relative grid gap-4", className)}
      {...(joining ? cardDrag.handlers : {})}
    >
      {task === "colour" && (
        <div role="group" aria-label="Colours" className="flex flex-wrap justify-center gap-2">
          {[...(stimulus.palette ?? []), "eraser"].map((colour) => (
            <Button
              key={colour}
              variant={tool === colour ? "secondary" : "outline"}
              size="lg"
              aria-pressed={tool === colour}
              disabled={off}
              onPress={() => setTool(colour)}
            >
              {colour}
            </Button>
          ))}
        </div>
      )}
      {joining && (
        <ul aria-label="Cards" className="flex flex-wrap justify-center gap-2">
          {(stimulus.cards ?? []).map((c, n) => {
            const join = response.joins?.find((j) => j.card === c.id);
            const where =
              join === undefined
                ? "not joined"
                : join.line !== undefined
                  ? `joined to line ${lines.findIndex((l) => l.id === join.line) + 1}`
                  : `joined to ${join.value}`;
            const status = statuses?.[n];
            return (
              <li key={c.id} className={cn("grid justify-items-center gap-1 rounded-control p-1", statusClass(status))}>
                <Button
                  variant={card === c.id ? "secondary" : "outline"}
                  size="lg"
                  aria-pressed={card === c.id}
                  aria-label={`Card ${String.fromCharCode(65 + n)}, ${c.label}, ${where}${status ? `, ${status}` : ""}`}
                  disabled={off}
                  data-gesture={`card:${c.id}`}
                  onPress={() => {
                    if (!cardDrag.dragged()) setCard(card === c.id ? null : c.id);
                  }}
                  className="h-(--control-h-touch) touch-none"
                >
                  <span aria-hidden>{`${String.fromCharCode(65 + n)}: ${c.label}`}</span>
                </Button>
                <span className="type-caption text-muted-foreground">{where}</span>
                {c.pupil && (
                  <DigitBox
                    label={`Your result for ${c.label}`}
                    value={response.results?.[c.id]}
                    disabled={off}
                    onValue={(v) => act("input", "key", { card: c.id }, v === null ? "" : String(v))}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
      {lines.map((line, i) => (
        <div key={line.id} className="grid gap-2">
          <LineSurface
            line={line}
            index={i}
            marks={marksFor(i)}
            entered={enteredFor(i)}
            arcs={arcsFor(i)}
            interactive={task !== "show"}
            disabled={off}
            status={joining ? undefined : statuses?.[i]}
            selected={selected?.line === i ? selected.value : null}
            pen={pen}
            demo={demo?.line === i ? demo : undefined}
            onArc={
              task === "jumps"
                ? (from, to, pointer) => act("hop", pointer, { line: i, value: to }, String(from))
                : undefined
            }
            onCommit={(v, pointer, swiping) => commit(i, v, pointer, swiping)}
          />
          {task === "label" && selected?.line === i && (
            <div className="flex justify-center">
              <DigitBox
                label={`Number for mark ${Math.round((selected.value - line.start) / line.step) + 1} on line ${i + 1}`}
                value={enteredFor(i)[selected.value]}
                disabled={off}
                onValue={(v) => act("label", "key", selected, v === null ? "" : String(v))}
              />
            </div>
          )}
          {task === "label" && line.spare && (
            <div className="flex justify-center">
              <Button
                variant="outline"
                disabled={off}
                onPress={() => setSelected({ line: i, value: line.end + line.step })}
              >
                {`Extra box after ${line.end}`}
              </Button>
            </div>
          )}
          {task === "jumps" && (
            <div className="flex justify-center">
              <Button
                variant="outline"
                size="lg"
                disabled={off || !response.jumps?.[i]?.length}
                onPress={() => act("undo", "key", { line: i })}
              >
                {`Undo jump on line ${i + 1}`}
              </Button>
            </div>
          )}
          {arcsFor(i).length > 0 && (
            <p className="sr-only">{`Jumps: ${arcsFor(i)
              .map(([a, b]) => `${a} to ${b}`)
              .join(", ")}`}</p>
          )}
        </div>
      ))}
      {joining && (
        <>
          <Connectors pairs={connectors} />
          <LiveStroke points={cardDrag.live} />
        </>
      )}
      {task !== "show" && (
        <CheckRow
          value={response}
          onSubmit={
            onSubmit &&
            ((sent: NumberLineMarkingResponse) => {
              act("check", "key");
              onSubmit(sent);
            })
          }
          disabled={off}
        />
      )}
    </div>
  );
}

/** Number lines to mark, label, colour, hop along or join cards to; reports a response and never judges it. */
export function NumberLineMarkingBoard(props: NumberLineMarkingBoardProps) {
  // Keyed by the question: the draft and what is picked up must not carry into the next one.
  return <Question key={JSON.stringify(props.stimulus)} {...props} />;
}
