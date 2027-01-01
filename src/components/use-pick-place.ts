import * as React from "react";

// The gesture `PlaceBoard` and `SceneBoard` each wrote for themselves, taken out once; both now run on it, with `MatchPairs`,
// `SortBins` and `RouteBoard` (Flashtap's story rounds, issues #536 to #538). Shaped that way because:
// - One held thing, then a place: tap a source to pick it up (`held`), tap a target to put it there; tap the source
//   again to put it down. Tab walks the sources, and with one held, the targets, so the keyboard path is the tap path.
// - A drag is the same gesture from the press: past `DRAG_START` px the source is held, the target under the pointer is
//   `over` (the board draws it lit), and letting go on one drops it there. A drag that ends elsewhere puts nothing down
//   and the source stays where it was.
// - Not React Aria's drag and drop, for the reason `PlaceBoard`'s comment gives: HTML drag starts after a long press on a
//   touch screen, and a child's finger must start at once. The controls are still React Aria's (`Button`, `ToggleButton`),
//   which the board puts these props on.
// - A board that draws the piece under the finger (`PlaceBoard`'s copy, `SceneBoard`'s piece moving over the art) reads the
//   pointer and the source's size from `drag`; one that says a word when a piece is picked up uses `onHold`; one whose
//   control acts on its own click (a lone place: a tap puts the piece in) asks `dragged()` so the click after a drag is not a tap.
// - Where targets overlap (a scene's regions) the last in document order wins, the one drawn on top, and if it does not accept the source the drop is ignored rather than falling to one beneath.
// - What a drop means is the board's: the hook only says "this source, that target" (`onDrop`), after `accepts`.

/** How far a press moves, in px, before it is a drag rather than a tap. */
export const DRAG_START = 8;

/** Options of `usePickPlace`. */
export type PickPlaceOptions = {
  /** A source was put on a target (the second tap, or a drop). */
  onDrop: (source: string, target: string) => void;
  /** Whether a target takes a source; default always. A target that does not is not lit and a drop on it is ignored. */
  accepts?: (source: string, target: string) => boolean;
  /** Nothing moves. */
  locked?: boolean;
  /** A source was picked up (a tap, or the start of a drag), for an app that says its word then. Not called when it is put down. */
  onHold?: (source: string) => void;
  /** How far a press moves, in px, before it is a drag; `DRAG_START` by default. A shorter stroke is a tap. */
  start?: number;
  /** A drag let go on nothing that takes it: where the pointer was and where the source sits, in client px, for a board
   * that removes it or flies its copy home. */
  onMiss?: (source: string, at: { x: number; y: number }, from: DOMRect) => void;
  /** How near, in px, a drop may be to a target's centre and still count, when it is on none (a board game's half a space). */
  snap?: () => number;
};

// Palm rejection: while a pen is on the glass, a finger (the writer's own hand) starts nothing. Watched on the window so
// it holds across boards; React Aria's controls still get their own events.
const pens = new Set<number>();
if (typeof window !== "undefined") {
  window.addEventListener("pointerdown", (e) => e.pointerType === "pen" && pens.add(e.pointerId), true);
  for (const type of ["pointerup", "pointercancel"] as const)
    window.addEventListener(type, (e) => pens.delete(e.pointerId), true);
}

/** Whether a pen is down now, so a touch is a resting hand. */
export const penIsDown = () => pens.size > 0;

// A refused press still ends in a click, which would press whatever the palm lay on. Spread on the board's root: the
// click is swallowed there, before a control sees it. A pen's click and a key's (`detail` 0) pass.
/** Keeps a resting hand's taps off a board while a pen is down; `onPointerDownCapture` returns true for a refused press. */
export function usePalmGuard() {
  const palm = React.useRef(false);
  return {
    onPointerDownCapture: (e: React.PointerEvent) => {
      if (e.pointerType === "pen") return false;
      palm.current = e.pointerType === "touch" && penIsDown();
      if (palm.current) {
        e.stopPropagation();
        e.preventDefault();
      }
      return palm.current;
    },
    onClickCapture: (e: React.MouseEvent) => {
      if (!palm.current || e.detail === 0 || (e.nativeEvent as PointerEvent).pointerType === "pen") return;
      palm.current = false;
      e.stopPropagation();
      e.preventDefault();
    },
  };
}

/** What `usePickPlace` returns. */
export type PickPlace = {
  /** The source picked up, by tap or drag. */
  held: string | null;
  /** The source being dragged, the target under the pointer (or null), the pointer in client px, the source's size and how far an app has scaled it, for a board that draws the piece under the finger. */
  drag: { id: string; over: string | null; x: number; y: number; w: number; h: number; scale: number } | null;
  /** Put the held source down, or pick one up (`null` puts down). */
  hold: (id: string | null) => void;
  /** Whether a drag has just ended on this source, so the click the browser sends after it is not a tap. For a control that acts on its own click (one place: a tap puts the piece in at once). */
  dragged: () => boolean;
  /** Props for a source's control. */
  source: (id: string) => {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => void;
    onClick: () => void;
    "data-held": true | undefined;
    "data-dragging": true | undefined;
  };
  /** Props for a target's control. */
  target: (id: string) => {
    onClick: () => void;
    "data-over": true | undefined;
    "data-open": true | undefined;
    ref: (el: HTMLElement | null) => void;
  };
};

