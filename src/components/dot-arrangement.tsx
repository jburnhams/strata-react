import { cn } from "../lib/utils";
import { numberWord } from "../lib/number-words";

// Dots drawn where they are given: a line, an array, a circle or a scatter, the same count laid out in a way a child
// counts by its shape. Learning-research's early-number plan asks for the arrangement to be a difficulty (P2): counting
// a line is not counting a scatter. Shaped that way because:
// - The layout is not made here. A random layout drawn in the browser changes on every render and every replay, so
//   the server computes the points from a seed (`arrange` in strata-python) and this component only draws them. A
//   round then repeats exactly, and the same points can be checked in a test.
// - Points are fractions of the picture (0 to 1, across and down), so the layout keeps its shape at any width.
// - It is a picture, like `FractionShape`: an `img` named in words, and an app asking how many dots passes its own
//   `label` so the name never gives the answer away.
// - Theme roles only: the dots `primary`, so dark mode needs nothing extra. Static: a picture to answer about.

/** A dot's place in the picture: across and down, each from 0 (the left or top edge) to 1 (the right or bottom edge). */
export type DotPoint = readonly [x: number, y: number];

/** Props of `DotArrangement`. */
export type DotArrangementProps = {
  /** Where each dot is, as fractions of the picture. Any count from 0 to 100; the points are drawn in the order given. */
  dots: readonly DotPoint[];
  /** What a screen reader hears; by default the number of dots, in words. */
  label?: string;
  /** Layout at the call site (its width; the picture is square). */
  className?: string;
};

const VIEW = 100;
const RADIUS = 4.5;
const MAX_DOTS = 100;

/** The number of dots in words: "one dot", "seven dots", "no dots"; above twenty, where no one counts by ear, the numeral. */
function dotWords(count: number): string {
  if (count === 0) return "No dots";
  const word = numberWord(count) ?? String(count);
  return `${word} dot${count === 1 ? "" : "s"}`;
}

/** A set of dots, drawn where they are given: the picture a counting round asks a child to count. */
export function DotArrangement({ dots, label, className }: DotArrangementProps) {
  if (dots.length > MAX_DOTS) throw new RangeError(`at most ${MAX_DOTS} dots, not ${dots.length}`);
  for (const [x, y] of dots)
    if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1))
      throw new RangeError(`a dot must be inside the picture, not (${x}, ${y})`);
  return (
    <svg
      viewBox={`0 0 ${VIEW} ${VIEW}`}
      role="img"
      aria-label={label ?? dotWords(dots.length)}
      className={cn("block aspect-square w-full", className)}
    >
      {dots.map(([x, y], i) => (
        <circle
          key={i}
          cx={round(RADIUS + x * (VIEW - 2 * RADIUS))}
          cy={round(RADIUS + y * (VIEW - 2 * RADIUS))}
          r={RADIUS}
          className="fill-primary"
        />
      ))}
    </svg>
  );
}

const round = (n: number) => Math.round(n * 100) / 100;
