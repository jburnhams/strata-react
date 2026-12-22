import * as React from "react";
import { Button as AriaButton } from "react-aria-components";
import { RotateCcw, Undo2 } from "lucide-react";
import { cn } from "../lib/utils";
import { Button } from "./button";
import { Field, Input } from "./field";
import { Money, moneyWords, type MoneyValue } from "./money";
import { DragGhost, dragReturn, type DragReturn } from "./drag-ghost";
import { sceneNodeArt, scenePatterns } from "./picture-scene-art";
import { Status } from "./status";
import { useAdopt } from "./use-draft";
import { usePickPlace } from "./use-pick-place";

// Counters, coins, cards and matchsticks put into places (the `manipulatives` MEP component, `strata_python.manipulatives`).
// It draws, lets the learner build an arrangement and reports it with the semantic event log; it never judges. Shaped that
// way because:
// - `PlaceBoard` was checked first: its pieces are distinct things in a pile with one place each. Here the tray is a
//   supply of identical kinds, a zone holds a count of them over a fixed preset, and sticks have positions. What is shared
//   is the gesture, so this is built on `usePickPlace` (tap then tap, or drag from the press; keyboard is the tap path).
// - With one kind in the tray, a tap on a zone adds one: picking it up first would be a step for nothing.
// - Preset things are drawn but are not controls; only what the learner added can be taken back (drag to the tray, pick up
//   then tap the tray, or Delete).
// - Each zone shows its things in rows of five so the count can be seen.
// - Matchstick places overlap (the strokes of V and X share space), so a tap goes to the stick place nearest the point
//   along its line, not the topmost box; each place is also a focusable SVG button (an SVG shape cannot be a React Aria
//   `Button`), so keyboard and screen reader use the same moves.
// - A pen down makes touches ignored (palm rejection); a second finger does nothing; `pointercancel` changes nothing.
// - What is dragged is drawn under the finger (`DragGhost`): something let go on no place flies home, and a thing the
//   learner added that is dragged out of every box is taken back.
// - A zone with `paint` is coloured, not filled: pick a paint in the tray, then tap (or drop it on) a thing. A zone
//   with `dot_strip` mirrors its count as a strip of dots.
// - `verdict` shows what failed, swelling the boxes it is about, but keeps the arrangement, so it can be fixed; only `disabled` or a right answer locks it.
// - `onChange` gives the whole response each time; events are capped at the last 500.

const MAX_EVENTS = 500;
const COINS: readonly number[] = [1, 2, 5, 10, 20, 50, 100, 200];
const SNAP_PX = 24;

/** One kind of thing in the tray. */
export type ManipulativeItem = { kind: string; value?: number; supply?: number | "unlimited"; colour?: string };
/** One place things go, with what is already there. */
export type ManipulativeZone = {
  id: string;
  preset?: Readonly<Record<string, number>>;
  locked?: boolean;
  capacity?: number;
  label?: string;
  /** Kinds its things may be coloured. */
  paint?: readonly string[];
  /** A strip of dots under it mirrors how many are in it. */
  dot_strip?: boolean;
};
/** One place a matchstick can lie, as a line in the board's own units. */
export type StickSlot = { id: string; x1: number; y1: number; x2: number; y2: number };
/** `strata.maths.manipulatives@1` stimulus payload. */
export type ManipulativesStimulus = {
  kind: "manipulatives";
  items: readonly ManipulativeItem[];
  zones: readonly ManipulativeZone[];
  inputs?: readonly string[];
  sticks?: { slots: readonly StickSlot[]; preset: readonly string[] };
};
/** One semantic thing the learner did. */
export type ManipulativeEvent = {
  seq: number;
  t_ms: number;
  pointer: "touch" | "pen" | "mouse" | "key";
  action: "pick" | "drop" | "remove" | "colour" | "input" | "undo" | "reset" | "check" | "cancel";
  target?: { zone?: string; stick?: string; input?: string };
  item?: string;
  from?: string;
  /** For `colour`, the kind that was painted over. */
  replaces?: string;
  value?: number | null;
  x: number;
  y: number;
};
/** The final arrangement, as `strata_python.manipulatives.grade` reads it. */
export type ManipulativesResponse = {
  zones: Record<string, Record<string, number>>;
  sticks: string[];
  inputs: Record<string, number>;
  events: ManipulativeEvent[];
};
/** What the app's check says, for feedback. */
export type ManipulativesVerdict = {
  correct: boolean;
  message?: string;
  rules?: readonly { passed: boolean; message?: string }[];
  statement?: string | null;
  /** The boxes a failing rule is about, to point at. */
  zones?: Readonly<Record<string, "correct" | "wrong" | undefined>>;
};
/** Props of `ManipulativesBoard`. */
export type ManipulativesBoardProps = {
  stimulus: ManipulativesStimulus;
  /** The arrangement shown, when the app holds it: a change the board did not report replaces what is on screen. */
  value?: ManipulativesResponse;
  /** An arrangement to start from (a review of a saved answer); read once, when the board appears. */
  defaultValue?: ManipulativesResponse;
  onChange?: (response: ManipulativesResponse) => void;
  onSubmit?: (response: ManipulativesResponse) => void;
  verdict?: ManipulativesVerdict | null;
  disabled?: boolean;
  /** The clock for event times, in ms; default `performance.now`. */
  now?: () => number;
  className?: string;
};

