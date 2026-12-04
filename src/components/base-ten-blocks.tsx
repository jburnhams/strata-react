import { cn } from "../lib/utils";
import { numberWord } from "../lib/number-words";

// Base-ten blocks: a tens rod for each ten and a unit square for each one, so a two-digit number is drawn as the
// quantity it is and place value is seen, not only written. Learning-research's place-value and magnitude work
// (`exercises/catalog/maths-ks1.json`, `place_value_magnitude_line`) uses it before the number line. Shaped that way because:
// - Tens are long rods of ten, ones are single squares: a child sees that a ten is ten ones before any numeral is read.
// - The rods come first, left to right, then the ones in rows of five, so a number reads in the order it is written.
// - Limited to nine tens and nine ones: a number with two digits, the range place value is taught in; a bigger picture
//   would be a different lesson.
// - Named in words ("Three tens and four ones"); `label` when the number is the answer.
// - Theme roles only: the rods and squares are `primary`, their lines the ink.

const MAX_DIGIT = 9;
const UNIT = 14; // one unit square
const ROD_W = UNIT;
const ROD_H = UNIT * 10;
const GAP = 8;
const MARGIN = 10;
const ONES_PER_ROW = 5;

/** Props of `BaseTenBlocks`. */
export type BaseTenBlocksProps = {
  /** Tens rods: 0 to 9. */
  tens: number;
  /** Unit squares: 0 to 9. */
  ones: number;
  /** What a screen reader hears; by default the number in words. */
  label?: string;
  /** Layout at the call site (its width; the picture keeps its proportions). */
  className?: string;
};

/** The number in words: "three tens and four ones"; singular at one, "no tens" and "no ones" at zero. */
export function baseTenWords(tens: number, ones: number): string {
  const t = tens === 0 ? "" : `${numberWord(tens) ?? tens} ${tens === 1 ? "ten" : "tens"}`;
  const o = `${numberWord(ones) ?? ones} ${ones === 1 ? "one" : "ones"}`;
  if (tens === 0 && ones === 0) return "Zero";
  if (tens === 0) return `${o[0].toUpperCase()}${o.slice(1)}`;
  return ones === 0 ? `${t[0].toUpperCase()}${t.slice(1)}` : `${t[0].toUpperCase()}${t.slice(1)} and ${o}`;
}

/** Tens rods then unit squares, drawn to show a two-digit number. */
export function BaseTenBlocks({ tens, ones, label, className }: BaseTenBlocksProps) {
  for (const [name, n] of [
    ["tens", tens],
    ["ones", ones],
  ] as const)
    if (!Number.isInteger(n) || n < 0 || n > MAX_DIGIT)
      throw new RangeError(`${name} must be a whole number from 0 to ${MAX_DIGIT}, not ${n}`);
  const onesRows = Math.ceil(ones / ONES_PER_ROW);
  const rodsWidth = tens * (ROD_W + GAP);
  const onesWidth = Math.min(ones, ONES_PER_ROW) * (UNIT + 4);
  const width = MARGIN * 2 + Math.max(rodsWidth + onesWidth, UNIT * 2);
  const height = MARGIN * 2 + Math.max(tens > 0 ? ROD_H : 0, onesRows * (UNIT + 4));
  const rods = Array.from({ length: tens }, (_, i) => (
    <g key={`rod-${i}`}>
      <rect
        x={MARGIN + i * (ROD_W + GAP)}
        y={MARGIN}
        width={ROD_W}
        height={ROD_H}
        rx={2}
        strokeWidth={2}
        className="fill-primary stroke-primary"
      />
      {Array.from({ length: 9 }, (_, k) => (
        <line
          key={`seg-${k}`}
          x1={MARGIN + i * (ROD_W + GAP)}
          x2={MARGIN + i * (ROD_W + GAP) + ROD_W}
          y1={MARGIN + (k + 1) * UNIT}
          y2={MARGIN + (k + 1) * UNIT}
          strokeWidth={1}
          className="stroke-card"
        />
      ))}
    </g>
  ));
  const oneSquares = Array.from({ length: ones }, (_, i) => (
    <rect
      key={`one-${i}`}
      x={MARGIN + rodsWidth + (i % ONES_PER_ROW) * (UNIT + 4)}
      y={MARGIN + Math.floor(i / ONES_PER_ROW) * (UNIT + 4)}
      width={UNIT}
      height={UNIT}
      rx={2}
      strokeWidth={2}
      className="fill-card stroke-primary"
    />
  ));
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={label ?? baseTenWords(tens, ones)}
      className={cn("block w-full", className)}
    >
      {rods}
      {oneSquares}
    </svg>
  );
}
