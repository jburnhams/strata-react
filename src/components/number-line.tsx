import { cn } from "../lib/utils";
import { numberWord } from "../lib/number-words";

// A number line: a line of whole numbers with a tick for each, a number under every tick (or every `labelEvery`), and
// optional marks where a child is to see a number. Learning-research's number-line exercise
// (`exercises/leaves/number_line_frog_leap_arcade.md`) is a game, but a child answering "which is bigger" or "how far"
// needs the picture on its own. Shaped that way because:
// - Whole numbers only, one tick each, in order from `min` to `max`: the spacing is the magnitude, so a child reads
//   distance, not a count of ticks. Above 100 intervals the ticks would blur into a line, so the picture refuses.
// - Numbers under the ticks are words up to twenty ("seven") and numerals above, as the other counting pictures do, and
//   a mark is only the place the caller says. The app's question sits in its own words through `label`, so the name
//   never gives the answer away.
// - Theme roles only (`foreground` for the line and ticks, `primary` for marks), so dark mode needs nothing extra.

const MAX_INTERVALS = 100;
const VIEW = 400; // width in view units; the picture scales to its container
const MARGIN = 24;
const LINE_Y = 60;
const TICK = 10;
const MARK = 8;

/** A mark on the line: a dot at `value`, with an optional word or numeral above it. */
export type NumberLineMark = {
  /** Where the mark sits: a whole number from `min` to `max`. */
  value: number;
  /** Text above the mark, if the picture should say something there. */
  label?: string;
};

/** Props of `NumberLine`. */
export type NumberLineProps = {
  /** The first number on the line: a whole number. */
  min: number;
  /** The last number on the line: a whole number above `min`, at most 100 intervals away. */
  max: number;
  /** Marks to show, each a whole number from `min` to `max`. */
  marks?: readonly NumberLineMark[];
  /** Which ticks are numbered: every one by default up to ten intervals, every tenth above that. */
  labelEvery?: number;
  /** What a screen reader hears; by default the range, in words. */
  label?: string;
  /** Layout at the call site (its width; the picture keeps its proportions). */
  className?: string;
};

/** A whole number in words up to twenty, the numeral above. */
function spoken(n: number): string {
  return numberWord(n) ?? String(n);
}

/** A number line from `min` to `max` with a tick at each whole number, numbered every `labelEvery`, and `marks` on it. */
export function NumberLine({ min, max, marks = [], labelEvery, label, className }: NumberLineProps) {
  if (!Number.isInteger(min) || !Number.isInteger(max) || max <= min || max - min > MAX_INTERVALS)
    throw new RangeError(`min and max must be whole numbers with max above min, at most ${MAX_INTERVALS} apart`);
  for (const mark of marks)
    if (!Number.isInteger(mark.value) || mark.value < min || mark.value > max)
      throw new RangeError(`a mark must be a whole number from ${min} to ${max}, not ${mark.value}`);
  const step = labelEvery ?? (max - min <= 10 ? 1 : 10);
  if (!Number.isInteger(step) || step < 1) throw new RangeError("labelEvery must be a positive whole number");
  const x = (value: number) => MARGIN + ((value - min) / (max - min)) * (VIEW - MARGIN * 2);
  const ticks = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  return (
    <svg
      viewBox={`0 0 ${VIEW} ${LINE_Y + 50}`}
      role="img"
      aria-label={label ?? `A number line from ${spoken(min)} to ${spoken(max)}`}
      className={cn("block w-full", className)}
    >
      <line
        x1={MARGIN / 2}
        x2={VIEW - MARGIN / 2}
        y1={LINE_Y}
        y2={LINE_Y}
        strokeWidth={3}
        className="stroke-foreground"
      />
      {ticks.map((value) => (
        <line
          key={`tick-${value}`}
          x1={x(value)}
          x2={x(value)}
          y1={LINE_Y - TICK / 2}
          y2={LINE_Y + TICK / 2}
          strokeWidth={2}
          className="stroke-foreground"
        />
      ))}
      {ticks
        .filter((value) => (value - min) % step === 0)
        .map((value) => (
          <text
            key={`num-${value}`}
            x={x(value)}
            y={LINE_Y + 30}
            textAnchor="middle"
            fontSize={16}
            className="fill-foreground"
          >
            {value}
          </text>
        ))}
      {marks.map((mark) => (
        <g key={`mark-${mark.value}`}>
          <circle cx={x(mark.value)} cy={LINE_Y} r={MARK} className="fill-primary stroke-primary" strokeWidth={2} />
          {mark.label !== undefined && (
            <text x={x(mark.value)} y={LINE_Y - 18} textAnchor="middle" fontSize={16} className="fill-foreground">
              {mark.label}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}