type Arrangement = { zones: Record<string, Record<string, number>>; sticks: string[]; inputs: Record<string, string> };

function initial(stimulus: ManipulativesStimulus, from?: ManipulativesResponse): Arrangement {
  return {
    zones: Object.fromEntries(stimulus.zones.map((z) => [z.id, { ...(from?.zones?.[z.id] ?? z.preset) }])),
    sticks: [...(from?.sticks ?? stimulus.sticks?.preset ?? [])],
    inputs: Object.fromEntries(Object.entries(from?.inputs ?? {}).map(([k, v]) => [k, String(v)])),
  };
}

/** What a kind is called: a coin by its value, else the kind's words. */
export function manipulativeName(item: ManipulativeItem): string {
  if (item.value !== undefined && COINS.includes(item.value)) return `${moneyWords(item.value as MoneyValue)} coin`;
  return item.kind.replaceAll("-", " ");
}

function Art({ item }: { item: ManipulativeItem }) {
  const prefix = React.useId().replace(/[^a-zA-Z0-9_-]/g, "");
  if (item.value !== undefined && COINS.includes(item.value)) {
    return <Money pence={item.value as MoneyValue} />;
  }
  const node = {
    id: "n",
    type: "object" as const,
    at: [0, 0] as const,
    size: 80,
    props: { kind: item.kind.split("-")[0], colour: item.colour },
  };
  return (
    <svg viewBox="-45 -45 90 90" aria-hidden className="block size-full">
      {scenePatterns(prefix)}
      {sceneNodeArt({ nodes: [node] }, node, prefix)}
    </svg>
  );
}

/** How far a point is from a stick place's line. */
function distance(slot: StickSlot, x: number, y: number): number {
  const dx = slot.x2 - slot.x1;
  const dy = slot.y2 - slot.y1;
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((x - slot.x1) * dx + (y - slot.y1) * dy) / len)) : 0;
  return Math.hypot(x - slot.x1 - t * dx, y - slot.y1 - t * dy);
}

