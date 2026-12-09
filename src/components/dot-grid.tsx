import { Button as AriaButton } from "react-aria-components";
import { cn } from "../lib/utils";

// A shape copied by its corners on a dot grid (issue #510): the learner presses dots in order and the lines are drawn
// between them, closing back to the first. Shaped that way because:
// - It is the dot-grid half of "copy this shape": `StampGrid` copies by squares, this one by corners, which is how
//   shapes are drawn on square paper and how a polygon's vertices are named. The app owns `points` (controlled) and
//   checks them (strata-python `exercises.check_polygon`, which accepts any start corner and either direction).
// - A press on a free dot adds the next corner; a press on the last corner takes it back (so a slip is undone where it
//   was made); a dot already used further back is refused with no change, so a corner is never in a shape twice.
// - Dots are buttons in a labelled group named "Dot 3 across, 2 up, corner 1" or "free", so a screen reader walks the
//   grid by row; the shape is also said whole (`dotWords`: "A shape with 3 corners"), and a `target` is drawn beside
//   the grid, at its own scale, never pressable.
// - Theme roles only; the lines are `foreground`, the first corner is ringed and the last is `info`, so nothing is
//   told by colour alone.

/** A dot by its place: `[across, up]`, from the bottom left as on graph paper, 0 upward. */
export type Dot = readonly [number, number];

/** A shape in words: how many corners, and whether it is finished (3 or more corners join up). */
export function dotWords(points: readonly Dot[]): string {
  if (points.length === 0) return "No corners yet";
  if (points.length < 3) return `${points.length === 1 ? "One corner" : "Two corners"}, not a shape yet`;
  return `A shape with ${points.length} corners`;
}

/** Props of `DotGrid`. */
export type DotGridProps = {
  /** Names the grid: "Copy the shape". Required. */
  label: string;
  /** Dots across and up, 2 to 12 each. */
  columns: number;
  rows: number;
  /** The corners chosen, in order. The app owns them. */
  points: readonly Dot[];
  onChange: (points: readonly Dot[]) => void;
  /** A shape to copy, drawn beside the grid on its own dots. */
  target?: readonly Dot[];
  /** The round is over. */
  locked?: boolean;
  className?: string;
};

const GAP = 24;

function outline(points: readonly Dot[], rows: number, close: boolean): string {
  const xy = points.map(([x, y]) => `${x * GAP + GAP / 2},${(rows - 1 - y) * GAP + GAP / 2}`);
  return xy.join(" ") + (close && points.length > 2 ? ` ${xy[0]}` : "");
}

/** A grid of dots to join: corners pressed in order, the shape drawn between them. */
export function DotGrid({ label, columns, rows, points, onChange, target, locked = false, className }: DotGridProps) {
  if (![columns, rows].every((n) => Number.isInteger(n) && n >= 2 && n <= 12))
    throw new RangeError("a dot grid is 2 to 12 dots each way");
  for (const [x, y] of [...points, ...(target ?? [])])
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= columns || y >= rows)
      throw new RangeError(`the corner (${x}, ${y}) is off the grid`);
  const index = (x: number, y: number) => points.findIndex((p) => p[0] === x && p[1] === y);
  const press = (x: number, y: number) => {
    const i = index(x, y);
    if (i >= 0 && i === points.length - 1) onChange(points.slice(0, -1));
    else if (i < 0) onChange([...points, [x, y]]);
  };
  const w = columns * GAP;
  const h = rows * GAP;
  const drawn = (pts: readonly Dot[], cls: string, flag: string) =>
    pts.length > 1 ? (
      <polyline
        points={outline(pts, rows, true)}
        fill="none"
        strokeWidth={2}
        data-shape={flag}
        className={cn("stroke-foreground", cls)}
      />
    ) : null;
  return (
    <div className={cn("flex flex-wrap items-start gap-6", className)}>
      <div role="group" aria-label={label} className="relative" style={{ width: w, height: h }}>
        <svg aria-hidden viewBox={`0 0 ${w} ${h}`} className="absolute inset-0">
          {drawn(points, "", "made")}
        </svg>
        {Array.from({ length: rows }, (_, r) => rows - 1 - r).flatMap((y) =>
          Array.from({ length: columns }, (_, x) => {
            const i = index(x, y);
            return (
              <AriaButton
                key={`${x},${y}`}
                isDisabled={locked}
                onPress={() => press(x, y)}
                aria-label={`Dot ${x + 1} across, ${y + 1} up, ${i < 0 ? "free" : `corner ${i + 1}`}`}
                data-corner={i < 0 ? undefined : i + 1}
                style={{ left: x * GAP, top: (rows - 1 - y) * GAP, width: GAP, height: GAP }}
                className="absolute flex items-center justify-center rounded-pill"
              >
                <span
                  aria-hidden
                  className={cn(
                    "rounded-pill bg-foreground",
                    i < 0 ? "size-1.5" : "size-3",
                    i === 0 && "ring-2 ring-foreground ring-offset-1",
                    i > 0 && i === points.length - 1 && "bg-info",
                  )}
                />
              </AriaButton>
            );
          }),
        )}
      </div>
      <p role="status" className="type-body-sm text-muted-foreground">
        {dotWords(points)}
      </p>
      {target ? (
        <svg
          role="img"
          aria-label={`Shape to copy. ${dotWords(target)}: ${target.map(([x, y]) => `${x + 1} across, ${y + 1} up`).join("; ")}`}
          viewBox={`0 0 ${w} ${h}`}
          style={{ width: w, height: h }}
          className="rounded-surface border border-border"
        >
          {drawn(target, "stroke-muted-foreground", "target")}
          {target.map(([x, y], i) => (
            <circle
              key={i}
              cx={x * GAP + GAP / 2}
              cy={(rows - 1 - y) * GAP + GAP / 2}
              r={3}
              className="fill-muted-foreground"
            />
          ))}
        </svg>
      ) : null}
    </div>
  );
}