/** The tap-tap and drag gesture for moving one thing to a place: held source, the target under the pointer, and the props that wire a control to them. */
export function usePickPlace({
  onDrop,
  accepts,
  locked = false,
  onHold,
  onMiss,
  snap,
  start = DRAG_START,
}: PickPlaceOptions): PickPlace {
  const [held, setHeld] = React.useState<string | null>(null);
  const [drag, setDrag] = React.useState<PickPlace["drag"]>(null);
  const targets = React.useRef(new Map<string, HTMLElement>());
  const ignoreClick = React.useRef(false);
  const stopDrag = React.useRef<(() => void) | null>(null);
  const latest = React.useRef({ onDrop, accepts, locked, onHold, onMiss, snap });
  latest.current = { onDrop, accepts, locked, onHold, onMiss, snap };

  React.useEffect(() => () => stopDrag.current?.(), []);
  React.useEffect(() => {
    if (locked) {
      stopDrag.current?.();
      ignoreClick.current = false;
      setHeld(null);
    }
  }, [locked]);

  const ok = (s: string, t: string) => latest.current.accepts?.(s, t) ?? true;
  const put = (s: string, t: string) => {
    setHeld(null);
    latest.current.onDrop(s, t);
  };

  const press = (id: string) => (e: React.PointerEvent<HTMLElement>) => {
    if (latest.current.locked || e.button !== 0 || !e.isPrimary) return;
    if (e.pointerType === "touch" && penIsDown()) return;
    stopDrag.current?.();
    const el = e.currentTarget;
    const { clientX: x0, clientY: y0, pointerId } = e;
    let began = false;
    let size = { w: 0, h: 0, scale: 1 };
    const under = (ev: PointerEvent) => {
      let over: string | null = null;
      for (const [key, el] of targets.current) {
        const r = el.getBoundingClientRect();
        if (ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom) over = key;
      }
      const near = over === null ? (latest.current.snap?.() ?? 0) : 0;
      if (near > 0) {
        let best = near;
        for (const [key, el] of targets.current) {
          const r = el.getBoundingClientRect();
          const d = Math.hypot(ev.clientX - (r.left + r.right) / 2, ev.clientY - (r.top + r.bottom) / 2);
          if (d <= best) [best, over] = [d, key];
        }
      }
      // The topmost target under the pointer decides: if it does not take the source, nothing does, so a drop never falls
      // through to a target beneath it (a piece let go over the region it is already in stays there).
      return over !== null && ok(id, over) ? over : null;
    };
    const moved = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      if (!began) {
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < start) return;
        began = true;
        ignoreClick.current = true;
        const r = el.getBoundingClientRect();
        size = { w: r.width, h: r.height, scale: el.offsetWidth ? r.width / el.offsetWidth : 1 };
        setHeld(id);
        latest.current.onHold?.(id);
      }
      ev.preventDefault();
      setDrag({ id, over: under(ev), x: ev.clientX, y: ev.clientY, ...size });
    };
    const ended = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const over = ev.type === "pointerup" ? under(ev) : null;
      stop();
      if (!began) return;
      if (over !== null) put(id, over);
      else {
        setHeld(null);
        if (ev.type === "pointerup")
          latest.current.onMiss?.(id, { x: ev.clientX, y: ev.clientY }, el.getBoundingClientRect());
      }
      // The click that follows this pointerup comes before a timer does.
      setTimeout(() => (ignoreClick.current = false), 0);
    };
    const stop = () => {
      window.removeEventListener("pointermove", moved);
      window.removeEventListener("pointerup", ended);
      window.removeEventListener("pointercancel", ended);
      stopDrag.current = null;
      setDrag(null);
    };
    window.addEventListener("pointermove", moved, { passive: false });
    window.addEventListener("pointerup", ended);
    window.addEventListener("pointercancel", ended);
    stopDrag.current = stop;
  };

  return {
    held,
    drag,
    hold: setHeld,
    dragged: () => ignoreClick.current,
    source: (id) => ({
      onPointerDown: press(id),
      onClick: () => {
        if (ignoreClick.current || latest.current.locked) return;
        if (held !== id) latest.current.onHold?.(id);
        setHeld((h) => (h === id ? null : id));
      },
      "data-held": held === id || undefined,
      "data-dragging": drag?.id === id || undefined,
    }),
    target: (id) => ({
      onClick: () => {
        if (held !== null && !latest.current.locked && ok(held, id)) put(held, id);
      },
      "data-over": drag?.over === id || undefined,
      "data-open": (held !== null && ok(held, id)) || undefined,
      ref: (el) => {
        if (el) targets.current.set(id, el);
        else targets.current.delete(id);
      },
    }),
  };
}
