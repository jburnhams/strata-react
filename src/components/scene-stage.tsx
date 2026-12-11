import * as React from "react";
import { Button as AriaButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { useReducedMotion } from "../lib/beckon";

// A picture that acts out a story as it is read (issue #534, Flashtap's story rounds): the hat jumps, the frog hops out.
// Checked first: `SceneBoard` is the same kind of picture but the child moves the pieces; `Hotspots` is regions to tap;
// `Timeline` and `useTimeline` are a clock of clips, and a story's events are not on a clock but in sentences, so what
// they would add is a time axis nothing here has. `useMediaElement` is what lights the sentence (the app passes the lit
// sentence in as `sentenceId`), so the stage never reads audio itself. Shaped that way because:
// - The story is data: `entities` (a picture, where it starts, its size) and `events` (an entity, an action, a target, the
//   sentence it belongs to). `stageStateAt` is a pure function from those and a sentence to where everything is, so a round
//   can show the picture before or after any event (which came first, what happened next) with no animation at all, and
//   the same function draws a screenshot and a replay.
// - Each action is a plain change drawn with transforms: `appear`, `disappear`, `moveTo` and `slide` (to a target; the
//   same state, a different feel), `fall` (down to its target, or a quarter of the stage), `grow` and `tuck` (a size
//   change). `jump` and `wobble` change nothing that stays, so they are a short animation of the entity at the moment
//   the event runs (the Web Animations API, where there is one) and nothing in the state.
// - The app sets the picture by `sentenceId` (the state after that sentence, `null` for before anything), or runs it: the
//   `ref`'s `play()` steps through the events in order, `stepMs` apart, calling `onEvent` so a reader can light the
//   matching sentence (`StoryReader`'s `lit`), and `resetTo(sentenceId)` stops and shows a state.
// - A `hidden` entity starts away; with `place` it is drawn as a dotted outline where it will be, for rounds that ask the
//   child to put it there (`SceneBoard` takes those pieces).
// - Reduced motion: nothing animates and every step is a jump, so a screenshot shows a state, not a moment in a move.
// - A screen reader hears the last event in words ("The frog jumps") and which things are showing, in a polite live region
//   that updates with each event; the entities are decorative unless `onPress` makes them named buttons (a tap says the
//   name, as `SceneBoard`'s pieces do).

/** What an event does. */
export type StageAction = "appear" | "disappear" | "moveTo" | "jump" | "wobble" | "fall" | "slide" | "grow" | "tuck";

/** A thing on the stage. */
export type StageEntity = {
  id: string;
  /** Its name: "the frog". */
  label: string;
  /** Its picture: an emoji, an `<img alt="">` or a drawing. */
  picture: React.ReactNode;
  /** Where its middle starts, in fractions of the stage (0 to 1 across and down). */
  at: { x: number; y: number };
  /** Its width as a fraction of the stage; default 0.14. */
  size?: number;
  /** Starts away (until an `appear`). */
  hidden?: boolean;
  /** While hidden, draw a dotted outline where it will be. */
  place?: boolean;
};

/** One thing that happens, in the sentence that tells it. */
export type StageEvent = {
  entity: string;
  action: StageAction;
  /** Where to, for `moveTo`, `slide`, `fall` and `appear`, in fractions of the stage. */
  target?: { x: number; y: number };
  sentenceId: string;
};

/** Where one thing is after some events. */
export type StageThing = { x: number; y: number; visible: boolean; scale: number };

function apply(t: StageThing, e: StageEvent): StageThing {
  const to = e.target;
  switch (e.action) {
    case "appear":
      return { ...t, visible: true, ...to };
    case "disappear":
      return { ...t, visible: false };
    case "moveTo":
    case "slide":
      return to ? { ...t, ...to } : t;
    case "fall":
      return { ...t, x: to?.x ?? t.x, y: Math.min(1, to?.y ?? t.y + 0.25) };
    case "grow":
      return { ...t, scale: t.scale * 1.5 };
    case "tuck":
      return { ...t, scale: t.scale * 0.6 };
    default:
      return t;
  }
}

/** The order of sentences: `sentences` if given, else by first appearance in the events. */
function sentenceIndex(events: readonly StageEvent[], sentences?: readonly string[]): (id: string) => number {
  const order = sentences ?? [...new Set(events.map((e) => e.sentenceId))];
  return (id) => order.indexOf(id);
}

/** Where everything is after a sentence (`null`: before anything), by applying every event up to and including that sentence's. */
export function stageStateAt(
  entities: readonly StageEntity[],
  events: readonly StageEvent[],
  sentenceId: string | null,
  sentences?: readonly string[],
): Record<string, StageThing> {
  const state: Record<string, StageThing> = {};
  for (const e of entities) state[e.id] = { ...e.at, visible: !e.hidden, scale: 1 };
  if (sentenceId === null) return state;
  const index = sentenceIndex(events, sentences);
  const upTo = index(sentenceId);
  if (upTo < 0) throw new RangeError(`no sentence ${sentenceId}`);
  for (const e of events) {
    if (index(e.sentenceId) > upTo) continue;
    const t = state[e.entity];
    if (t === undefined) throw new RangeError(`no entity ${e.entity}`);
    state[e.entity] = apply(t, e);
  }
  return state;
}

/** What the app calls on a `SceneStage` through its `ref`. */
export type SceneStageHandle = {
  /** Runs the events in order from the start (or from event `from`), `stepMs` apart. */
  play: (from?: number) => void;
  /** Stops, and shows the state after a sentence (`null`: before anything). */
  resetTo: (sentenceId: string | null) => void;
  /** Stops where it is. */
  stop: () => void;
};

const VERBS: Record<StageAction, string> = {
  appear: "appears",
  disappear: "goes away",
  moveTo: "moves",
  jump: "jumps",
  wobble: "wobbles",
  fall: "falls",
  slide: "slides",
  grow: "grows",
  tuck: "tucks in",
};

/** Props of `SceneStage`. */
export type SceneStageProps = {
  /** Names the stage: "The frog's morning". */
  label: string;
  entities: readonly StageEntity[];
  events: readonly StageEvent[];
  /** The order of the story's sentences, when some have no events; default the order they first appear in `events`. */
  sentences?: readonly string[];
  /** Show the state after this sentence; `null` before anything. Ignored while playing. */
  sentenceId?: string | null;
  /** An event ran, by `play`: its index and itself, so a reader can light its sentence. */
  onEvent?: (event: StageEvent, index: number) => void;
  /** `play` ran out of events. */
  onEnd?: () => void;
  /** Milliseconds between events when playing; default 900. */
  stepMs?: number;
  /** Words for the actions in the live description, by action; defaults are English ("jumps"). */
  verbs?: Partial<Record<StageAction, string>>;
  /** Makes each entity a named button; called when one is pressed. */
  onPress?: (entity: StageEntity) => void;
  /** The scene art, drawn under the entities. */
  children?: React.ReactNode;
  /** The stage's width over its height; default 4 / 3. */
  aspect?: number;
  ref?: React.Ref<SceneStageHandle>;
  className?: string;
};

/** A picture that acts out a story's events as the sentences are read, or shows its state after any sentence; the app drives it. */
export function SceneStage({
  label,
  entities,
  events,
  sentences,
  sentenceId = null,
  onEvent,
  onEnd,
  stepMs = 900,
  verbs,
  onPress,
  children,
  aspect = 4 / 3,
  ref,
  className,
}: SceneStageProps) {
  const reduce = useReducedMotion();
  const order = sentenceIndex(events, sentences);
  // While playing, the stage shows the events run so far; otherwise the state after `sentenceId`.
  const [ran, setRan] = React.useState<number | null>(null);
  const [last, setLast] = React.useState<number | null>(null);
  // `resetTo` pins a sentence until the app's own `sentenceId` changes or `play` runs.
  const [pinned, setPinned] = React.useState<{ id: string | null } | null>(null);
  // A new `sentenceId` from the app takes over from a finished run, as well as from a pin; a run still going keeps the stage.
  React.useEffect(() => {
    setPinned(null);
    if (timer.current === null) setRan(null);
  }, [sentenceId]);
  const at = pinned ? pinned.id : sentenceId;
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const els = React.useRef(new Map<string, HTMLElement>());
  const running = React.useRef<Animation[]>([]);
  const latest = React.useRef({ onEvent, onEnd, events, stepMs, reduce });
  latest.current = { onEvent, onEnd, events, stepMs, reduce };

  const stop = () => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    for (const a of running.current) a.cancel();
    running.current = [];
  };
  React.useEffect(() => stop, []);

  const step = (i: number) => {
    const { events: all, onEvent: tell, onEnd: end, stepMs: ms } = latest.current;
    const e = all[i];
    if (e === undefined) {
      timer.current = null;
      end?.();
      return;
    }
    setRan(i);
    setLast(i);
    tell?.(e, i);
    animate(e);
    timer.current = setTimeout(() => step(i + 1), ms);
  };
  const animate = (e: StageEvent) => {
    const el = els.current.get(e.entity);
    if (latest.current.reduce || el === undefined || typeof el.animate !== "function") return;
    const frames: Keyframe[] | null =
      e.action === "jump"
        ? [{ translate: "0 0" }, { translate: "0 -30%" }, { translate: "0 0" }]
        : e.action === "wobble"
          ? [{ rotate: "0deg" }, { rotate: "-12deg" }, { rotate: "12deg" }, { rotate: "-8deg" }, { rotate: "0deg" }]
          : null;
    // Kept, so `stop` and `resetTo` can cancel a move that is still going.
    if (frames)
      running.current.push(el.animate(frames, { duration: e.action === "jump" ? 500 : 600, easing: "ease-out" }));
  };

  React.useImperativeHandle(ref, () => ({
    play: (from = 0) => {
      stop();
      setPinned(null);
      setRan(from - 1 < 0 ? -1 : from - 1);
      step(from);
    },
    resetTo: (id) => {
      stop();
      setRan(null);
      setPinned({ id });
    },
    stop,
  }));
  const lastEventOf = (id: string): number | null => {
    let found: number | null = null;
    const upTo = order(id);
    events.forEach((e, i) => {
      if (order(e.sentenceId) <= upTo) found = i;
    });
    return found;
  };

  // The state drawn: the events run so far while playing, or the state after the chosen sentence.
  const shown = React.useMemo(() => {
    if (ran === null) return stageStateAt(entities, events, at, sentences);
    const state: Record<string, StageThing> = {};
    for (const en of entities) state[en.id] = { ...en.at, visible: !en.hidden, scale: 1 };
    for (const e of events.slice(0, ran + 1)) {
      const t = state[e.entity];
      if (t) state[e.entity] = apply(t, e);
    }
    return state;
  }, [entities, events, at, sentences, ran]);

  const heard = ran === null ? (at === null ? null : lastEventOf(at)) : last;
  const event = heard === null ? undefined : events[heard];
  const who = event && entities.find((e) => e.id === event.entity)?.label;
  const showing = entities.filter((e) => shown[e.id]?.visible).map((e) => e.label);
  const verb = (a: StageAction) => verbs?.[a] ?? VERBS[a];

  return (
    <section aria-label={label} className={cn("grid min-w-0 gap-2", className)}>
      <div
        className="relative min-w-0 overflow-hidden rounded-overlay border border-border bg-surface-sunken"
        style={{ aspectRatio: String(aspect) }}
      >
        <div aria-hidden className="absolute inset-0">
          {children}
        </div>
        {entities.map((en) => {
          const t = shown[en.id]!;
          const place = !t.visible && en.place;
          const body = (
            <span aria-hidden className="grid size-full place-items-center">
              {en.picture}
            </span>
          );
          const style: React.CSSProperties = {
            left: `${t.x * 100}%`,
            top: `${t.y * 100}%`,
            width: `${(en.size ?? 0.14) * 100}%`,
            aspectRatio: "1",
            transform: `translate(-50%, -50%) scale(${t.scale})`,
            opacity: t.visible ? 1 : place ? 0.6 : 0,
          };
          const cls = cn(
            "absolute grid place-items-center type-picture motion-safe:transition-[left,top,transform,opacity] motion-safe:duration-500",
            place && "rounded-overlay border-2 border-dashed border-muted-foreground",
            !t.visible && !place && "pointer-events-none",
          );
          const setEl = (el: HTMLElement | null) => {
            if (el) els.current.set(en.id, el);
            else els.current.delete(en.id);
          };
          return onPress && t.visible ? (
            <AriaButton
              key={en.id}
              ref={setEl as React.Ref<HTMLButtonElement>}
              aria-label={en.label}
              onPress={() => onPress(en)}
              style={style}
              className={cn(
                cls,
                "cursor-pointer rounded-overlay outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring",
              )}
            >
              {body}
            </AriaButton>
          ) : (
            <span
              key={en.id}
              ref={setEl}
              aria-hidden
              style={style}
              data-entity={en.id}
              data-visible={t.visible || undefined}
              className={cls}
            >
              {body}
            </span>
          );
        })}
      </div>
      <p role="status" aria-live="polite" className="sr-only">
        {event && who ? `${who.charAt(0).toUpperCase()}${who.slice(1)} ${verb(event.action)}. ` : ""}
        {showing.length > 0 ? `Showing ${showing.join(", ")}.` : "Nothing showing."}
      </p>
    </section>
  );
}
