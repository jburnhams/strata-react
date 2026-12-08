import { cn } from "../lib/utils";
import { numberWord } from "../lib/number-words";

// Base-ten blocks: a tens rod for each ten and a unit square for each one, so a two-digit number is drawn as the
// quantity it is and place value is seen, not only written. Learning-research's place-value and magnitude work
// (`exercises/catalog/maths-ks1.json`, `place_value_magnitude_line`) uses it before the number line. Shaped that way because:
// - Tens are long rods of ten, ones are single squares: a child sees that a ten is ten ones before any numeral is read.
// - The rods come first, left to right, then the ones in rows of five, so a number reads in the order it is written.
// - Limited to nine tens and nine ones: a number with two digits, the range place value is taught in; a bigger picture
//   would be a different lesson.
// - Options drawn side by side need one scale: the picture is fitted to its own blocks, so thirty drawn beside
//   twenty-four would be blown up to the same width and a bigger number would look smaller. `room` names the most the
//   set will show (nine tens and nine ones at most), and each picture takes the space of that many, blocks at the left.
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
  /**
   * The most tens and ones any picture in a set will show. Every picture then has the space of that many and the same
   * scale, so options drawn side by side are comparable; without it the picture is fitted to its own blocks.
   */
  room?: { tens: number; ones: number };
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
export function BaseTenBlocks({ tens, ones, room, label, className }: BaseTenBlocksProps) {
  for (const [name, n] of [
    ["tens", tens],
    ["ones", ones],
  ] as const)
    if (!Number.isInteger(n) || n < 0 || n > MAX_DIGIT)
      throw new RangeError(`${name} must be a whole number from 0 to ${MAX_DIGIT}, not ${n}`);
  // The space is the room's when there is one (and never less than the blocks need), so a set shares one scale.
  // A room value that is not a finite number (NaN) counts as no room, so it never reaches the viewBox.
  const roomOf = (n: number | undefined) =>
    Number.isFinite(n) ? Math.min(MAX_DIGIT, Math.max(0, Math.trunc(n as number))) : 0;
  const roomTens = Math.max(tens, roomOf(room?.tens));
  const roomOnes = Math.max(ones, roomOf(room?.ones));
  const rodsWidth = tens * (ROD_W + GAP);
  const width =
    MARGIN * 2 +
    Math.max(
      rodsWidth + Math.min(ones, ONES_PER_ROW) * (UNIT + 4),
      roomTens * (ROD_W + GAP) + Math.min(roomOnes, ONES_PER_ROW) * (UNIT + 4),
      UNIT * 2,
    );
  const height = MARGIN * 2 + Math.max(roomTens > 0 ? ROD_H : 0, Math.ceil(roomOnes / ONES_PER_ROW) * (UNIT + 4));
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
