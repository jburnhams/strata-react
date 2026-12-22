import * as React from "react";
import { Button as AriaButton } from "react-aria-components";
import { RotateCcw, Undo2 } from "lucide-react";
import { cn } from "../lib/utils";
import { Button } from "./button";
import { Field, Input } from "./field";
import { Money, moneyWords, type MoneyValue } from "./money";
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
// - `verdict` shows what failed but keeps the arrangement, so it can be fixed; only `disabled` or a right answer locks it.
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
  action: "pick" | "drop" | "remove" | "input" | "undo" | "reset" | "check" | "cancel";
  target?: { zone?: string; stick?: string; input?: string };
  item?: string;
  from?: string;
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
}: {
  slots: readonly StickSlot[];
  occupied: readonly string[];
  held: string | null;
  locked: boolean;
  onTap: (slot: string) => void;
  onDragged: (from: string, to: string) => void;
}) {
  const svg = React.useRef<SVGSVGElement>(null);
  const press = React.useRef<{ slot: string; x: number; y: number; moved: boolean } | null>(null);
  const xs = slots.flatMap((s) => [s.x1, s.x2]);
  const ys = slots.flatMap((s) => [s.y1, s.y2]);
  const pad = 14;
  const box = {
    x: Math.min(...xs) - pad,
    y: Math.min(...ys) - pad,
    w: Math.max(...xs) - Math.min(...xs) + pad * 2,
    h: Math.max(...ys) - Math.min(...ys) + pad * 2,
  };
  // The nearest of `among` to a client point, within 24px; `fallback` where there is no layout to measure.
  const nearest = (cx: number, cy: number, among: readonly StickSlot[], fallback: string | null) => {
    const r = svg.current?.getBoundingClientRect();
    if (!r || !r.width || !r.height) return fallback;
    const scale = Math.min(r.width / box.w, r.height / box.h);
    const x = box.x + (cx - r.left - (r.width - box.w * scale) / 2) / scale;
    const y = box.y + (cy - r.top - (r.height - box.h * scale) / 2) / scale;
    let best: string | null = null;
    let bestD = SNAP_PX / scale;
    for (const s of among) {
      const d = distance(s, x, y);
      if (d <= bestD) {
        best = s.id;
        bestD = d;
      }
    }
    return best;
  };
  return (
    <svg
      ref={svg}
      role="group"
      aria-label="Matchsticks"
      viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
      className={cn("block max-h-56 w-full", !locked && "touch-none")}
      onPointerUp={(e) => {
        const from = press.current;
        if (!from || locked || Math.hypot(e.clientX - from.x, e.clientY - from.y) < 8) return;
        from.moved = true;
        const free = slots.filter((s) => !occupied.includes(s.id));
        const to = nearest(e.clientX, e.clientY, free, null);
        if (to) onDragged(from.slot, to);
      }}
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
              className={cn(held === s.id ? "stroke-info" : full ? "stroke-foreground" : "stroke-border")}
            />
          </g>
        );
      })}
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
  const log = (event: Pick<ManipulativeEvent, "action" | "target" | "item" | "from" | "value">) => {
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
    z.locked ? 0 : held_(current.current, z.id, kind) - (z.preset?.[kind] ?? 0);
  const left = (i: ManipulativeItem) =>
    typeof i.supply === "number"
      ? i.supply - stimulus.zones.reduce((n, z) => n + held_(state, z.id, i.kind) - (z.preset?.[i.kind] ?? 0), 0)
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

  // Sources are "tray:<kind>" and "zone:<zone>:<kind>"; targets are "zone:<zone>" and "tray".
  const parse = (source: string) => {
    const [where, a, b] = source.split(":");
    return where === "tray" ? { from: "tray", kind: a! } : { from: a!, kind: b! };
  };
  const accepts = (source: string, target: string) => {
    const { from, kind } = parse(source);
    const i = item(kind);
    if (!i) return false;
    if (from !== "tray") {
      // Only what the learner added can leave a box; a held thing may have been deleted since it was picked up.
      const source_ = zone(from);
      if (!source_ || removable(source_, kind) <= 0) return false;
    }
    if (target === "tray") return from !== "tray";
    const to = zone(target.slice(5));
    if (!to || to.id === from || !room(to)) return false;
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
  const pp = usePickPlace({ locked, accepts, onDrop: move });
  const heldSource = pp.held;
  const heldKind = heldSource ? parse(heldSource).kind : null;

  const tapZone = (z: ManipulativeZone) => {
    if (locked) return;
    if (heldSource) pp.target(`zone:${z.id}`).onClick();
    else if (stimulus.items.length === 1) move(`tray:${stimulus.items[0]!.kind}`, `zone:${z.id}`);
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
    if (full) return setStickHeld(slot);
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

  const failed = verdict?.rules?.filter((r) => !r.passed && r.message) ?? [];

  return (
    <div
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
          role="group"
          aria-label="Tray"
          className={cn(
            "flex min-w-0 flex-wrap items-center gap-2 rounded-overlay border-2 border-border p-2",
            pp.drag?.over === "tray" && "bg-info-subtle",
          )}
        >
          {stimulus.items.map((i) => {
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
            <AriaButton
              isDisabled={locked || spares(state) <= 0}
              aria-pressed={stickHeld === "tray"}
              onPress={() => setStickHeld((h) => (h === "tray" ? null : "tray"))}
              className={cn(
                "type-label min-h-(--control-h-touch) justify-self-start rounded-control border-2 border-border bg-card px-4 outline-offset-2",
                stickHeld === "tray" && "border-info bg-info-subtle",
              )}
            >
              Sticks
            </AriaButton>
          )}
          <Sticks
            slots={stimulus.sticks.slots}
            occupied={state.sticks}
            held={stickHeld}
            locked={locked}
            onTap={tapStick}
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
                  pp.drag?.over === `zone:${z.id}` && "bg-info-subtle",
                )}
              >
                <AriaButton
                  isDisabled={locked || z.locked}
                  onPress={() => tapZone(z)}
                  aria-label={
                    takes && heldKind
                      ? `Put ${manipulativeName(item(heldKind)!)} in ${name}`
                      : stimulus.items.length === 1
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
                      const fixed = z.locked || n < (z.preset?.[i.kind] ?? 0);
                      const source = `zone:${z.id}:${i.kind}`;
                      const label = `${manipulativeName(i)} ${n + 1} in ${name}`;
                      return (
                        <li key={`${i.kind}${n}`} className="aspect-square min-w-0">
                          {fixed ? (
                            <span role="img" aria-label={`${label}, already there`} className="block size-full">
                              <Art item={i} />
                            </span>
                          ) : (
                            <div
                              onPointerDownCapture={pp.source(source).onPointerDown}
                              className="size-full touch-none"
                            >
                              <AriaButton
                                isDisabled={locked}
                                onClick={pp.source(source).onClick}
                                aria-label={label}
                                aria-pressed={heldSource === source}
                                onKeyDown={(e) => {
                                  if (e.key === "Delete" || e.key === "Backspace") {
                                    if (removable(z, i.kind) <= 0) return;
                                    move(source, "tray");
                                    pp.hold(null);
                                  }
                                }}
                                className={cn(
                                  "block size-full cursor-pointer rounded-control border border-border bg-card outline-offset-2",
                                  heldSource === source && "border-info bg-info-subtle ring-2 ring-info",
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
