import * as React from "react";
import { Check } from "lucide-react";
import { Button as AriaButton } from "react-aria-components";
import { cn } from "../lib/utils";
import type { ChoiceState } from "./choice-grid";

// A picture with named regions to tap (issue #496): a map of the UK, the continents, a body, a flower, a church, a
// labelled house in another language. One component because they are one gesture: "tap Wales", "where is the elbow?",
// or, with the app's own labels beside it, "put this word on that part". Shaped that way because:
// - Regions are data (`id`, `label`, a shape in fractions of the picture: a rectangle, an ellipse or a polygon), so a
//   map, a body and a house are the same component and the same shapes strata-python's `exercises.check_hotspot`
//   judges, and the picture itself is the app's (`children`: an SVG or an `<img alt="">`).
// - Each region is a real button the size of its shape, clipped to it with `clip-path`, so it has a name, a Tab and
//   arrow path, Enter and Space, and a pointer that hits only inside the shape (a tap on the sea is not Wales). The
//   regions are in `GridList`-free order: Tab goes through them in the order given, the app's reading order.
// - The state of each region is the app's, like a `ChoiceGrid` tile's (`open`, `wrong`, `right`, `answer`, `picked`),
//   drawn as a tint and a mark as well as colour; wrong is neutral, never red, as in the early-years rounds. Once any
//   region is right or shown as the answer, the others stop (a round does not go on after its answer).
// - Names can be shown on the regions (`showNames`) or hidden, so "find Wales" does not print the answer on the map;
//   a `caption` shows the word a learner placed there, for a label round.
// - The picture is `role="img"` named by `label`, with the regions as a group of buttons inside it.

/** A region's outline, in fractions of the picture (0 to 1 across and down). */
export type HotspotShape =
  | { kind: "rect"; x0: number; y0: number; x1: number; y1: number }
  | { kind: "ellipse"; x: number; y: number; rx: number; ry: number }
  | { kind: "polygon"; points: readonly (readonly [number, number])[] };

/** One tappable region. */
export type HotspotRegion = {
  id: string;
  /** Its name, for a screen reader and for the type-ahead; shown on the map only when `showNames`. */
  label: string;
  shape: HotspotShape;
  /** A word placed here (a label round); drawn at the region's middle. */
  caption?: string;
};

/** Props of `Hotspots`. */
export type HotspotsProps = {
  /** Names the picture and the question: "Find Wales". Required. */
  label: string;
  regions: readonly HotspotRegion[];
  /** The picture: an SVG or an `<img alt="">`, drawn to fill the frame. */
  children: React.ReactNode;
  /** A region was pressed. */
  onChoose: (id: string) => void;
  /** Each region's state in the round; default every region `open`. The app owns the answer. */
  state?: (id: string) => ChoiceState;
  /** The word under a closed region, as `ChoiceGrid`'s `marks`, so a state is never colour alone; defaults say "Not this one", "Right", "The answer" and "Picked", and any can be replaced. */
  marks?: Partial<Record<Exclude<ChoiceState, "open">, string>>;
  /** Print each region's name on the map; default false (a find round must not give the answer). */
  showNames?: boolean;
  /** The picture's shape: width over height; default 1 (square). */
  aspect?: number;
  className?: string;
};

const DEFAULT_MARKS: Record<Exclude<ChoiceState, "open">, string> = {
  wrong: "Not this one",
  right: "Right",
  answer: "The answer",
  picked: "Picked",
};

function box(shape: HotspotShape): { x: number; y: number; w: number; h: number } {
  if (shape.kind === "rect") return { x: shape.x0, y: shape.y0, w: shape.x1 - shape.x0, h: shape.y1 - shape.y0 };
  if (shape.kind === "ellipse")
    return { x: shape.x - shape.rx, y: shape.y - shape.ry, w: shape.rx * 2, h: shape.ry * 2 };
  const xs = shape.points.map((p) => p[0]);
  const ys = shape.points.map((p) => p[1]);
  return {
    x: Math.min(...xs),
    y: Math.min(...ys),
    w: Math.max(...xs) - Math.min(...xs),
    h: Math.max(...ys) - Math.min(...ys),
  };
}

