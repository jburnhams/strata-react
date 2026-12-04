import { cn } from "../lib/utils";

// A ten frame: two rows of five cells, dots put in the top row left to right and then the bottom row. Learning-research
// (curricula, early number) names it with the rekenrek and the number line as the ways a child sees a number of dots
// that is not a scatter; five of the proposed exercises use it to show a number as five and some more, so a child
// learns a number's shape, not only its count. Shaped that way because:
// - Counts in order and only in order: the first five fill the top row, so "five and two" is a full top row and two
//   dots, and a round can show the bond to ten at a glance. Filling any other way would teach a different picture.
// - It is a picture, like `FractionShape`: an `img` named in words ("Seven dots on a ten frame"), and an app asking how
//   many dots pass its own `label` so the name never gives the answer away.
// - Two frames side by side show numbers to 20 with the same rule, so a bigger number is more of the same picture.
// - Theme roles only: the frame is the card colour with the ink's outline, the dots `primary`, so dark mode needs
//   nothing extra. Static: a picture to answer about, nothing moves.

/** Props of `TenFrame`. */
export type TenFrameProps = {
  /** Dots shown: 0 to 10 on one frame, 0 to 20 on two. */
  count: number;
  /** One frame (the default for up to ten dots) or two side by side (up to twenty). */
  frames?: 1 | 2;
  /** What a screen reader hears; by default the number of dots, in words. */
  label?: string;
  /** Layout at the call site (its width; the frame keeps its proportions). */
  className?: string;
};

const CELL = 40; // one cell in the view's units; the frame is 5 cells wide and 2 high, with a margin all round
const MARGIN = 10;
const GAP = 16; // between two frames
const DOT = 13;
const COLS = 5;
const ROWS = 2;

// Up to twenty, as a learner hears it: two frames hold twenty dots, so the words go that far.
const NUMBER_WORDS = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
  "twenty",
];

/** How a ten frame with `count` dots is said: "seven dots on a ten frame", "one dot", "no dots". */
export function tenFrameWords(count: number, frames: 1 | 2 = count > 10 ? 2 : 1): string {
  if (count === 0) return "No dots";
  const word = NUMBER_WORDS[count];
  return `${word[0].toUpperCase()}${word.slice(1)} dot${count === 1 ? "" : "s"} on ${frames === 1 ? "a ten frame" : "two ten frames"}`;
}

/** The cells of a frame, as the centre of each dot-sized cell in order: top row left to right, then the bottom row. */
function cellCentres(frame: number): [number, number][] {
  const originX = MARGIN + frame * (COLS * CELL + GAP);
  const out: [number, number][] = [];
  for (let row = 0; row < ROWS; row++)
    for (let col = 0; col < COLS; col++) out.push([originX + col * CELL + CELL / 2, MARGIN + row * CELL + CELL / 2]);
  return out;
}

/** A ten frame, or two side by side, with `count` dots placed in the standard order: the picture of a number to ten (or twenty). */
export function TenFrame({ count, frames, label, className }: TenFrameProps) {
  const n = frames ?? (count > 10 ? 2 : 1);
  if (!Number.isInteger(count) || count < 0 || count > n * 10)
    throw new RangeError(`count must be 0 to ${n * 10} on ${n} frame${n === 1 ? "" : "s"}, not ${count}`);
  const width = MARGIN * 2 + n * COLS * CELL + (n - 1) * GAP;
  const height = MARGIN * 2 + ROWS * CELL;
  const said = label ?? tenFrameWords(count, n);
  const cells = Array.from({ length: n }, (_, frame) => cellCentres(frame)).flat();
  return (
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={said} className={cn("block w-full", className)}>
      {Array.from({ length: n }, (_, frame) => {
        const x = MARGIN + frame * (COLS * CELL + GAP) - CELL / 4;
        return (
          <rect
            key={frame}
            x={x}
            y={MARGIN - CELL / 4}
            width={COLS * CELL + CELL / 2}
            height={ROWS * CELL + CELL / 2}
            rx={6}
            strokeWidth={3}
            className="fill-card stroke-foreground"
          />
        );
      })}
      {cells.map(([cx, cy], i) => (
        <circle
          key={i}
          cx={cx}
          cy={cy}
          r={DOT / 2 + 3}
          strokeWidth={2}
          data-filled={i < count || undefined}
          className={i < count ? "fill-primary stroke-primary" : "fill-muted stroke-foreground"}
        />
      ))}
    </svg>
  );
}
