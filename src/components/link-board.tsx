import * as React from "react";
import { X } from "lucide-react";
import { Button as AriaButton, ToggleButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { usePickPlace } from "./use-pick-place";

// Things at places in a picture that the learner joins in pairs: the terminals of a circuit, the living things of a food
// web. Internal to `CircuitBench` and `FoodWeb`. Shaped that way because:
// - The gesture is `usePickPlace`'s, as on the other boards: two taps, the keyboard's Tab and Enter, or a drag from one
//   end to the other, with the line following the finger.
// - A join is data (`[from, to]`), the app's: the board only proposes the new list. Each join has its own remove button at
//   its middle, named in words, so undoing one needs no mode. A hidden list says every join, as the SVG says nothing to
//   a screen reader.
// - The lines are an SVG stretched over the box in fractions (`vector-effect` keeps their width), so the layout is the
//   same at any size; an arrow head is its own element turned by the angle in px, which stretching would skew.

export type LinkNode = {
  id: string;
  /** The accessible name, and the words used in "from X to Y". */
  name: string;
  /** The words for it in "from X to Y", when the name says more; default `name`. */
  word?: string;
  /** Where its middle is, in fractions of the board. */
  x: number;
  y: number;
  children: React.ReactNode;
};

export type Link = readonly [string, string];

export function LinkBoard({
  label,
  nodes,
  links,
  onChange,
  fixed = [],
  directed = false,
  wrong = [],
  locked = false,
  aspect = 4 / 3,
  nodeClass,
  linkWords,
  under,
}: {
  label: string;
  nodes: readonly LinkNode[];
  links: readonly Link[];
  /** Absent: the picture is only read. */
  onChange?: (links: Link[]) => void;
  /** Joins already there that cannot be removed. */
  fixed?: readonly Link[];
  directed?: boolean;
  /** Joins to mark as not right (the server's). */
  wrong?: readonly Link[];
  locked?: boolean;
  aspect?: number;
  nodeClass?: string;
  linkWords: (from: string, to: string) => string;
  /** Drawn under the lines, not interactive. */
  under?: React.ReactNode;
}) {
  const root = React.useRef<HTMLDivElement>(null);
  const [size, setSize] = React.useState({ w: aspect * 300, h: 300 });
  React.useLayoutEffect(() => {
    const el = root.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const see = new ResizeObserver(([e]) => {
      const { width, height } = e!.contentRect;
      if (width > 0 && height > 0) setSize({ w: width, h: height });
    });
    see.observe(el);
    return () => see.disconnect();
  }, []);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const same = (a: Link, b: Link) => (a[0] === b[0] && a[1] === b[1]) || (!directed && a[0] === b[1] && a[1] === b[0]);
  const all = [...fixed, ...links];
  const editable = onChange !== undefined && !locked;
  const accepts = (from: string, to: string) => from !== to && !all.some((l) => same(l, [from, to]));
  const pp = usePickPlace({
    locked: !editable,
    accepts,
    // The app may have taken an end away while it was held: a join to it is not proposed.
    onDrop: (from, to) => {
      if (byId.has(from) && byId.has(to)) onChange?.([...links, [from, to]]);
    },
  });
  const name = (id: string) => byId.get(id)!.word ?? byId.get(id)!.name;
  const held = editable && pp.held !== null ? byId.get(pp.held) : undefined;
  const box = root.current?.getBoundingClientRect();
  const tip =
    pp.drag && box && box.width > 0
      ? { x: (pp.drag.x - box.left) / box.width, y: (pp.drag.y - box.top) / box.height }
      : null;
  for (const [a, b] of all)
    if (!byId.has(a) || !byId.has(b))
      throw new RangeError(`A join goes ${a} → ${b}, and one of them is not on the board`);

  return (
    <div ref={root} role="group" aria-label={label} className="relative w-full" style={{ aspectRatio: String(aspect) }}>
      {under}
      <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full">
        {all.map(([a, b]) => {
          const from = byId.get(a)!;
          const to = byId.get(b)!;
          const bad = wrong.some((l) => same(l, [a, b]));
          return (
            <line
              key={JSON.stringify([a, b])}
              data-link={`${a} ${b}`}
              data-wrong={bad || undefined}
              x1={from.x * 100}
              y1={from.y * 100}
              x2={to.x * 100}
              y2={to.y * 100}
              strokeWidth={3}
              strokeDasharray={bad ? "8 6" : undefined}
              vectorEffect="non-scaling-stroke"
              className={bad ? "stroke-danger" : "stroke-foreground"}
            />
          );
        })}
        {tip && held && (
          <line
            data-rubber
            x1={held.x * 100}
            y1={held.y * 100}
            x2={tip.x * 100}
            y2={tip.y * 100}
            strokeWidth={3}
            vectorEffect="non-scaling-stroke"
            className="stroke-info"
          />
        )}
      </svg>
      {directed &&
        all.map(([a, b]) => {
          const from = byId.get(a)!;
          const to = byId.get(b)!;
          const angle = Math.atan2((to.y - from.y) * size.h, (to.x - from.x) * size.w);
          // Two thirds of the way, clear of the thing pointed at and of the remove button in the middle.
          return (
            <svg
              key={JSON.stringify([a, b])}
              aria-hidden
              viewBox="-6 -6 12 12"
              className="pointer-events-none absolute size-4 -translate-x-1/2 -translate-y-1/2"
              style={{
                left: `${(from.x + (to.x - from.x) * 0.68) * 100}%`,
                top: `${(from.y + (to.y - from.y) * 0.68) * 100}%`,
                rotate: `${angle}rad`,
              }}
            >
              <path data-arrow={`${a} ${b}`} d="M-5 -5 L6 0 L-5 5 Z" className="fill-foreground" />
            </svg>
          );
        })}
      {nodes.map((n) => {
        const open = held !== undefined && held.id !== n.id && accepts(held.id, n.id);
        const src = pp.source(n.id);
        const target = pp.target(n.id);
        return (
          <div
            key={n.id}
            ref={target.ref}
            data-node={n.id}
            onPointerDownCapture={editable ? src.onPointerDown : undefined}
            onDragStart={(e) => e.preventDefault()}
            className={cn("absolute z-10 -translate-x-1/2 -translate-y-1/2", editable && "touch-none")}
            style={{ left: `${n.x * 100}%`, top: `${n.y * 100}%` }}
          >
            <ToggleButton
              isSelected={held?.id === n.id}
              isDisabled={!editable}
              onClick={() => {
                if (pp.dragged()) return;
                if (open) target.onClick();
                else src.onClick();
              }}
              aria-label={held && held.id !== n.id ? linkWords(name(held.id), name(n.id)) : n.name}
              className={cn(
                "flex min-h-11 min-w-11 cursor-pointer flex-col items-center justify-center rounded-pill border-2 border-border bg-card text-card-foreground outline-offset-2 transition-state press selected:border-info selected:bg-info-subtle selected:ring-4 selected:ring-info disabled:cursor-default",
                open && "border-info",
                pp.drag?.over === n.id && "bg-info-subtle",
                nodeClass,
              )}
            >
              {n.children}
            </ToggleButton>
          </div>
        );
      })}
      {editable &&
        links.map((l) => {
          const from = byId.get(l[0])!;
          const to = byId.get(l[1])!;
          // Two arrows going opposite ways share a middle: each button steps to its own side of the line.
          const dx = (to.x - from.x) * size.w;
          const dy = (to.y - from.y) * size.h;
          const both = directed && all.some((x) => x[0] === l[1] && x[1] === l[0]);
          const step = both ? 18 / (Math.hypot(dx, dy) || 1) : 0;
          return (
            <AriaButton
              key={JSON.stringify(l)}
              onPress={() => onChange!(links.filter((x) => x !== l))}
              aria-label={`Remove: ${linkWords(name(l[0]), name(l[1]))}`}
              className="absolute z-20 flex size-7 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-pill border border-border bg-card text-card-foreground outline-offset-2 transition-state press after:absolute after:-inset-1 hover:border-danger"
              style={{
                left: `${((from.x + to.x) / 2) * 100}%`,
                top: `${((from.y + to.y) / 2) * 100}%`,
                marginLeft: -dy * step,
                marginTop: dx * step,
              }}
            >
              <X aria-hidden className="size-4" />
            </AriaButton>
          );
        })}
      {/* The lines are drawing only: every join, fixed or locked too, is also said here. */}
      {all.length > 0 && (
        <ul aria-label="Joins" className="sr-only">
          {all.map(([a, b]) => (
            <li key={JSON.stringify([a, b])}>
              {linkWords(name(a), name(b))}
              {wrong.some((l) => same(l, [a, b])) && ", not right"}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
