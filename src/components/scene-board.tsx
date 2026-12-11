import * as React from "react";
import { Check } from "lucide-react";
import { Button as AriaButton, ToggleButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { Button } from "./button";
import { Status } from "./status";

// Pieces moved about a scene to named places, from a spoken instruction (issue #527, Flashtap's story rounds, 2026-12-11):
// "put the parcel under the bench, then give the bell to the duck". `PlaceBoard` was checked first and its model is kept
// whole: two taps (pick a piece up, put it somewhere; the held piece, and every place that takes it, get the info ring),
// or a drag from the press, the same words ("picked up"), the same keyboard path (Tab walks the pieces, then, with one
// held, the targets; focus follows the piece), `locked`, a big Check. What it cannot do is the layout: its pieces sit in a
// pile and its places in rows, and a scene is a picture where a piece is at a spot and a target is a region of it. So this
// is the same board with a free layout, and the two do not share code only because PlaceBoard's pointer drag is written
// around its pile and grid (the zones, the gap a piece leaves); the gesture, the colours and the words are the same, so the
// two feel the same to a child who has used one. `Hotspots` (regions to tap) was checked for the targets: they are regions
// in fractions of the picture in the same way, but a tap there is an answer, and here a target is where a piece goes.
// Shaped that way because:
// - Pieces and targets are data, not markup: a piece has a `label`, an optional spoken name (`say`), a start spot and its
//   picture; a target has a `label`, a `relation` word ("on", "under", "in", "to") and a region in fractions of the scene
//   (0 to 1 across and down). The scene art is the app's (`children`), drawn under them, so the same board does a bench, a
//   shelf and a duck's pond. A target's name in a screen reader is the instruction's own words: "Put the bag under the
//   bench".
// - The output is the log, not a layout: every move is `{ piece, target }` in the order the learner made them, the board
//   only appends (`onMove`) and the app owns the list (`log`). `scenePlacement(log)` is where each piece finally is and
//   `sceneOrder(log)` the pieces by when their last move was made (for "then"); a correction is just another move of the
//   same piece, and replaces its target in both. The app judges (strata-python's `exercises` checks pairs); the board never
//   knows the answer. A redirect ("actually, the blue bag goes under the bench") is the app changing the instruction.
// - A piece that has moved sits in its target's region, spread side by side if several share it, so what is placed is seen
//   to be where it was put; one that has not sits at its start spot (the app shuffles those). Nothing else on the scene
//   moves, so the art keeps its place.
// - Names are said on request, not by the board: `onSayName` is called when a piece is picked up and when the pointer (a
//   mouse or pen, never a touch) comes over a piece or a target; the app's speech does the saying (`useSpeech`, the clip
//   library).
// - `check.untilMoved` greys the Check out until every piece (or the ones named) has been moved at least once, for a
//   round whose pieces must all go somewhere; without it the Check is ready from the start, as `PlaceBoard`'s.
// Not a React Aria drag and drop, for the reason `PlaceBoard`'s comment gives (HTML drag starts after a long press on a
// touch screen); the controls are React Aria's `ToggleButton` (a piece, `aria-pressed` while held) and `Button` (a target).

/** One thing that can be moved: where it starts, what it looks like, and its name. */
export type ScenePiece = {
  id: string;
  /** Its name, for a screen reader and the instruction ("the blue bag"). */
  label: string;
  /** What is said for it when the app speaks names; default `label`. */
  say?: string;
  /** Where its middle is before it is moved, in fractions of the scene (0 to 1 across and down). */
  start: { x: number; y: number };
  /** Its picture: an emoji, an `<img alt="">` or a drawing. */
  picture: React.ReactNode;
};

/** A place a piece can be put: a region of the scene and what the piece's relation to it is. */
export type SceneTarget = {
  id: string;
  /** Its name ("the bench"). */
  label: string;
  /** What is said for it; default `label`. */
  say?: string;
  /** How a piece goes there: "on", "under", "in", "next to", "to". Default "at". Part of the instruction's words in each name. */
  relation?: string;
  /** The region, in fractions of the scene: left, top, right and bottom. */
  region: { x0: number; y0: number; x1: number; y1: number };
};

/** One move: a piece put at a target. The log of them, in order, is the answer. */
export type SceneMove = { piece: string; target: string };

/** Where each piece finally is: the target of its last move; a piece never moved is absent. */
export function scenePlacement(log: readonly SceneMove[]): Record<string, string> {
  const at: Record<string, string> = {};
  for (const m of log) at[m.piece] = m.target;
  return at;
}

/** The pieces that were moved, ordered by when each was last moved (the first moved earliest): the order for a "then". */
export function sceneOrder(log: readonly SceneMove[]): string[] {
  const last = new Map<string, number>();
  log.forEach((m, i) => last.set(m.piece, i));
  return [...last.entries()].sort((a, b) => a[1] - b[1]).map(([piece]) => piece);
}

/** Who is being named when the board asks the app to say a name. */
export type SceneName = { kind: "piece" | "target"; id: string; say: string };

/** Props of `SceneBoard`. */
export type SceneBoardProps = {
  /** Names the board: the instruction ("Put the bag under the bench"). */
  label: string;
  pieces: readonly ScenePiece[];
  targets: readonly SceneTarget[];
  /** Every move so far, in order: the app's, so the answer is its own. */
  log: readonly SceneMove[];
  /** The learner moved a piece to a target (the second tap, or a drop). The app appends it, or refuses it. */
  onMove: (move: SceneMove) => void;
  /** The scene's width over its height; default 4 / 3. The board is as wide as its parent. */
  aspect?: number;
  /** The scene art, drawn under the pieces and the targets' outlines: an `<svg>` or an `<img alt="">`. */
  children?: React.ReactNode;
  /** A piece or target should be said: called when a piece is picked up and when a pointer comes over a piece or target. */
  onSayName?: (name: SceneName) => void;
  /** Words for the state: `{ held: "Picked up" }`. */
  marks: { held: string };
  /** The app's check, drawn big under the scene as `PlaceBoard`'s; `untilMoved` greys it out until every piece (`true`) or the ones named have been moved at least once. */
  check?: { label: string; onCheck: () => void; disabled?: boolean; untilMoved?: boolean | readonly string[] };
  /** The round is over: nothing moves. */
  locked?: boolean;
  /** Draw each target's name on its outline. Default: the outline alone, so a name is not read for the child. */
  showNames?: boolean;
  className?: string;
};

/** How far a press moves, in px, before it is a drag rather than a tap. */
const DRAG_START = 8;
const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** A scene with pieces to move to named places, by two taps, by keyboard or by dragging; it logs every move and the app judges the pairs and their order. */
export function SceneBoard({
  label,
  pieces,
  targets,
  log,
  onMove,
  aspect = 4 / 3,
  children,
  onSayName,
  marks,
  check,
  locked = false,
  showNames = false,
  className,
}: SceneBoardProps) {
  const [heldId, setHeld] = React.useState<string | null>(null);
  const [follow, setFollow] = React.useState<string | null>(null);
  // A dragged piece follows the pointer, in fractions of the scene.
  const [drag, setDrag] = React.useState<{ id: string; x: number; y: number; over: string | null } | null>(null);
  const scene = React.useRef<HTMLDivElement>(null);
  const buttons = React.useRef(new Map<string, HTMLElement>());
  const zones = React.useRef(new Map<string, HTMLElement>());
  const dragged = React.useRef(false);
  const stopDrag = React.useRef<(() => void) | null>(null);
  const at = scenePlacement(log);
  const held = locked ? undefined : pieces.find((p) => p.id === heldId);
  const target = (id: string) => targets.find((t) => t.id === id);

  React.useEffect(() => {
    if (follow === null) return;
    buttons.current.get(follow)?.focus();
    setFollow(null);
  }, [follow]);
  React.useEffect(() => () => stopDrag.current?.(), []);
  React.useEffect(() => {
    if (locked) stopDrag.current?.();
  }, [locked]);

  const say = (kind: SceneName["kind"], x: ScenePiece | SceneTarget) =>
    onSayName?.({ kind, id: x.id, say: x.say ?? x.label });
  const hover = (f: () => void) => (e: React.PointerEvent) => {
    if (e.pointerType !== "touch") f();
  };
  const send = (piece: string, to: string) => {
    setHeld(null);
    onMove({ piece, target: to });
    setFollow(piece);
  };
  const latest = React.useRef({ send, onSayName, pieces });
  latest.current = { send, onSayName, pieces };

  const press = (id: string) => (e: React.PointerEvent<HTMLElement>) => {
    if (locked || e.button !== 0 || !e.isPrimary) return;
    stopDrag.current?.();
    const { clientX: x0, clientY: y0, pointerId } = e;
    let began = false;
    const spot = (ev: PointerEvent) => {
      const r = scene.current?.getBoundingClientRect();
      const x = r && r.width > 0 ? clamp((ev.clientX - r.left) / r.width) : 0;
      const y = r && r.height > 0 ? clamp((ev.clientY - r.top) / r.height) : 0;
      let over: string | null = null;
      for (const [key, el] of zones.current) {
        const z = el.getBoundingClientRect();
        if (ev.clientX >= z.left && ev.clientX <= z.right && ev.clientY >= z.top && ev.clientY <= z.bottom) over = key;
      }
      return { id, x, y, over };
    };
    const moved = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      if (!began) {
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < DRAG_START) return;
        began = true;
        dragged.current = true;
        setHeld(id);
        // A mouse or pen was over the piece, which said its name then; a finger was not.
        const p = latest.current.pieces.find((q) => q.id === id);
        if (p && ev.pointerType === "touch") latest.current.onSayName?.({ kind: "piece", id, say: p.say ?? p.label });
      }
      ev.preventDefault();
      setDrag(spot(ev));
    };
    const ended = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const over = ev.type === "pointerup" ? spot(ev).over : null;
      stop();
      if (!began) return;
      if (over !== null) latest.current.send(id, over);
      else setHeld(null);
      // The click that follows this pointerup, if any, comes before a timer does.
      setTimeout(() => {
        dragged.current = false;
      }, 0);
    };
    const stop = () => {
      window.removeEventListener("pointermove", moved);
      window.removeEventListener("pointerup", ended);
      window.removeEventListener("pointercancel", ended);
      stopDrag.current = null;
      setDrag(null);
    };
    window.addEventListener("pointermove", moved);
    window.addEventListener("pointerup", ended);
    window.addEventListener("pointercancel", ended);
    stopDrag.current = () => {
      stop();
      dragged.current = false;
      if (began) setHeld(null);
    };
  };

  // Where a piece is drawn: under the pointer while dragged; in its target's region (side by side with the others
  // there, in the order they were put) once moved; at its start spot before.
  const where = (p: ScenePiece): { x: number; y: number } => {
    if (drag?.id === p.id) return { x: drag.x, y: drag.y };
    const t = target(at[p.id] ?? "");
    if (t === undefined) return p.start;
    const here = sceneOrder(log).filter((id) => at[id] === t.id);
    const k = here.indexOf(p.id);
    const { x0, y0, x1, y1 } = t.region;
    return { x: x0 + ((x1 - x0) * (k + 0.5)) / here.length, y: (y0 + y1) / 2 };
  };
  const until = check?.untilMoved;
  const needed: readonly string[] = until === true ? pieces.map((p) => p.id) : until ? until : [];
  const waiting = check !== undefined && needed.some((id) => at[id] === undefined);
  const relation = (t: SceneTarget) => t.relation ?? "at";

  return (
    <section aria-label={label} className={cn("grid min-w-0 gap-4", className)}>
      <div
        ref={scene}
        data-scene
        className="relative min-w-0 overflow-hidden rounded-overlay border-2 border-border bg-card"
        style={{ aspectRatio: String(aspect) }}
      >
        <div aria-hidden className="absolute inset-0">
          {children}
        </div>
        {/* The pieces come first in the document, so Tab walks them before the targets; they are drawn above by their z-index. */}
        {pieces.map((p) => {
          const isHeld = held?.id === p.id;
          const spot = where(p);
          const moved = target(at[p.id] ?? "");
          const name = isHeld
            ? `${p.label}, ${marks.held.toLowerCase()}`
            : moved
              ? `${p.label}, ${relation(moved)} ${moved.label}`
              : p.label;
          return (
            <div
              key={p.id}
              data-piece={p.id}
              onPointerDownCapture={press(p.id)}
              onPointerEnter={onSayName && hover(() => say("piece", p))}
              onDragStart={(e) => e.preventDefault()}
              // Above the targets, so a piece is pressed, not the target under it.
              className={cn("absolute z-10 size-16 -translate-x-1/2 -translate-y-1/2", !locked && "touch-none")}
              style={{ left: `${spot.x * 100}%`, top: `${spot.y * 100}%` }}
            >
              <ToggleButton
                ref={(el) => {
                  if (el) buttons.current.set(p.id, el);
                  else buttons.current.delete(p.id);
                }}
                isSelected={isHeld}
                isDisabled={locked}
                // Picked up by a mouse or pen, its name was said as the pointer came over; by touch, keys or a reader, now.
                onPressStart={(e) => {
                  if (e.pointerType !== "mouse" && e.pointerType !== "pen") say("piece", p);
                }}
                onChange={(on) => {
                  if (!dragged.current) setHeld(on ? p.id : null);
                }}
                aria-label={name}
                className="selected:border-info selected:bg-info-subtle selected:ring-4 selected:ring-info flex size-full cursor-pointer items-center justify-center rounded-overlay border-2 border-border bg-card text-card-foreground shadow-surface outline-offset-2 transition-state press hover:border-primary disabled:cursor-default"
              >
                <span aria-hidden className="type-picture">
                  {p.picture}
                </span>
                {isHeld && (
                  <Status tone="info" className="absolute inset-x-0 -bottom-3 justify-center truncate">
                    {marks.held}
                  </Status>
                )}
              </ToggleButton>
            </div>
          );
        })}
        {targets.map((t) => {
          const takes = held !== undefined && at[held.id] !== t.id;
          const { x0, y0, x1, y1 } = t.region;
          return (
            <AriaButton
              key={t.id}
              ref={(el) => {
                if (el) zones.current.set(t.id, el);
                else zones.current.delete(t.id);
              }}
              data-target={t.id}
              isDisabled={!takes}
              onPress={() => held !== undefined && send(held.id, t.id)}
              onPointerEnter={onSayName && hover(() => say("target", t))}
              aria-label={
                held !== undefined ? `Put ${held.label} ${relation(t)} ${t.label}` : `${relation(t)} ${t.label}`
              }
              className={cn(
                "absolute flex cursor-pointer items-end justify-center rounded-surface border-2 border-dashed border-input outline-offset-2 transition-state press disabled:cursor-default",
                takes && "border-solid border-info ring-4 ring-info",
                drag?.over === t.id && "bg-info-subtle",
              )}
              style={{
                left: `${x0 * 100}%`,
                top: `${y0 * 100}%`,
                width: `${(x1 - x0) * 100}%`,
                height: `${(y1 - y0) * 100}%`,
              }}
            >
              {showNames && (
                <span aria-hidden className="type-caption rounded-pill bg-card px-2 text-card-foreground">
                  {t.label}
                </span>
              )}
            </AriaButton>
          );
        })}
      </div>
      {check && (
        <div
          aria-hidden={locked || undefined}
          inert={locked || undefined}
          className={cn("grid justify-items-center", locked && "invisible")}
        >
          <Button variant="default" size="lg" onClick={check.onCheck} disabled={check.disabled || waiting}>
            <Check aria-hidden strokeWidth={3} />
            {check.label}
            <Check aria-hidden strokeWidth={3} />
          </Button>
        </div>
      )}
    </section>
  );
}
