import { Check, RotateCcw, Undo2 } from "lucide-react";
import * as React from "react";
import { cn } from "../lib/utils";
import { Button } from "./button";
import type { ExerciseVerdict } from "./exercise-board";
import type { StickSlot } from "./manipulatives";
import { DigitBox } from "./rule-parts";
import { penIsDown, usePalmGuard } from "./use-pick-place";
import { useAdopt } from "./use-draft";
import { verdictSentence } from "../lib/verdict";

// Build a shape from coloured rods and count it (`strata.maths.manipulatives@1`, `variant="rods"`,
// `strata_python.building`). It draws the empty lattice and, when the shape is to be copied, the model; it reports
// which rod lies where and what was typed, with the event log, and never judges. Kept beside `ManipulativesBoard`'s
// matchsticks, which have no colour and no drag between colours. Shaped that way because:
// - Tap a place with a colour chosen to lay a rod; tap the same rod to take it off; another colour repaints it.
// - A rod can be dragged from the tray to a place, moved between places, or dragged off the lattice to take it away. A
//   drop snaps to the nearest free place within 24px, and a copy of the rod follows the finger.
// - Every place is a focusable button, so Enter or Space does what a tap does.
// - One pointer at a time; a finger is a palm while a pen is down; a cancelled pointer changes nothing.
// - Colours are lettered on the rods, so no one has to tell two hues apart.

/** `manipulatives` stimulus with `mode: "rods"`. */
export type RodsStimulus = {
  kind: "manipulatives";
  mode: "rods";
  sticks: { slots: readonly StickSlot[]; preset: readonly string[] };
  colours: readonly string[];
  inputs: readonly string[];
  boxes: readonly { id: string; label: string }[];
  /** The shape to copy, when it is shown. */
  model?: readonly Rod[];
};
/** A rod in a place. */
export type Rod = { slot: string; colour?: string };
/** One thing done. */
export type RodEvent = {
  seq: number;
  t_ms: number;
  pointer: "touch" | "pen" | "mouse" | "key";
  action: "drop" | "remove" | "input" | "undo" | "reset" | "check";
  target?: { stick?: string; input?: string };
  from?: string;
  colour?: string;
  value?: number | null;
};
/** The response `grade_rods` reads. */
export type RodsResponse = { sticks: Rod[]; inputs: Record<string, number>; events: RodEvent[] };

/** Props of `RodBuildBoard`. */
export type RodBuildBoardProps = {
  stimulus: RodsStimulus;
  value?: RodsResponse;
  onChange?: (next: RodsResponse) => void;
  onSubmit?: (response: RodsResponse) => void;
  verdict?: ExerciseVerdict | null;
  disabled?: boolean;
  label?: string;
  className?: string;
};

const MAX_EVENTS = 500;
const SNAP_PX = 24;
const TONES: Record<string, string> = {
  red: "stroke-tag-0",
  orange: "stroke-tag-1",
  yellow: "stroke-tag-2",
  green: "stroke-tag-3",
  blue: "stroke-tag-5",
  purple: "stroke-tag-6",
};
const tone = (colour: string | undefined) => (colour && TONES[colour]) || "stroke-foreground";

type State = { sticks: Rod[]; inputs: Record<string, number> };

/** The sticks and boxes a complete log leaves, as `strata_python.building.replay_rods` rebuilds them. */
export function replayRodEvents(events: readonly RodEvent[]): State {
  let rods = new Map<string, string | undefined>();
  let inputs: Record<string, number> = {};
  const history: [Map<string, string | undefined>, Record<string, number>][] = [];
  for (const e of events) {
    if (e.action === "undo") {
      const was = history.pop();
      if (was) [rods, inputs] = was;
      continue;
    }
    if (e.action === "check") continue;
    history.push([new Map(rods), { ...inputs }]);
    if (e.action === "reset") {
      rods = new Map();
      inputs = {};
    } else if (e.action === "input") {
      const key = e.target?.input;
      if (key && typeof e.value === "number") inputs[key] = e.value;
      else if (key) delete inputs[key];
    } else if (e.target?.stick) {
      if (e.from) rods.delete(e.from);
      if (e.action === "drop") rods.set(e.target.stick, e.colour);
      else rods.delete(e.target.stick);
    }
  }
  return { sticks: [...rods].map(([slot, colour]) => (colour ? { slot, colour } : { slot })), inputs };
}

