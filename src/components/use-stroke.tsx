import * as React from "react";
import { strokeLength, TAP_SLOP_PX, type GestureBox, type StrokeXY } from "../lib/gesture";

// One pointer's stroke over a board whose things are already buttons (the keyboard and tap way). It stays out of the
// way until the pointer has moved past a tap, then takes the pointer, so a tap still presses what is under it. While a
// pen is in use, a finger (a resting palm) is ignored. Buttons under a drag ask `dragged()` so it is not also a press.

// The handlers listen in the capture phase: React Aria's buttons stop pointer events from bubbling.

/** How long after a pen was seen that fingers are ignored, in ms. */
const PEN_NEAR_MS = 2000;

/** Which kind of pointer drew. */
export type StrokePointer = "pen" | "touch" | "mouse";

/** The points are in px from the surface's top left corner. */
export type StrokeEnd = (points: StrokeXY[], pointer: StrokePointer, surface: HTMLElement) => void;

/** Handlers for the surface, and the line under way. */
export function useStroke(onEnd: StrokeEnd, disabled = false) {
  const press = React.useRef<{ id: number; points: StrokeXY[]; drawing: boolean } | null>(null);
  const penAt = React.useRef(-Infinity);
  const moved = React.useRef(false);
  const [live, setLive] = React.useState<StrokeXY[] | null>(null);
  const kind = (e: React.PointerEvent): StrokePointer =>
    e.pointerType === "pen" || e.pointerType === "touch" ? e.pointerType : "mouse";
  const at = (e: React.PointerEvent<HTMLElement>): StrokeXY => {
    const box = e.currentTarget.getBoundingClientRect();
    return [e.clientX - box.left, e.clientY - box.top];
  };
  const stop = () => {
    press.current = null;
    setLive(null);
  };
  // The click a browser sends after a drag comes before a timer does; after that, a key press is a press again.
  const settle = () => setTimeout(() => (moved.current = false), 0);
  // A board that locks (a verdict, say) while a line is under way takes nothing from it.
  React.useEffect(() => {
    if (disabled) stop();
  }, [disabled]);
  const handlers = {
    onPointerDownCapture: (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType === "pen") penAt.current = e.timeStamp;
      else if (e.pointerType === "touch" && e.timeStamp - penAt.current < PEN_NEAR_MS) return;
      if (disabled || press.current || e.button > 0) return;
      moved.current = false;
      press.current = { id: e.pointerId, points: [at(e)], drawing: false };
    },
    onPointerMoveCapture: (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType === "pen") penAt.current = e.timeStamp;
      const p = press.current;
      if (!p || p.id !== e.pointerId) return;
      p.points.push(at(e));
      if (!p.drawing) {
        const [x, y] = p.points[0]!;
        const [nx, ny] = p.points[p.points.length - 1]!;
        if (Math.hypot(nx - x, ny - y) < TAP_SLOP_PX && strokeLength(p.points) < TAP_SLOP_PX * 2) return;
        p.drawing = true;
        moved.current = true;
        e.currentTarget.setPointerCapture?.(e.pointerId);
      }
      setLive([...p.points]);
    },
    onPointerUpCapture: (e: React.PointerEvent<HTMLElement>) => {
      const p = press.current;
      if (!p || p.id !== e.pointerId) return;
      stop();
      if (!p.drawing) return;
      settle();
      if (disabled) return;
      p.points.push(at(e));
      onEnd(p.points, kind(e), e.currentTarget);
    },
    // Only the pointer that owns the line: a refused palm's cancel is not the pen's.
    onPointerCancelCapture: (e: React.PointerEvent) => {
      if (press.current?.id !== e.pointerId) return;
      stop();
      settle();
    },
  };
  return { handlers, live: disabled ? null : live, dragged: () => moved.current };
}

/** The line under way, drawn over the surface (which must be `relative`). */
export function LiveStroke({ points }: { points: readonly StrokeXY[] | null }) {
  if (!points) return null;
  return (
    <svg aria-hidden className="pointer-events-none absolute inset-0 size-full overflow-visible">
      <polyline
        data-live-stroke
        points={points.map((p) => p.join(",")).join(" ")}
        className="fill-none stroke-primary"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** The boxes, relative to the surface, of its descendants marked `data-gesture="<id>"`. */
export function gestureBoxes(surface: Element): GestureBox[] {
  const origin = surface.getBoundingClientRect();
  return Array.from(surface.querySelectorAll<HTMLElement>("[data-gesture]"), (el) => {
    const r = el.getBoundingClientRect();
    return {
      id: el.dataset.gesture!,
      left: r.left - origin.left,
      top: r.top - origin.top,
      right: r.right - origin.left,
      bottom: r.bottom - origin.top,
    };
  });
}

/** Lines between marked things, kept on screen: the joins and arrows made so far. */
export function Connectors({
  pairs,
  arrows = false,
  tones,
}: {
  pairs: readonly (readonly [string, string])[];
  arrows?: boolean;
  tones?: readonly (string | undefined)[];
}) {
  const ref = React.useRef<SVGSVGElement>(null);
  const [lines, setLines] = React.useState<readonly (readonly [number, number, number, number] | null)[]>([]);
  const marker = React.useId();
  React.useLayoutEffect(() => {
    const surface = ref.current?.parentElement;
    if (!surface) return;
    const measure = () => {
      const boxes = new Map(gestureBoxes(surface).map((b) => [b.id, b]));
      const next = pairs.map(([a, b]) => {
        const from = boxes.get(a);
        const to = boxes.get(b);
        if (!from || !to) return null;
        const mid = (x: GestureBox) => [(x.left + x.right) / 2, (x.top + x.bottom) / 2] as const;
        const [x1, y1] = mid(from);
        const [x2, y2] = mid(to);
        // Stop at the edges so the line does not cross the words.
        const cut = (box: GestureBox, dx: number, dy: number) =>
          Math.min(
            0.45,
            Math.abs(dx) ? (box.right - box.left) / 2 / Math.abs(dx) : 1,
            Math.abs(dy) ? (box.bottom - box.top) / 2 / Math.abs(dy) : 1,
          );
        const t = cut(from, x2 - x1, y2 - y1);
        const u = cut(to, x2 - x1, y2 - y1);
        return [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, x2 - (x2 - x1) * u, y2 - (y2 - y1) * u] as const;
      });
      setLines((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(measure);
    watch.observe(surface);
    // The things joined move too: a late web font widens a card without resizing the surface around it.
    for (const el of surface.querySelectorAll("[data-gesture]")) watch.observe(el);
    let gone = false;
    void document.fonts?.ready.then(() => !gone && measure());
    return () => {
      gone = true;
      watch.disconnect();
    };
  });
  return (
    <svg ref={ref} aria-hidden className="pointer-events-none absolute inset-0 size-full overflow-visible">
      {arrows && (
        <marker id={marker} viewBox="0 0 10 10" refX={9} refY={5} markerWidth={5} markerHeight={5} orient="auto">
          <path d="M0 0L10 5L0 10z" className="fill-primary" />
        </marker>
      )}
      {lines.map(
        (l, i) =>
          l && (
            <line
              key={`${pairs[i]?.join("-")}-${i}`}
              data-connector={pairs[i]?.join(" ")}
              x1={l[0]}
              y1={l[1]}
              x2={l[2]}
              y2={l[3]}
              pathLength={1}
              className={`draw-on ${tones?.[i] ?? "stroke-primary"}`}
              strokeWidth={3}
              markerEnd={arrows ? `url(#${marker})` : undefined}
            />
          ),
      )}
    </svg>
  );
}
