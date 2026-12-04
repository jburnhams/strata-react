import { cn } from "../lib/utils";
import { numberWord } from "../lib/number-words";

// A rekenrek: two rods of ten beads, counted from the left and then along the bottom rod. Learning-research's rekenrek
// exercise (`exercises/leaves/rekenrek_flash_and_slide.md`) uses it to show a number as five and some more without
// counting by ones. Shaped that way because:
// - It is the ten frame's rule on two rods: the first five beads of each rod sit together with a gap after them, so
//   "five and three" reads as one slid group and a bond to ten or twenty is at a glance. The gap is the anchor, not a
//   colour: a picture that needs a red and a white bead would be a second rule to learn.
// - Counting order is fixed: the top rod fills before the bottom one, the same order as the ten frame, so a child who
//   knows one picture knows the other.
// - It is a picture like `TenFrame`: an `img` named in words, and an app asking how many beads pass its own `label`
//   so the name never gives the answer away. Static, theme roles only (`primary` for the slid beads).

const BEADS = 10; // on each rod
const RODS = 2;
const BEAD = 9; // radius
const PITCH = 24; // centre to centre along a rod
const GROUP_GAP = 12; // the gap after the first five beads of each rod
const MARGIN = 12;

/** Props of `Rekenrek`. */
export type RekenrekProps = {
  /** Beads slid across: 0 to 20. The top rod fills first, from the left, then the bottom rod. */
  count: number;
  /** What a screen reader hears; by default the number of beads, in words. */
  label?: string;
  /** Layout at the call site (its width; the picture keeps its proportions). */
  className?: string;
};

/** The number of beads in words: "seven beads on a rekenrek"; above twenty, the numeral. */
export function rekenrekWords(count: number): string {
  if (count === 0) return "No beads on a rekenrek";
  const word = numberWord(count) ?? String(count);
  return `${word[0].toUpperCase()}${word.slice(1)} bead${count === 1 ? "" : "s"} on a rekenrek`;
}

/** The x of a bead's centre along its rod: the gap after the fifth bead pushes the rest right. */
function beadX(index: number): number {
  return MARGIN + BEAD + index * PITCH + (index >= 5 ? GROUP_GAP : 0);
}

/** A rekenrek with `count` beads slid across, drawn the way a child sees them: two rods, the slid beads filled. */
export function Rekenrek({ count, label, className }: RekenrekProps) {
  if (!Number.isInteger(count) || count < 0 || count > BEADS * RODS)
    throw new RangeError(`count must be 0 to ${BEADS * RODS}, not ${count}`);
  const rodLength = beadX(BEADS - 1) + BEAD + MARGIN;
  const rodY = (rod: number) => MARGIN + BEAD + rod * (BEAD * 2 + 18);
  const height = rodY(RODS - 1) + BEAD + MARGIN;
  return (
    <svg
      viewBox={`0 0 ${rodLength} ${height}`}
      role="img"
      aria-label={label ?? rekenrekWords(count)}
      className={cn("block w-full", className)}
    >
      {Array.from({ length: RODS }, (_, rod) => (
        <line
          key={`rod-${rod}`}
          x1={MARGIN / 2}
          x2={rodLength - MARGIN / 2}
          y1={rodY(rod)}
          y2={rodY(rod)}
          strokeWidth={3}
          className="stroke-foreground"
        />
      ))}
      {Array.from({ length: BEADS * RODS }, (_, i) => {
        const rod = Math.floor(i / BEADS);
        const slid = i < count;
        return (
          <circle
            key={i}
            cx={beadX(i % BEADS)}
            cy={rodY(rod)}
            r={BEAD}
            strokeWidth={2}
            data-filled={slid ? "" : undefined}
            className={slid ? "fill-primary stroke-primary" : "fill-card stroke-foreground"}
          />
        );
      })}
    </svg>
  );
}