function Sticks({
  slots,
  occupied,
  held,
  locked,
  onTap,
  onDragged,
  onPicked,
  spare,
  dragRef,
}: {
  slots: readonly StickSlot[];
  occupied: readonly string[];
  held: string | null;
  locked: boolean;
  onTap: (slot: string) => void;
  /** `from` is a place or `"tray"`; `to` is null when a stick was dragged off the board. */
  onDragged: (from: string, to: string | null) => void;
  onPicked: (from: string) => void;
  /** Whether a stick can be taken off the board altogether. */
  spare: boolean;
  /** Where the tray's button starts a drag from. */
  dragRef: React.RefObject<((from: string, e: React.PointerEvent) => void) | null>;
}) {
  const svg = React.useRef<SVGSVGElement>(null);
  const press = React.useRef<{ slot: string; x: number; y: number; moved: boolean } | null>(null);
  const [drag, setDrag] = React.useState<{ from: string; x: number; y: number; to: string | null } | null>(null);
  const stop = React.useRef<(() => void) | null>(null);
  React.useEffect(() => () => stop.current?.(), []);
  // A board that locks mid-drag drops the stick where it was.
  React.useEffect(() => {
    if (locked) stop.current?.();
  }, [locked]);
  // Read at release: the arrangement can change while the pointer is down.
  const taken = React.useRef(occupied);
  taken.current = occupied;
  const xs = slots.flatMap((s) => [s.x1, s.x2]);
  const ys = slots.flatMap((s) => [s.y1, s.y2]);
  const pad = 14;
  const box = {
    x: Math.min(...xs) - pad,
    y: Math.min(...ys) - pad,
    w: Math.max(...xs) - Math.min(...xs) + pad * 2,
    h: Math.max(...ys) - Math.min(...ys) + pad * 2,
  };
  // A client point in the board's units, and how many px one unit is; null where there is no layout to measure.
  const point = (cx: number, cy: number) => {
    const r = svg.current?.getBoundingClientRect();
    if (!r || !r.width || !r.height) return null;
    const scale = Math.min(r.width / box.w, r.height / box.h);
    return {
      x: box.x + (cx - r.left - (r.width - box.w * scale) / 2) / scale,
      y: box.y + (cy - r.top - (r.height - box.h * scale) / 2) / scale,
      scale,
      inside: cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom,
    };
  };
  // The nearest of `among` to a client point, within 24px; `fallback` where there is no layout to measure.
  const nearest = (cx: number, cy: number, among: readonly StickSlot[], fallback: string | null) => {
    const at = point(cx, cy);
    if (!at) return fallback;
    let best: string | null = null;
    let bestD = SNAP_PX / at.scale;
    for (const s of among) {
      const d = distance(s, at.x, at.y);
      if (d <= bestD) {
        best = s.id;
        bestD = d;
      }
    }
    return best;
  };
  const free = () => slots.filter((s) => !taken.current.includes(s.id));
  const begin = (from: string, e: React.PointerEvent) => {
    if (locked || e.button > 0) return;
    stop.current?.();
    const { clientX: x0, clientY: y0, pointerId } = e;
    let began = false;
    const moved = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      if (!began && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 8) return;
      if (!began) onPicked(from);
      began = true;
      if (press.current) press.current.moved = true;
      ev.preventDefault();
      setDrag({ from, x: ev.clientX, y: ev.clientY, to: nearest(ev.clientX, ev.clientY, free(), null) });
    };
    const ended = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      stop.current?.();
      if (ev.type !== "pointerup" || !began) return;
      const to = nearest(ev.clientX, ev.clientY, free(), null);
      if (to) onDragged(from, to);
      else if (spare && from !== "tray" && point(ev.clientX, ev.clientY)?.inside === false) onDragged(from, null);
    };
    stop.current = () => {
      window.removeEventListener("pointermove", moved);
      window.removeEventListener("pointerup", ended);
      window.removeEventListener("pointercancel", ended);
      stop.current = null;
      setDrag(null);
    };
    window.addEventListener("pointermove", moved, { passive: false });
    window.addEventListener("pointerup", ended);
    window.addEventListener("pointercancel", ended);
  };
  dragRef.current = begin;
  // The stick under the finger: the one picked up, or an upright spare, centred on the pointer.
  const held_ = drag && slots.find((s) => s.id === drag.from);
  const at = drag && point(drag.x, drag.y);
  const half = held_ ? [(held_.x2 - held_.x1) / 2, (held_.y2 - held_.y1) / 2] : [0, 30];
  return (
    <svg
      ref={svg}
      role="group"
      aria-label="Matchsticks"
      viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
      className={cn("block max-h-56 w-full overflow-visible", !locked && "touch-none")}
      onPointerCancel={() => {
        press.current = null;
      }}
    >
      {slots.map((s, i) => {
        const full = occupied.includes(s.id);
        const act = () => !locked && onTap(s.id);
        return (
          <g
            key={s.id}
            role="button"
            tabIndex={locked ? -1 : 0}
            aria-label={`Stick place ${i + 1}, ${full ? "stick" : "empty"}${held === s.id ? ", picked up" : ""}`}
            aria-disabled={locked || undefined}
            aria-pressed={held === s.id}
            data-slot={s.id}
            data-full={full || undefined}
            className="cursor-pointer outline-offset-2"
            onPointerDown={(e) => {
              // The hit strokes overlap, so the stick dragged is the nearest one to the press, as a tap's is.
              const down = nearest(
                e.clientX,
                e.clientY,
                slots.filter((o) => occupied.includes(o.id)),
                full ? s.id : null,
              );
              press.current = down ? { slot: down, x: e.clientX, y: e.clientY, moved: false } : null;
              if (down) begin(down, e);
            }}
            onClick={(e) => {
              if (press.current?.moved) {
                press.current = null;
                return;
              }
              if (locked) return;
              // A keyboard "click" has no point (detail 0); a pointer's goes to the closest line under it.
              onTap((e.detail && nearest(e.clientX, e.clientY, slots, s.id)) || s.id);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                act();
              }
            }}
          >
            <line x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} strokeWidth={12} className="stroke-transparent" />
            <line
              x1={s.x1}
              y1={s.y1}
              x2={s.x2}
              y2={s.y2}
              strokeLinecap="round"
              strokeWidth={full ? 5 : 1.5}
              strokeDasharray={full ? undefined : "3 4"}
              className={cn(
                held === s.id || drag?.to === s.id ? "stroke-info" : full ? "stroke-foreground" : "stroke-border",
                drag?.from === s.id && "opacity-40",
              )}
            />
          </g>
        );
      })}
      {at && (
        <line
          aria-hidden
          data-stick-ghost
          x1={at.x - half[0]!}
          y1={at.y - half[1]!}
          x2={at.x + half[0]!}
          y2={at.y + half[1]!}
          strokeLinecap="round"
          strokeWidth={6}
          className="pointer-events-none stroke-info"
        />
      )}
    </svg>
  );
}

