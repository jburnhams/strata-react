import { FlipHorizontal2 } from "lucide-react";
import { cn } from "../lib/utils";
import { Toggle } from "./toggle";
import type { Stamp, StampCells } from "./stamp-grid";

// Shapes made of smaller shapes, and shapes folded on a line of symmetry (issue #510). `StampGrid` is where a learner
// makes or copies a picture; these two are where one is looked at. Shaped that way because:
// - `FoldMirror` answers "does it match when I fold it?", which is the test for a line of symmetry and the way a child
//   first meets one. The shape is a grid of stamps drawn as the app's own (`StampGrid`'s `Stamp`s); folded, only one
//   half is drawn, with each cell holding its own stamp and the stamp it lands on, and a cell where they differ is
//   marked in the `warning` role with a mark as well as colour. `foldMatches` is the pure test, so the picture and the
//   mark cannot disagree.
// - The fold is the app's (`folded`, controlled) with a `Toggle` beside it when `onFold` is given, because whether the
//   learner has folded yet is part of the round's state, and the name must not say "it matches" before they have.
// - `ShapeFigure` composes a figure from pieces on a grid (squares, rectangles, right triangles that point one of four
//   ways), either as the pieces they are (`outlined`: each piece with its border, to count or name them) or as one
//   silhouette (`merged`: no borders inside, to see the figure and find the pieces in it). Pieces are data (`x`, `y`,
//   `w`, `h`, a corner), so the same figure is a question both ways, and strata-python's checks work on the same data.
// - Both are pictures: an `img` named in words, and the fold's name never gives the answer.

/** Whether the shape is the same each side of its line: every cell equals its reflection. Vertical: a line down the middle (left and right swap); horizontal: across. */
export function foldMatches(cells: StampCells, axis: "vertical" | "horizontal"): boolean {
  return foldMisses(cells, axis).length === 0;
}

/** The cells in the folded half that do not land on the same stamp, as `[row, column]` in the half that is shown (left half for vertical, top half for horizontal). */
export function foldMisses(cells: StampCells, axis: "vertical" | "horizontal"): [number, number][] {
  const rows = cells.length;
  const columns = cells[0]?.length ?? 0;
  if (rows === 0 || columns === 0 || cells.some((r) => r.length !== columns))
    throw new RangeError("a shape needs at least one row and equal rows");
  // One row (or column) has no far side to fold onto, and would "match" with nothing compared.
  if ((axis === "horizontal" ? rows : columns) < 2)
    throw new RangeError(
      `a line ${axis === "vertical" ? "down the middle needs at least two columns" : "across needs at least two rows"}`,
    );
  const out: [number, number][] = [];
  const h = axis === "vertical" ? rows : Math.floor(rows / 2);
  const w = axis === "vertical" ? Math.floor(columns / 2) : columns;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const other = axis === "vertical" ? cells[y]![columns - 1 - x] : cells[rows - 1 - y]![x];
      if (cells[y]![x] !== other) out.push([y, x]);
    }
  return out;
}

/** Props of `FoldMirror`. */
export type FoldMirrorProps = {
  /** The shape, a stamp id (or `null` for blank) per cell. */
  cells: StampCells;
  stamps: readonly Stamp[];
  /** Where the line is: `vertical` down the middle, `horizontal` across. */
  axis: "vertical" | "horizontal";
  /** Show it folded: the half, each cell with the stamp it lands on, mismatches marked. Default false. */
  folded?: boolean;
  /** Makes a "Fold" toggle appear and is called with the new state. */
  onFold?: (folded: boolean) => void;
  /** Names the picture; by default "A shape with a line across it" (or "down the middle"), the same folded or not so it never says whether it matches. */
  label?: string;
  className?: string;
};

