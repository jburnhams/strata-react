import * as React from "react";
import { cn } from "../lib/utils";

// Pen gestures over a board of controls: ring things with a lasso, or draw a line from one to another (the coin-model
// MEP component's "pen-canvas (lasso, joins)"). `PenCanvas` was checked first: it draws and records on a scene of its
// own and cannot sit over React Aria controls. So this only watches pointers on its subtree and hands the path back:
// - A pen always draws; a finger or mouse draws while `active` (the board's "Draw with a finger" toggle), otherwise they
//   tap and drag as usual, which stays the keyboard and switch path.
// - While a pen is down touches do nothing (a resting palm); `pointercancel` drops the line.
// - A press that moves less than 12px is a tap and reaches the control under it.

/** A point of a gesture, in client px. */
export type InkPoint = readonly [number, number];

const TAP = 12;

/** Whether a point is inside a closed path. */
export function insidePath([x, y]: InkPoint, path: readonly InkPoint[]): boolean {
  let inside = false;
  path.forEach(([x0, y0], i) => {
    const [x1, y1] = path[(i + path.length - 1) % path.length]!;
    if (y0 > y !== y1 > y && x < ((x1 - x0) * (y - y0)) / (y1 - y0) + x0) inside = !inside;
  });
  return inside;
}

/** The `data-ink-id`s under `root` whose centres the path goes round, in document order. */
export function idsInside(root: Element, path: readonly InkPoint[]): string[] {
  return [...root.querySelectorAll<HTMLElement>("[data-ink-id]")]
    .filter((el) => {
      const r = el.getBoundingClientRect();
      return insidePath([r.left + r.width / 2, r.top + r.height / 2], path);
    })
    .map((el) => el.dataset.inkId!);
}

/** The `data-ink-id` whose box holds the point. */
export function idAt(root: Element, [x, y]: InkPoint): string | null {
  const hit = [...root.querySelectorAll<HTMLElement>("[data-ink-id]")].find((el) => {
    const r = el.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  });
  return hit?.dataset.inkId ?? null;
}

/** Watches for drawn lines over its children. */
export function InkGesture({
  onStroke,
  active = false,
  disabled = false,
  className,
  children,
}: {
  onStroke: (path: readonly InkPoint[], root: HTMLElement) => void;
  /** Fingers and mice draw too. */
  active?: boolean;
  disabled?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const root = React.useRef<HTMLDivElement>(null);
  const stroke = React.useRef<{ pointer: number; points: InkPoint[]; drawn: boolean } | null>(null);
  const pen = React.useRef(false);
  const swallow = React.useRef(false);
  const [line, setLine] = React.useState<string | null>(null);
  const pressed = React.useRef<EventTarget | null>(null);
  const cancelling = React.useRef(false);

  // The press reaches the control under it, as a tap must; once it is a line, a `pointercancel` takes it back from the
  // control (React Aria's press and `usePickPlace`'s drag both end on one).
  const takeBack = (pointerId: number, pointerType: string) => {
    const target = pressed.current;
    pressed.current = null;
    if (!target) return;
    const Made = typeof PointerEvent === "function" ? PointerEvent : Event;
    cancelling.current = true;
    target.dispatchEvent(new Made("pointercancel", { bubbles: true, pointerId, pointerType } as PointerEventInit));
    cancelling.current = false;
  };

  const end = () => {
    stroke.current = null;
    setLine(null);
  };

  return (
    <div
      ref={root}
      className={cn("relative", active && !disabled && "touch-none", className)}
      onPointerDownCapture={(e) => {
        swallow.current = false;
        if (disabled || e.button > 0) return;
        const isPen = e.pointerType === "pen";
        if (isPen) pen.current = true;
        else if (e.pointerType === "touch" && pen.current) {
          e.stopPropagation();
          swallow.current = true;
          return;
        }
        if (!isPen && !active) return;
        pressed.current = e.target;
        stroke.current = { pointer: e.pointerId, points: [[e.clientX, e.clientY]], drawn: false };
      }}
      onPointerMove={(e) => {
        const s = stroke.current;
        if (!s || s.pointer !== e.pointerId) return;
        s.points.push([e.clientX, e.clientY]);
        if (!s.drawn) {
          const [x0, y0] = s.points[0]!;
          if (Math.hypot(e.clientX - x0, e.clientY - y0) <= TAP) return;
          s.drawn = true;
          takeBack(e.pointerId, e.pointerType);
          e.currentTarget.setPointerCapture?.(e.pointerId);
        }
        const r = root.current!.getBoundingClientRect();
        setLine(s.points.map(([x, y]) => `${x - r.left},${y - r.top}`).join(" "));
      }}
      onPointerUp={(e) => {
        if (e.pointerType === "pen") pen.current = false;
        const s = stroke.current;
        if (!s || s.pointer !== e.pointerId) return;
        // A ring comes back to where it began, so how far it got counts, not where it ended.
        const [x0, y0] = s.points[0]!;
        s.points.push([e.clientX, e.clientY]);
        end();
        if (!s.drawn && !s.points.some(([x, y]) => Math.hypot(x - x0, y - y0) > TAP)) return;
        takeBack(e.pointerId, e.pointerType);
        swallow.current = true;
        onStroke(s.points, root.current!);
      }}
      onPointerCancel={(e) => {
        if (cancelling.current) return;
        if (e.pointerType === "pen") pen.current = false;
        if (stroke.current?.pointer === e.pointerId) end();
      }}
      onClickCapture={(e) => {
        // The click a browser sends after a drawn line is not a tap.
        if (!swallow.current) return;
        swallow.current = false;
        e.stopPropagation();
        e.preventDefault();
      }}
    >
      {children}
      {line && (
        <svg aria-hidden data-ink className="pointer-events-none absolute inset-0 size-full overflow-visible">
          <polyline
            points={line}
            fill="none"
            strokeWidth={4}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="stroke-primary"
          />
        </svg>
      )}
    </div>
  );
}