function clip(shape: HotspotShape, b: { x: number; y: number; w: number; h: number }): string {
  const pc = (n: number) => `${Math.round(n * 10000) / 100}%`;
  if (shape.kind === "rect") return "none";
  if (shape.kind === "ellipse") return "ellipse(50% 50% at 50% 50%)";
  return `polygon(${shape.points.map(([x, y]) => `${pc((x - b.x) / b.w)} ${pc((y - b.y) / b.h)}`).join(", ")})`;
}

function validate(r: HotspotRegion): void {
  const b = box(r.shape);
  const fine =
    [b.x, b.y, b.w, b.h].every((n) => Number.isFinite(n)) &&
    b.w > 0 &&
    b.h > 0 &&
    b.x >= 0 &&
    b.y >= 0 &&
    b.x + b.w <= 1.0001 &&
    b.y + b.h <= 1.0001;
  if (!fine) throw new RangeError(`region ${r.id} must sit inside the picture and have some size`);
  if (r.shape.kind === "polygon" && r.shape.points.length < 3)
    throw new RangeError(`region ${r.id}: a polygon needs at least three points`);
}

/** A picture with named regions, each a real button clipped to its shape: tap the one asked for. */
export function Hotspots({
  label,
  regions,
  children,
  onChoose,
  state = () => "open",
  marks: given = {},
  showNames = false,
  aspect = 1,
  className,
}: HotspotsProps) {
  const ids = new Set<string>();
  for (const r of regions) {
    if (ids.has(r.id)) throw new RangeError(`two regions are called ${r.id}`);
    ids.add(r.id);
    validate(r);
  }
  if (!(aspect > 0)) throw new RangeError("aspect must be above 0");
  // An entry left undefined keeps its default, so `{ wrong: undefined }` never drops the word from a name.
  const marks = { ...DEFAULT_MARKS, ...Object.fromEntries(Object.entries(given).filter(([, v]) => v !== undefined)) };
  const over = regions.some((r) => state(r.id) === "right" || state(r.id) === "answer");
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "relative w-full select-none overflow-hidden rounded-overlay border-2 border-border bg-card",
        className,
      )}
      style={{ aspectRatio: String(aspect) }}
    >
      <div aria-hidden className="absolute inset-0 [&>img]:size-full [&>img]:object-contain [&>svg]:size-full">
        {children}
      </div>
      {regions.map((r) => {
        const b = box(r.shape);
        const s = state(r.id);
        const mark = s === "open" ? undefined : marks[s];
        return (
          <AriaButton
            key={r.id}
            isDisabled={over || s !== "open"}
            onPress={() => onChoose(r.id)}
            aria-label={[r.label, r.caption, mark?.toLowerCase()].filter(Boolean).join(", ")}
            data-region={r.id}
            data-choice={s}
            style={{
              left: `${b.x * 100}%`,
              top: `${b.y * 100}%`,
              width: `${b.w * 100}%`,
              height: `${b.h * 100}%`,
              clipPath: clip(r.shape, b),
            }}
            className={cn(
              "absolute flex cursor-pointer flex-col items-center justify-center bg-transparent outline-offset-[-3px] transition-state hover:bg-primary/15 focus-visible:bg-primary/15 disabled:cursor-default disabled:hover:bg-transparent",
              s === "wrong" && "bg-muted/60",
              (s === "right" || s === "answer") && "bg-success-subtle/80 disabled:hover:bg-success-subtle/80",
              s === "picked" && "bg-primary/25",
            )}
          >
            {showNames && (
              <span aria-hidden className="type-label rounded-control bg-background/80 px-1">
                {r.label}
              </span>
            )}
            {r.caption && (
              <span aria-hidden data-caption className="type-label rounded-control bg-background/90 px-1 font-medium">
                {r.caption}
              </span>
            )}
            {mark && (
              <span aria-hidden className="type-caption flex items-center gap-1 rounded-control bg-background/90 px-1">
                {(s === "right" || s === "answer") && <Check className="size-3" />}
                {mark}
              </span>
            )}
          </AriaButton>
        );
      })}
    </div>
  );
}