/** A shape with a line of symmetry drawn on it, which can be folded along the line to see whether each side lands on the other. */
export function FoldMirror({ cells, stamps, axis, folded = false, onFold, label, className }: FoldMirrorProps) {
  const rows = cells.length;
  const columns = cells[0]?.length ?? 0;
  const misses = foldMisses(cells, axis);
  const stampOf = (id: string | null) => stamps.find((s) => s.id === id);
  const shownRows = folded && axis === "horizontal" ? Math.floor(rows / 2) : rows;
  const shownCols = folded && axis === "vertical" ? Math.floor(columns / 2) : columns;
  const cell = (y: number, x: number) => {
    const here = cells[y]![x]!;
    const there = axis === "vertical" ? cells[y]![columns - 1 - x]! : cells[rows - 1 - y]![x]!;
    const missed = folded && misses.some(([my, mx]) => my === y && mx === x);
    return (
      <span
        key={`${y},${x}`}
        data-miss={missed || undefined}
        className={cn(
          "relative flex aspect-square items-center justify-center rounded-control border border-border bg-card [&>*>svg]:size-3/4",
          missed && "border-2 border-warning bg-warning-subtle",
        )}
      >
        <span className="flex size-full items-center justify-center [&>svg]:size-3/4">{stampOf(here)?.render}</span>
        {folded && (
          <span data-landed className="absolute inset-0 flex items-center justify-center opacity-60 [&>svg]:size-3/4">
            {stampOf(there)?.render}
          </span>
        )}
        {missed && (
          <span aria-hidden className="absolute right-0.5 top-0 type-caption text-warning">
            ×
          </span>
        )}
      </span>
    );
  };
  return (
    <div className={cn("flex w-fit flex-col gap-3", className)}>
      <div
        role="img"
        aria-label={label ?? `A shape with a line ${axis === "vertical" ? "down the middle" : "across"}`}
        className="relative w-56 max-w-full"
      >
        <div
          aria-hidden
          className="grid gap-0.5"
          style={{ gridTemplateColumns: `repeat(${shownCols}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: shownRows }, (_, y) => Array.from({ length: shownCols }, (_, x) => cell(y, x)))}
        </div>
        {!folded && (
          <span
            aria-hidden
            data-line
            className={cn(
              "pointer-events-none absolute border-dashed border-info",
              axis === "vertical" ? "inset-y-0 left-1/2 border-l-2" : "inset-x-0 top-1/2 border-t-2",
            )}
          />
        )}
      </div>
      {onFold && <Toggle label="Fold" pressed={folded} onChange={onFold} icon={FlipHorizontal2} />}
    </div>
  );
}

/** A piece of a figure: a rectangle (a square when `w` equals `h`) or a right triangle whose right angle is in `corner`, on a grid of unit cells. */
export type FigurePiece =
  | { shape: "rect"; x: number; y: number; w: number; h: number; tone?: number }
  | { shape: "triangle"; x: number; y: number; w: number; h: number; corner: "tl" | "tr" | "bl" | "br"; tone?: number };

/** Props of `ShapeFigure`. */
export type ShapeFigureProps = {
  /** The pieces, on a grid of whole units from the top left. */
  pieces: readonly FigurePiece[];
  /** `outlined` (default) draws each piece with its border, to count or name them; `merged` draws one silhouette, to find the pieces in it. */
  look?: "outlined" | "merged";
  /** What a screen reader hears; by default "A figure made of N pieces". */
  label?: string;
  className?: string;
};

const TONES = ["fill-primary/70", "fill-info/70", "fill-warning/70", "fill-success/70"];
const UNIT = 30;

function points(p: FigurePiece): string {
  const [x0, y0, x1, y1] = [p.x * UNIT, p.y * UNIT, (p.x + p.w) * UNIT, (p.y + p.h) * UNIT];
  if (p.shape === "rect") return `${x0},${y0} ${x1},${y0} ${x1},${y1} ${x0},${y1}`;
  const corners = {
    tl: [
      [x0, y0],
      [x1, y0],
      [x0, y1],
    ],
    tr: [
      [x1, y0],
      [x1, y1],
      [x0, y0],
    ],
    bl: [
      [x0, y1],
      [x0, y0],
      [x1, y1],
    ],
    br: [
      [x1, y1],
      [x0, y1],
      [x1, y0],
    ],
  } as const;
  return corners[p.corner].map((c) => c.join(",")).join(" ");
}

/** A figure made of smaller shapes on a grid, outlined piece by piece or as one silhouette. */
export function ShapeFigure({ pieces, look = "outlined", label, className }: ShapeFigureProps) {
  if (pieces.length === 0) throw new RangeError("a figure needs at least one piece");
  for (const p of pieces) {
    for (const n of [p.x, p.y, p.w, p.h])
      if (!Number.isInteger(n) || n < 0) throw new RangeError("a piece sits on whole units from the top left");
    if (p.w < 1 || p.h < 1) throw new RangeError("a piece is at least one unit each way");
  }
  const width = Math.max(...pieces.map((p) => p.x + p.w)) * UNIT;
  const height = Math.max(...pieces.map((p) => p.y + p.h)) * UNIT;
  const merged = look === "merged";
  return (
    <svg
      viewBox={`-2 -2 ${width + 4} ${height + 4}`}
      role="img"
      aria-label={label ?? `A figure made of ${pieces.length} piece${pieces.length === 1 ? "" : "s"}`}
      className={cn("block h-auto w-48", className)}
    >
      {pieces.map((p, i) => (
        <polygon
          key={i}
          points={points(p)}
          strokeWidth={merged ? 1.5 : 2}
          strokeLinejoin="round"
          className={cn(
            merged ? "fill-primary/70 stroke-primary/70" : cn(TONES[(p.tone ?? i) % TONES.length], "stroke-foreground"),
          )}
        />
      ))}
    </svg>
  );
}