/** Counters, coins, cards and matchsticks dragged or tapped into places; reports the arrangement and the events. */
export function ManipulativesBoard({
  stimulus,
  value,
  defaultValue,
  onChange,
  onSubmit,
  verdict,
  disabled = false,
  now = () => performance.now(),
  className,
}: ManipulativesBoardProps) {
  const locked = disabled || !!verdict?.correct;
  const signature = JSON.stringify(stimulus);
  const [from] = React.useState(() => value ?? defaultValue);
  const [state, setState] = React.useState(() => initial(stimulus, from));
  const current = React.useRef(state);
  const history = React.useRef<Arrangement[]>([]);
  // A restored answer carries its log, which goes on where it stopped.
  const events = React.useRef<ManipulativeEvent[]>([...(from?.events ?? [])]);
  const seq = React.useRef(from?.events?.at(-1)?.seq ?? 0);
  const count = React.useRef(seq.current);
  const start = React.useRef(now());
  const pointer = React.useRef<ManipulativeEvent["pointer"]>("mouse");
  const at = React.useRef<[number, number]>([0, 0]);
  const pen = React.useRef(false);
  const swallow = React.useRef(false);
  const [stickHeld, setStickHeld] = React.useState<string | null>(null);

  const shownFor = React.useRef(signature);
  React.useEffect(() => {
    if (shownFor.current === signature) return;
    shownFor.current = signature;
    current.current = initial(stimulus);
    setState(current.current);
    history.current = [];
    events.current = [];
    seq.current = 0;
    count.current = 0;
    start.current = now();
    setStickHeld(null);
  }, [signature]); // eslint-disable-line react-hooks/exhaustive-deps

  const adopted = useAdopt(value, (next) => {
    current.current = initial(stimulus, next);
    setState(current.current);
    history.current = [];
    events.current = [...(next.events ?? [])];
    seq.current = next.events?.at(-1)?.seq ?? 0;
    count.current = seq.current;
    setStickHeld(null);
    pp.hold(null);
  });

  const response = (s: Arrangement): ManipulativesResponse => ({
    zones: s.zones,
    sticks: s.sticks,
    inputs: Object.fromEntries(
      Object.entries(s.inputs)
        .filter(([, v]) => /^-?\d{1,6}$/.test(v))
        .map(([k, v]) => [k, Number(v)]),
    ),
    events: [...events.current],
  });
  const log = (event: Pick<ManipulativeEvent, "action" | "target" | "item" | "from" | "value" | "replaces">) => {
    seq.current += 1;
    events.current = [
      ...events.current,
      {
        seq: seq.current,
        t_ms: Math.max(0, Math.round(now() - start.current)),
        pointer: pointer.current,
        ...event,
        x: at.current[0],
        y: at.current[1],
      },
    ].slice(-MAX_EVENTS);
  };
  const commit = (
    next: Arrangement,
    event: Parameters<typeof log>[0],
    { remember = true }: { remember?: boolean } = {},
  ) => {
    if (remember) history.current.push(current.current);
    current.current = next;
    setState(next);
    log(event);
    const made = response(next);
    adopted(made);
    onChange?.(made);
  };

  const item = (kind: string) => stimulus.items.find((i) => i.kind === kind);
  const zone = (id: string) => stimulus.zones.find((z) => z.id === id);
  const zoneName = (z: ManipulativeZone) => z.label ?? `box ${stimulus.zones.indexOf(z) + 1}`;
  const held_ = (s: Arrangement, z: string, kind: string) => s.zones[z]?.[kind] ?? 0;
  const removable = (z: ManipulativeZone, kind: string) =>
    z.locked || z.paint?.length ? 0 : held_(current.current, z.id, kind) - (z.preset?.[kind] ?? 0);
  const left = (i: ManipulativeItem) =>
    typeof i.supply === "number"
      ? i.supply -
        stimulus.zones.reduce(
          (n, z) =>
            z.paint && !z.paint.includes(i.kind) ? n : n + held_(state, z.id, i.kind) - (z.preset?.[i.kind] ?? 0),
          0,
        )
      : Infinity;
  const room = (z: ManipulativeZone) =>
    !z.locked &&
    (z.capacity === undefined ||
      Object.values(current.current.zones[z.id] ?? {}).reduce((a, b) => a + b, 0) < z.capacity);

  const with_ = (s: Arrangement, z: string, kind: string, delta: number): Arrangement => {
    const counts = { ...s.zones[z] };
    const n = (counts[kind] ?? 0) + delta;
    if (n > 0) counts[kind] = n;
    else delete counts[kind];
    return { ...s, zones: { ...s.zones, [z]: counts } };
  };

  const paints = stimulus.zones.flatMap((z) => z.paint ?? []);
  const paint = (kind: string, target: string) => {
    if (locked || !accepts(`tray:${kind}`, target)) return;
    const [, z, over] = target.split(":");
    count.current += 1;
    commit(with_(with_(current.current, z!, over!, -1), z!, kind, 1), {
      action: "colour",
      item: `${kind}-${count.current}`,
      replaces: over!,
      from: "tray",
      target: { zone: z! },
    });
    // The paint stays in hand for the next thing.
    pp.hold(`tray:${kind}`);
  };

  // Sources are "tray:<kind>" and "zone:<zone>:<kind>"; targets are "zone:<zone>" and "tray".
  const parse = (source: string) => {
    const [where, a, b] = source.split(":");
    return where === "tray" ? { from: "tray", kind: a! } : { from: a!, kind: b! };
  };
  const accepts = (source: string, target: string) => {
    const { from, kind } = parse(source);
    const i = item(kind);
    if (!i) return false;
    if (paints.includes(kind)) {
      // A paint goes on a thing in a box that takes it, never into a box.
      if (from !== "tray" || !target.startsWith("thing:")) return false;
      const [, z, over] = target.split(":");
      return left(i) > 0 && over !== kind && !!zone(z!)?.paint?.includes(kind);
    }
    if (target.startsWith("thing:")) return false;
    if (from !== "tray") {
      // Only what the learner added can leave a box; a held thing may have been deleted since it was picked up.
      const source_ = zone(from);
      if (!source_ || removable(source_, kind) <= 0) return false;
    }
    if (target === "tray") return from !== "tray";
    const to = zone(target.slice(5));
    // A painted zone keeps the things it has: the check refuses any other count of them.
    if (!to || to.id === from || to.paint?.length || !room(to)) return false;
    return from !== "tray" || left(i) > 0;
  };
  const move = (source: string, target: string) => {
    if (locked || !accepts(source, target)) return;
    const { from, kind } = parse(source);
    count.current += 1;
    const id = `${kind}-${count.current}`;
    const to = target === "tray" ? null : target.slice(5);
    let next = current.current;
    if (from !== "tray") next = with_(next, from, kind, -1);
    if (to) next = with_(next, to, kind, 1);
    commit(
      next,
      to
        ? { action: "drop", item: id, from, target: { zone: to } }
        : { action: "remove", item: id, target: { zone: from } },
    );
  };
  const [back, setBack] = React.useState<DragReturn | null>(null);
  const root = React.useRef<HTMLDivElement>(null);
  const pp = usePickPlace({
    locked,
    accepts,
    onDrop: (source, target) =>
      target.startsWith("thing:") ? paint(parse(source).kind, target) : move(source, target),
    onHold: (source) => {
      setBack(null);
      const { from, kind } = parse(source);
      log({ action: "pick", item: kind, from });
    },
    onMiss: (source, to, origin) => {
      // Out of every box and the tray: something the learner added is taken back. Anywhere else it goes home.
      const places = root.current?.querySelectorAll("[data-zone], [data-tray]") ?? [];
      const over = [...places].some((el) => {
        const r = el.getBoundingClientRect();
        return to.x >= r.left && to.x <= r.right && to.y >= r.top && to.y <= r.bottom;
      });
      if (!over && !source.startsWith("tray:") && accepts(source, "tray")) move(source, "tray");
      else setBack(dragReturn(source, to, origin));
    },
  });
  const heldSource = pp.held;
  const heldKind = heldSource ? parse(heldSource).kind : null;

  // A kind with none to give (the plain thing that gets coloured) is not in the tray.
  const offered = stimulus.items.filter((i) => i.supply !== 0);
  const only = offered.length === 1 && !paints.length ? offered[0]! : null;
  const tapZone = (z: ManipulativeZone) => {
    if (locked) return;
    if (heldSource) pp.target(`zone:${z.id}`).onClick();
    else if (only) move(`tray:${only.kind}`, `zone:${z.id}`);
  };

  // Sticks.
  const spare = stimulus.items.find((i) => i.kind === "stick");
  // A stick taken off the board goes back to the spares, so the count is what is down beyond the preset.
  const spares = (s: Arrangement) =>
    typeof spare?.supply === "number"
      ? spare.supply - (s.sticks.length - (stimulus.sticks?.preset.length ?? 0))
      : Infinity;
  const moveStick = (from: string, to: string | null) => {
    if (locked) return;
    const s = current.current;
    if (from === "tray" && spares(s) <= 0) return;
    let sticks = s.sticks.filter((x) => x !== from);
    if (to) sticks = [...sticks, to];
    commit(
      { ...s, sticks },
      {
        action: to ? "drop" : "remove",
        item: "stick",
        from: from === "tray" ? "tray" : from,
        target: { stick: to ?? from },
      },
    );
  };
  const tapStick = (slot: string) => {
    const full = current.current.sticks.includes(slot);
    if (stickHeld === slot) return setStickHeld(null);
    if (stickHeld === "tray") {
      if (full) moveStick(slot, null);
      else moveStick("tray", slot);
      return;
    }
    if (full) {
      log({ action: "pick", item: "stick", from: slot });
      return setStickHeld(slot);
    }
    if (stickHeld) {
      moveStick(stickHeld, slot);
      setStickHeld(null);
    }
  };

  const undo = () => {
    const previous = history.current.pop();
    if (!previous) return;
    pp.hold(null);
    setStickHeld(null);
    commit(previous, { action: "undo" }, { remember: false });
  };
  const reset = () => {
    pp.hold(null);
    setStickHeld(null);
    commit(initial(stimulus), { action: "reset" });
  };
  const submit = () => {
    log({ action: "check" });
    onSubmit?.(response(current.current));
  };

  const startStick = React.useRef<((from: string, e: React.PointerEvent) => void) | null>(null);
  const art = (source: string) => {
    const i = item(parse(source).kind);
    return i ? <Art item={i} /> : null;
  };

  const failed = verdict?.rules?.filter((r) => !r.passed && r.message) ?? [];

  return (
    <div
      ref={root}
      className={cn("grid w-full min-w-0 gap-4", className)}
      onPointerDownCapture={(e) => {
        const type = e.pointerType === "pen" ? "pen" : e.pointerType === "touch" ? "touch" : "mouse";
        swallow.current = (type === "touch" && pen.current) || e.isPrimary === false;
        if (swallow.current) {
          e.stopPropagation();
          e.preventDefault();
          return;
        }
        if (type === "pen") pen.current = true;
        pointer.current = type;
        const r = e.currentTarget.getBoundingClientRect();
        const share = (v: number, size: number) => (size ? Math.round((v / size) * 1e4) / 1e4 : 0);
        at.current = [share(e.clientX - r.left, r.width), share(e.clientY - r.top, r.height)];
      }}
      onPointerUpCapture={(e) => {
        if (e.pointerType === "pen") pen.current = false;
      }}
      onPointerCancelCapture={(e) => {
        if (e.pointerType === "pen") pen.current = false;
        if (pp.drag) log({ action: "cancel" });
      }}
      onClickCapture={(e) => {
        if (swallow.current) {
          e.stopPropagation();
          e.preventDefault();
          swallow.current = false;
        }
      }}
      onKeyDownCapture={(e) => {
        pointer.current = "key";
        at.current = [0, 0];
        if (e.key === "Escape") {
          pp.hold(null);
          setStickHeld(null);
        }
      }}
    >
      {stimulus.items.length > 0 && !stimulus.sticks && (
        <div
          ref={pp.target("tray").ref}
          data-tray
          role="group"
          aria-label="Tray"
          className={cn(
            "flex min-w-0 flex-wrap items-center gap-2 rounded-overlay border-2 border-border p-2",
            pp.drag?.over === "tray" && "bg-info-subtle",
          )}
        >
          {offered.map((i) => {
            const source = `tray:${i.kind}`;
            const n = left(i);
            const name = manipulativeName(i);
            return (
              <div key={i.kind} onPointerDownCapture={pp.source(source).onPointerDown} className="touch-none">
                <AriaButton
                  isDisabled={locked || n <= 0}
                  onClick={pp.source(source).onClick}
                  aria-pressed={heldSource === source}
                  aria-label={`${name}${Number.isFinite(n) ? `, ${n} left` : ""}`}
                  className={cn(
                    "flex size-16 cursor-pointer items-center justify-center rounded-overlay border-2 border-border bg-card p-1 outline-offset-2 transition-state press disabled:cursor-default disabled:opacity-40",
                    heldSource === source && "border-info bg-info-subtle ring-4 ring-info",
                  )}
                >
                  <Art item={i} />
                </AriaButton>
              </div>
            );
          })}
          {heldSource && !heldSource.startsWith("tray:") && (
            <Button size="sm" onClick={() => pp.target("tray").onClick()}>
              Put it back
            </Button>
          )}
        </div>
      )}

      {stimulus.sticks && (
        <div className="grid gap-2">
          {spare && (
            <div
              className="touch-none justify-self-start"
              onPointerDownCapture={(e) => spares(state) > 0 && startStick.current?.("tray", e)}
            >
              <AriaButton
                isDisabled={locked || spares(state) <= 0}
                aria-pressed={stickHeld === "tray"}
                onPress={() => {
                  if (stickHeld !== "tray") log({ action: "pick", item: "stick", from: "tray" });
                  setStickHeld((h) => (h === "tray" ? null : "tray"));
                }}
                className={cn(
                  "type-label min-h-(--control-h-touch) rounded-control border-2 border-border bg-card px-4 outline-offset-2",
                  stickHeld === "tray" && "border-info bg-info-subtle",
                )}
              >
                Sticks
              </AriaButton>
            </div>
          )}
          <Sticks
            slots={stimulus.sticks.slots}
            occupied={state.sticks}
            held={stickHeld}
            locked={locked}
            onTap={tapStick}
            dragRef={startStick}
            spare={!!spare}
            onPicked={(from) => log({ action: "pick", item: "stick", from })}
            onDragged={(from, to) => {
              moveStick(from, to);
              setStickHeld(null);
            }}
          />
          {spare && stickHeld && stickHeld !== "tray" && (
            <Button
              size="sm"
              className="justify-self-start"
              disabled={locked}
              onClick={() => {
                moveStick(stickHeld, null);
                setStickHeld(null);
              }}
            >
              Take the stick away
            </Button>
          )}
        </div>
      )}

      {stimulus.zones.length > 0 && (
        <div className="grid min-w-0 grid-cols-[repeat(auto-fill,minmax(min(16rem,100%),1fr))] gap-3">
          {stimulus.zones.map((z) => {
            const counts = state.zones[z.id] ?? {};
            const total = Object.values(counts).reduce((a, b) => a + b, 0);
            const takes = heldSource !== null && accepts(heldSource, `zone:${z.id}`);
            const name = zoneName(z);
            const status = verdict?.zones?.[z.id];
            return (
              <div
                key={z.id}
                ref={pp.target(`zone:${z.id}`).ref}
                data-zone={z.id}
                onClick={(e) => {
                  if (!(e.target as Element).closest("button")) tapZone(z);
                }}
                className={cn(
                  "grid min-w-0 content-start gap-2 rounded-overlay border-2 border-dashed border-input p-2 transition-state",
                  takes && "border-solid border-info ring-4 ring-info",
                  status === "wrong" && "beckon border-solid border-danger bg-danger-subtle",
                  status === "correct" && "border-solid border-success bg-success-subtle",
                  pp.drag?.over === `zone:${z.id}` && "bg-info-subtle",
                )}
              >
                <AriaButton
                  isDisabled={locked || z.locked}
                  onPress={() => tapZone(z)}
                  aria-invalid={status === "wrong" || undefined}
                  aria-label={
                    takes && heldKind
                      ? `Put ${manipulativeName(item(heldKind)!)} in ${name}`
                      : only
                        ? `Add one to ${name}, it has ${total}`
                        : `${name}, ${total} in it`
                  }
                  className="type-label min-h-(--control-h-touch) cursor-pointer rounded-control outline-offset-2 hover:bg-muted disabled:cursor-default disabled:hover:bg-transparent"
                >
                  {z.label ?? (z.locked ? name : "Put here")}
                </AriaButton>
                <ul aria-label={`In ${name}`} className="grid grid-cols-5 gap-1">
                  {stimulus.items.flatMap((i) =>
                    Array.from({ length: counts[i.kind] ?? 0 }, (_, n) => {
                      const painting = !!z.paint;
                      const fixed = !painting && (z.locked || n < (z.preset?.[i.kind] ?? 0));
                      const source = `zone:${z.id}:${i.kind}`;
                      const label = `${manipulativeName(i)} ${n + 1} in ${name}`;
                      const spot = painting ? pp.target(`thing:${z.id}:${i.kind}:${n}`) : null;
                      return (
                        <li key={`${i.kind}${n}`} className={cn("aspect-square min-w-0", !fixed && "enter-overlay")}>
                          {fixed ? (
                            <span role="img" aria-label={`${label}, already there`} className="block size-full">
                              <Art item={i} />
                            </span>
                          ) : (
                            <div
                              ref={spot?.ref}
                              onPointerDownCapture={painting ? undefined : pp.source(source).onPointerDown}
                              className={cn(
                                "size-full rounded-control touch-none",
                                spot?.["data-over"] && "bg-info-subtle",
                              )}
                            >
                              <AriaButton
                                isDisabled={locked}
                                onClick={painting ? spot!.onClick : pp.source(source).onClick}
                                aria-label={label}
                                aria-pressed={painting ? undefined : heldSource === source}
                                onKeyDown={(e) => {
                                  if (!painting && (e.key === "Delete" || e.key === "Backspace")) {
                                    if (removable(z, i.kind) <= 0) return;
                                    move(source, "tray");
                                    pp.hold(null);
                                  }
                                }}
                                className={cn(
                                  "block size-full cursor-pointer rounded-control border border-border bg-card outline-offset-2",
                                  !painting && heldSource === source && "border-info bg-info-subtle ring-2 ring-info",
                                )}
                              >
                                <Art item={i} />
                              </AriaButton>
                            </div>
                          )}
                        </li>
                      );
                    }),
                  )}
                  {Array.from({ length: Math.max(0, (z.capacity ?? 0) - total) }, (_, n) => (
                    <li
                      key={`room${n}`}
                      aria-hidden
                      className="aspect-square rounded-control border border-dashed border-border"
                    />
                  ))}
                </ul>
                {z.dot_strip && (
                  <div role="img" aria-label={`Dot strip for ${name}: ${total}`} className="flex flex-wrap gap-1">
                    {Array.from({ length: total }, (_, n) => (
                      <span key={n} className="size-3 rounded-pill bg-foreground enter-overlay" />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {(stimulus.inputs ?? []).map((name) => (
        <Field key={name} label={name}>
          <Input
            inputMode="numeric"
            value={state.inputs[name] ?? ""}
            disabled={locked}
            onChange={(e) => {
              const value = e.target.value.slice(0, 7);
              commit(
                { ...current.current, inputs: { ...current.current.inputs, [name]: value } },
                { action: "input", target: { input: name }, value: /^-?\d{1,6}$/.test(value) ? Number(value) : null },
              );
            }}
          />
        </Field>
      ))}

      {verdict && (
        <div role="status" className="grid justify-items-start gap-1">
          <Status tone={verdict.correct ? "success" : "neutral"}>{verdict.correct ? "Right" : "Not yet"}</Status>
          {verdict.statement && <p className="type-body">{verdict.statement}</p>}
          {verdict.message && <p className="type-body">{verdict.message}</p>}
          {failed.map((r, i) => (
            <p key={i} className="type-body">
              {r.message}
            </p>
          ))}
        </div>
      )}

      <DragGhost drag={pp.drag} back={back} onReturned={() => setBack(null)}>
        {art}
      </DragGhost>

      <div className="flex flex-wrap gap-2">
        <Button onClick={undo} disabled={locked}>
          <Undo2 aria-hidden />
          Undo
        </Button>
        <Button onClick={reset} disabled={locked}>
          <RotateCcw aria-hidden />
          Start again
        </Button>
        {onSubmit && (
          <Button variant="default" size="lg" onClick={submit} disabled={locked}>
            Check
          </Button>
        )}
      </div>
    </div>
  );
}
