import { cn } from "../lib/utils";

// A glass with water in it, filled to a level: the picture of full, empty and half full. Year 1 asks a learner to
// compare capacity and volume ("full/empty, more than, less than, half, half full, quarter", national curriculum,
// mathematics, Year 1, measurement); Flashtap (2026-11-30) asks which glass is fuller and finds the half-full one.
// Shaped that way because:
// - The same glass every time, so only the water differs, and a level is a share of the glass's height (a half-full
//   glass is filled to half its height; the glass is straight-sided enough that this reads as half).
// - The water is the `info` role's tint and ink (blue in the default look), so dark mode needs nothing here.
// - An `img` named "A glass, half full"; an app asking "Which glass is half full?" passes its own `label`.

/** Props of `FillLevel`. */
export type FillLevelProps = {
  /** How full the glass is, from 0 (empty) to 1 (full). */
  level: number;
  /** What a screen reader hears; by default the glass and how full ("A glass, half full"). */
  label?: string;
  /** Layout at the call site (its width; the drawing keeps its proportions). */
  className?: string;
};

const TOP = 20;
const BOTTOM = 185;
const round = (n: number) => Math.round(n * 100) / 100;
// The glass narrows a little to its base: 140 wide at the rim, 110 at the bottom.
const edge = (y: number) => {
  const t = (y - TOP) / (BOTTOM - TOP);
  return { left: round(30 + 15 * t), right: round(170 - 15 * t) };
};

/** How full a glass is, in words: "empty", "a quarter full", "half full", "three quarters full", "full", or "nearly
 * full" and "nearly empty" between. */
export function fillWords(level: number): string {
  if (level <= 0) return "empty";
  if (level >= 1) return "full";
  const near = (x: number) => Math.abs(level - x) < 0.04;
  if (near(0.25)) return "a quarter full";
  if (near(0.5)) return "half full";
  if (near(0.75)) return "three quarters full";
  if (level > 0.85) return "nearly full";
  if (level < 0.15) return "nearly empty";
  return level > 0.5 ? "more than half full" : "less than half full";
}

/** A glass filled to a level, from empty to full: the picture of capacity (fuller, half full, empty). */
export function FillLevel({ level, label, className }: FillLevelProps) {
  if (!(level >= 0 && level <= 1)) throw new RangeError(`level must be 0 to 1, not ${level}`);
  const surface = round(BOTTOM - (BOTTOM - TOP) * level);
  const w = edge(surface);
  const b = edge(BOTTOM);
  const t = edge(TOP);
  return (
    <svg
      viewBox="0 0 200 200"
      role="img"
      aria-label={label ?? `A glass, ${fillWords(level)}`}
      className={cn("block aspect-square w-full", className)}
    >
      <path
        d={`M${t.left} ${TOP} L${b.left} ${BOTTOM} L${b.right} ${BOTTOM} L${t.right} ${TOP} Z`}
        className="fill-card"
      />
      {level > 0 && (
        <>
          <path
            d={`M${w.left} ${surface} L${b.left} ${BOTTOM} L${b.right} ${BOTTOM} L${w.right} ${surface} Z`}
            className="fill-info-subtle"
            data-level={level}
          />
          <path d={`M${w.left} ${surface} L${w.right} ${surface}`} strokeWidth={3} className="stroke-info" />
        </>
      )}
      <path
        d={`M${t.left} ${TOP} L${b.left} ${BOTTOM} L${b.right} ${BOTTOM} L${t.right} ${TOP}`}
        strokeWidth={4}
        strokeLinejoin="round"
        className="fill-none stroke-foreground"
      />
    </svg>
  );
}