function bounds(slots: readonly StickSlot[]) {
  const xs = slots.flatMap((s) => [s.x1, s.x2]);
  const ys = slots.flatMap((s) => [s.y1, s.y2]);
  const pad = 14;
  return {
    x: Math.min(...xs) - pad,
    y: Math.min(...ys) - pad,
    w: Math.max(...xs) - Math.min(...xs) + pad * 2,
    h: Math.max(...ys) - Math.min(...ys) + pad * 2,
  };
}

function toSegment(s: StickSlot, x: number, y: number): number {
  const dx = s.x2 - s.x1;
  const dy = s.y2 - s.y1;
  const t = Math.max(0, Math.min(1, ((x - s.x1) * dx + (y - s.y1) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - s.x1 - t * dx, y - s.y1 - t * dy);
}

function Rods({ slot, colour, ghost = false }: { slot: StickSlot; colour?: string; ghost?: boolean }) {
  return (
    <>
      <line
        x1={slot.x1}
        y1={slot.y1}
        x2={slot.x2}
        y2={slot.y2}
        strokeWidth={6}
        strokeLinecap="round"
        data-colour={colour}
        className={cn(tone(colour), ghost ? "opacity-60" : "appear")}
      />
      {colour && (
        <text
          x={(slot.x1 + slot.x2) / 2}
          y={(slot.y1 + slot.y2) / 2 + 3}
          textAnchor="middle"
          fontSize={9}
          className="fill-foreground stroke-card"
          paintOrder="stroke"
          strokeWidth={3}
        >
          {colour[0]!.toUpperCase()}
        </text>
      )}
    </>
  );
}

function Question({
  stimulus,
  value,
  onChange,
  onSubmit,
  verdict,
  disabled = false,
  label = "Building with rods",
  className,
}: RodBuildBoardProps) {
  const { slots } = stimulus.sticks;
  const off = disabled || !!verdict?.correct;
  const start = (from?: RodsResponse): State => ({ sticks: [...(from?.sticks ?? [])], inputs: { ...from?.inputs } });
  const [state, setState] = React.useState<State>(() => start(value));
  const current = React.useRef(state);
  const events = React.useRef<RodEvent[]>([...(value?.events ?? [])]);
  const history = React.useRef<State[]>([]);
  const seq = React.useRef(value?.events?.at(-1)?.seq ?? 0);
  const shown = React.useRef<number | null>(null);
  const pointer = React.useRef<RodEvent["pointer"]>("mouse");
  React.useEffect(() => {
    shown.current ??= performance.now();
  }, []);
  const adopted = useAdopt(value, (next) => {
    current.current = start(next);
    events.current = [...(next.events ?? [])];
    seq.current = next.events?.at(-1)?.seq ?? 0;
    history.current = [];
    setState(current.current);
  });
  const [colour, setColour] = React.useState(stimulus.colours[0]);
  const [drag, setDrag] = React.useState<{ from: string; colour?: string; x: number; y: number; to: string | null }>();
  const svg = React.useRef<SVGSVGElement>(null);
  const stop = React.useRef<(() => void) | null>(null);
  React.useEffect(() => () => stop.current?.(), []);
  React.useEffect(() => {
    if (off) stop.current?.();
  }, [off]);
  const moved = React.useRef(false);

  const log = (event: Omit<RodEvent, "seq" | "t_ms" | "pointer">) => {
    events.current = [
      ...events.current,
      {
        seq: ++seq.current,
        t_ms: Math.max(0, Math.round(performance.now() - (shown.current ?? performance.now()))),
        pointer: pointer.current,
        ...event,
      },
    ].slice(-MAX_EVENTS);
  };
  const commit = (next: State, event: Omit<RodEvent, "seq" | "t_ms" | "pointer">, remember = true) => {
    if (remember) history.current.push(current.current);
    current.current = next;
    log(event);
    setState(next);
    const made: RodsResponse = { ...next, events: events.current };
    adopted(made);
    onChange?.(made);
  };
  const rodAt = (slot: string) => current.current.sticks.find((r) => r.slot === slot);
  const without = (slot: string) => current.current.sticks.filter((r) => r.slot !== slot);
  const drop = (slot: string, c: string | undefined, from?: string) => {
    const rest = without(slot).filter((r) => r.slot !== from);
    commit(
      { ...current.current, sticks: [...rest, c ? { slot, colour: c } : { slot }] },
      { action: "drop", target: { stick: slot }, ...(from ? { from } : {}), ...(c ? { colour: c } : {}) },
    );
  };
  const remove = (slot: string) =>
    commit({ ...current.current, sticks: without(slot) }, { action: "remove", target: { stick: slot } });
  const tap = (slot: string) => {
    if (off) return;
    const rod = rodAt(slot);
    if (rod && rod.colour === colour) remove(slot);
    else drop(slot, colour);
  };

  const box = bounds(slots);
  const point = (cx: number, cy: number) => {
    const r = svg.current?.getBoundingClientRect();
    if (!r?.width || !r.height) return null;
    const scale = Math.min(r.width / box.w, r.height / box.h);
    return {
      x: box.x + (cx - r.left - (r.width - box.w * scale) / 2) / scale,
      y: box.y + (cy - r.top - (r.height - box.h * scale) / 2) / scale,
      scale,
      inside: cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom,
    };
  };
  const nearest = (cx: number, cy: number, among: readonly StickSlot[]) => {
    const at = point(cx, cy);
    if (!at) return null;
    let best: string | null = null;
    let near = SNAP_PX / at.scale;
    for (const s of among) {
      const d = toSegment(s, at.x, at.y);
      if (d <= near) [best, near] = [s.id, d];
    }
    return best;
  };

  // `from` is a place or "tray".
  const begin = (from: string, dragged: string | undefined, e: React.PointerEvent) => {
    if (off || e.button > 0 || e.isPrimary === false || (e.pointerType === "touch" && penIsDown())) return;
    stop.current?.();
    moved.current = false;
    const { clientX: x0, clientY: y0, pointerId } = e;
    let began = false;
    const free = () => slots.filter((s) => !rodAt(s.id));
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      if (!began && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 8) return;
      began = true;
      moved.current = true;
      ev.preventDefault();
      setDrag({ from, colour: dragged, x: ev.clientX, y: ev.clientY, to: nearest(ev.clientX, ev.clientY, free()) });
    };
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      stop.current?.();
      if (ev.type !== "pointerup" || !began) return;
      setTimeout(() => (moved.current = false), 0);
      const to = nearest(ev.clientX, ev.clientY, free());
      if (to) drop(to, dragged, from === "tray" ? undefined : from);
      else if (from !== "tray" && point(ev.clientX, ev.clientY)?.inside === false) remove(from);
    };
    stop.current = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      stop.current = null;
      setDrag(undefined);
    };
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };

  const palm = usePalmGuard();
  const undo = () => {
    const was = history.current.pop();
    if (was) commit(was, { action: "undo" }, false);
  };
  const ghost = drag && slots.find((s) => s.id === drag.from);
  const at = drag && point(drag.x, drag.y);
  const half = ghost ? [(ghost.x2 - ghost.x1) / 2, (ghost.y2 - ghost.y1) / 2] : [30, 0];
  const viewBox = `${box.x} ${box.y} ${box.w} ${box.h}`;
  return (
    <section
      aria-label={label}
      className={cn("grid min-w-0 justify-items-center gap-4", className)}
      onClickCapture={palm.onClickCapture}
      onPointerDownCapture={(e) => {
        if (palm.onPointerDownCapture(e)) return;
        pointer.current = e.pointerType === "pen" || e.pointerType === "touch" ? e.pointerType : "mouse";
      }}
      onKeyDownCapture={() => (pointer.current = "key")}
    >
      {stimulus.model && (
        <figure className="grid justify-items-center">
          <figcaption className="type-label">Build this</figcaption>
          <svg role="img" aria-label={`A shape of ${stimulus.model.length} rods`} viewBox={viewBox} className="w-48">
            {stimulus.model.map((r) => {
              const s = slots.find((x) => x.id === r.slot)!;
              return <Rods key={r.slot} slot={s} colour={r.colour} />;
            })}
          </svg>
        </figure>
      )}
      {stimulus.colours.length > 0 && (
        <div role="group" aria-label="Rods" className="flex flex-wrap justify-center gap-2">
          {stimulus.colours.map((c) => (
            <span key={c} className="touch-none" onPointerDownCapture={(e) => begin("tray", c, e)}>
              <Button
                size="lg"
                variant={colour === c ? "secondary" : "outline"}
                aria-pressed={colour === c}
                disabled={off}
                onPress={() => setColour(c)}
              >
                <svg aria-hidden viewBox="0 0 30 8" className="w-8">
                  <line x1={3} y1={4} x2={27} y2={4} strokeWidth={6} strokeLinecap="round" className={tone(c)} />
                </svg>
                {c} rod
              </Button>
            </span>
          ))}
        </div>
      )}
      {stimulus.colours.length === 0 && (
        <span className="touch-none" onPointerDownCapture={(e) => begin("tray", undefined, e)}>
          <Button size="lg" disabled={off}>
            Rod
          </Button>
        </span>
      )}
      <svg
        ref={svg}
        role="group"
        aria-label="Lattice"
        viewBox={viewBox}
        className={cn("block max-h-96 w-full max-w-lg overflow-visible", !off && "touch-none")}
      >
        {slots.map((s, i) => {
          const rod = state.sticks.find((r) => r.slot === s.id);
          return (
            <g
              key={s.id}
              role="button"
              tabIndex={off ? -1 : 0}
              data-slot={s.id}
              data-full={rod ? true : undefined}
              aria-disabled={off || undefined}
              aria-label={`Place ${i + 1}, ${rod ? `${rod.colour ?? ""} rod`.trim() : "empty"}`}
              className="cursor-pointer outline-offset-2"
              onPointerDown={(e) => {
                // The hit strokes overlap at the corners, so the rod dragged is the nearest laid one.
                const id = nearest(
                  e.clientX,
                  e.clientY,
                  slots.filter((o) => rodAt(o.id)),
                );
                const from = id ?? (rod ? s.id : null);
                if (from) begin(from, rodAt(from)?.colour, e);
                else moved.current = false;
              }}
              onClick={(e) => {
                if (moved.current) return;
                tap((e.detail && nearest(e.clientX, e.clientY, slots)) || s.id);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  tap(s.id);
                }
              }}
            >
              <line x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} strokeWidth={14} className="stroke-transparent" />
              <line
                x1={s.x1}
                y1={s.y1}
                x2={s.x2}
                y2={s.y2}
                strokeWidth={1.5}
                strokeDasharray="3 4"
                className={drag?.to === s.id ? "stroke-info" : "stroke-border"}
              />
              {rod && <Rods slot={s} colour={rod.colour} ghost={drag?.from === s.id} />}
            </g>
          );
        })}
        {drag && at && (
          <g data-ghost className="pointer-events-none">
            <Rods
              ghost
              colour={drag.colour}
              slot={{
                id: "ghost",
                x1: at.x - half[0]!,
                y1: at.y - half[1]!,
                x2: at.x + half[0]!,
                y2: at.y + half[1]!,
              }}
            />
          </g>
        )}
      </svg>
      {stimulus.boxes.map((b) => (
        <div key={b.id} className="flex flex-wrap items-center gap-2">
          <span className="type-label">{b.label}</span>
          <DigitBox
            label={b.label}
            value={state.inputs[b.id]}
            disabled={off}
            onValue={(v) => {
              const inputs = { ...current.current.inputs };
              if (v === null) delete inputs[b.id];
              else inputs[b.id] = v;
              commit({ ...current.current, inputs }, { action: "input", target: { input: b.id }, value: v });
            }}
          />
        </div>
      ))}
      {verdict && <p role="status">{verdictSentence(verdict)}</p>}
      <div className="flex flex-wrap justify-center gap-2">
        <Button onPress={undo} disabled={off}>
          <Undo2 aria-hidden />
          Undo
        </Button>
        <Button
          onPress={() => commit({ sticks: [], inputs: {} }, { action: "reset" })}
          disabled={off || (!state.sticks.length && !Object.keys(state.inputs).length)}
        >
          <RotateCcw aria-hidden />
          Start again
        </Button>
        {onSubmit && (
          <Button
            variant="default"
            size="lg"
            disabled={off}
            onPress={() => {
              log({ action: "check" });
              onSubmit({ ...current.current, events: events.current });
            }}
          >
            <Check aria-hidden />
            Check
          </Button>
        )}
      </div>
    </section>
  );
}

/** A lattice to build a shape on with rods, with boxes to count it. */
export function RodBuildBoard(props: RodBuildBoardProps) {
  return <Question key={JSON.stringify(props.stimulus)} {...props} />;
}
