import { RotateCw } from "lucide-react";
import { cn } from "../lib/utils";
import { numberWord } from "../lib/number-words";
import { IconButton } from "./button";

// An array: rows by columns of dots, with a control to turn it (issue #508, Flashtap's biggest single maths gap:
// commutativity and the multiplication tables). `EqualGroups` shows "groups of", a heap in outlines; an array shows the
// same product as a rectangle, and turning it shows that three rows of four and four rows of three are the same twelve.
// Shaped that way because:
// - Rows are the first number: "three rows of four" is `rows={3} columns={4}`, so the words and the picture agree and a
//   learner reads multiplication left to right as the classroom does.
// - The turn is a real turn: the dots go from `rows x columns` to `columns x rows` and the picture's width and height
//   swap, so the rectangle visibly stays the same rectangle on its side. `rotated` is the app's (it records which way
//   the learner last saw it); `onRotate` makes the control appear, so a read-only picture has no button.
// - Dots are `primary`, with a thin gap after every fifth row and column only when `fives` is on, so a long row is
//   read as five and five rather than counted one by one (the same help `TenFrame` gives).
// - It is a picture, like `DotArrangement`: an `img` named in words ("Three rows of four, twelve in all"), and a round
//   asking for the total passes its own `label` so the name never gives it away. A product above 100 is refused.
// - The control is an `IconButton` (its label is required, so it can never be unnamed), not a drawn arrow in the SVG:
//   it is a control with focus and a name, and the picture stays one `img`.

const MAX_SIDE = 10;
const PITCH = 14;
const R = 5;
const FIVE_GAP = 6;

/** Props of `ArrayGrid`. */
export type ArrayGridProps = {
  /** Rows, 1 to 10: the first number, "three rows of four". */
  rows: number;
  /** Dots in each row, 1 to 10. */
  columns: number;
  /** Drawn turned a quarter: `columns` rows of `rows` dots, the same dots on their side. Default false. */
  rotated?: boolean;
  /** Shows the turn control and is called when it is pressed; the app flips `rotated`. Without it the picture has no control. */
  onRotate?: () => void;
  /** The control's name; default "Turn the array". */
  rotateLabel?: string;
  /** A slightly wider gap after every fifth row and column, so a long row reads as fives. Default false. */
  fives?: boolean;
  /** What a screen reader hears for the picture; by default "Three rows of four, twelve in all". */
  label?: string;
  /** Layout at the call site (the picture's width; it keeps its proportions). */
  className?: string;
};

/** An array in words: "Three rows of four, twelve in all". */
export function arrayWords(rows: number, columns: number): string {
  const r = `${numberWord(rows) ?? rows} ${rows === 1 ? "row" : "rows"}`;
  const c = numberWord(columns) ?? String(columns);
  const t = numberWord(rows * columns) ?? String(rows * columns);
  return `${r[0]!.toUpperCase()}${r.slice(1)} of ${c}, ${t} in all`;
}

function offset(i: number, fives: boolean): number {
  return i * PITCH + (fives ? Math.floor(i / 5) * FIVE_GAP : 0);
}

/** Rows by columns of dots, optionally with a control that turns it on its side. */
export function ArrayGrid({
  rows,
  columns,
  rotated = false,
  onRotate,
  rotateLabel = "Turn the array",
  fives = false,
  label,
  className,
}: ArrayGridProps) {
  for (const [name, n] of [
    ["rows", rows],
    ["columns", columns],
  ] as const)
    if (!Number.isInteger(n) || n < 1 || n > MAX_SIDE)
      throw new RangeError(`${name} must be a whole number from 1 to ${MAX_SIDE}, not ${n}`);
  const [r, c] = rotated ? [columns, rows] : [rows, columns];
  const width = offset(c - 1, fives) + R * 2;
  const height = offset(r - 1, fives) + R * 2;
  const pad = 4;
  return (
    <div className={cn("inline-flex flex-col items-start gap-2", className)}>
      <svg
        viewBox={`0 0 ${width + pad * 2} ${height + pad * 2}`}
        role="img"
        aria-label={label ?? arrayWords(r, c)}
        // One unit is a fixed size, so turning the array swaps its drawn width and height and the dots stay the same size.
        style={{ width: `${(width + pad * 2) * 0.28}rem` }}
        className="block h-auto max-w-full"
      >
        {Array.from({ length: r }, (_, y) =>
          Array.from({ length: c }, (_, x) => (
            <circle
              key={`${y}-${x}`}
              cx={pad + R + offset(x, fives)}
              cy={pad + R + offset(y, fives)}
              r={R}
              className="fill-primary"
            />
          )),
        )}
      </svg>
      {onRotate && <IconButton icon={RotateCw} label={rotateLabel} variant="outline" onPress={onRotate} />}
    </div>
  );
}
