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
// - Jumps are arcs with an arrowhead where they land, over the line: counting on, counting back and counting in steps are
//   taught as jumps, and the arrow says which way. A jump's height follows its length, so a jump of five looks bigger
//   than a jump of one.
// - Theme roles only (`foreground` for the line and ticks, `primary` for marks and jumps), so dark mode needs nothing
//   extra.

const MAX_INTERVALS = 100;
const VIEW = 400; // width in view units; the picture scales to its container
const MARGIN = 24;
const LINE_Y = 60;
const TICK = 10;
const MARK = 8;
const JUMP_LOW = 16; // an arc's height over the line: a jump between close ticks is still seen to leave it
const JUMP_HIGH = 42;
const JUMP_FOOT = 7; // the gap between the line and an arc's feet, so the arrowhead is not on the tick
/** About the width of a letter or digit at 16 units high. */
const LETTER = 8;
const JUMP_TEXT = 20; // room over the picture for what a jump says

/** A mark on the line: a dot at `value`, with an optional word or numeral above it. */
export type NumberLineMark = {
  /** Where the mark sits: a whole number from `min` to `max`. */
  value: number;
  /** Text above the mark, if the picture should say something there. */
  label?: string;
};

/** A jump along the line, from one whole number to another: to a smaller one, it goes back. */
export type NumberLineJump = {
  from: number;
  to: number;
  /** Text over the jump, such as "+2". */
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
  /** Jumps to draw over the line, each between two different whole numbers on it. */
  jumps?: readonly NumberLineJump[];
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

/** A number line from `min` to `max` with a tick at each whole number, numbered every `labelEvery`, with `marks` on it and `jumps` over it. */
export function NumberLine({ min, max, marks = [], jumps = [], labelEvery, label, className }: NumberLineProps) {
  if (!Number.isInteger(min) || !Number.isInteger(max) || max <= min || max - min > MAX_INTERVALS)
    throw new RangeError(`min and max must be whole numbers with max above min, at most ${MAX_INTERVALS} apart`);
  for (const mark of marks)
    if (!Number.isInteger(mark.value) || mark.value < min || mark.value > max)
      throw new RangeError(`a mark must be a whole number from ${min} to ${max}, not ${mark.value}`);
  for (const { from, to } of jumps)
    if (![from, to].every((n) => Number.isInteger(n) && n >= min && n <= max) || from === to)
      throw new RangeError(`a jump must be between two whole numbers from ${min} to ${max}, not ${from} to ${to}`);
  // There and back again is one arc drawn over another, with both labels in one place: draw them as two lines.
  const spans = jumps.map(({ from, to }) => `${Math.min(from, to)} and ${Math.max(from, to)}`);
  const twice = spans.find((span, i) => spans.indexOf(span) !== i);
  if (twice !== undefined) throw new RangeError(`two jumps between ${twice} would be drawn over each other`);
  const step = labelEvery ?? (max - min <= 10 ? 1 : 10);
  if (!Number.isInteger(step) || step < 1) throw new RangeError("labelEvery must be a positive whole number");
  const x = (value: number) => MARGIN + ((value - min) / (max - min)) * (VIEW - MARGIN * 2);
  const rise = ({ from, to }: NumberLineJump) => Math.min(JUMP_HIGH, Math.max(JUMP_LOW, Math.abs(x(to) - x(from)) / 2));
  // A label sits on the top of its arc, so two arcs of one height whose middles are close (1 to 9, 2 to 8) write one over the other.
  const named = jumps.filter((jump) => jump.label);
  const half = (jump: NumberLineJump) => (String(jump.label).length * LETTER) / 2;
  named.forEach((a, i) => {
    const b = named
      .slice(0, i)
      .find(
        (c) =>
          Math.abs(x(a.from) + x(a.to) - x(c.from) - x(c.to)) / 2 < half(a) + half(c) &&
          Math.abs(rise(a) - rise(c)) < 16,
      );
    if (b) throw new RangeError(`the labels of ${b.from} to ${b.to} and ${a.from} to ${a.to} would be over each other`);
  });
  const ticks = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  const over = jumps.some((jump) => jump.label) ? JUMP_TEXT : 0;
  return (
    <svg
      viewBox={`0 ${-over} ${VIEW} ${LINE_Y + 50 + over}`}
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
      {jumps.map((jump, i) => {
        const { from, to, label: words } = jump;
        const [a, b] = [x(from), x(to)];
        const foot = LINE_Y - JUMP_FOOT;
        const high = rise(jump);
        return (
          <g key={`jump-${i}`} data-jump={`${from}-${to}`}>
            {/* A cubic's top is three quarters of the way to its handles. */}
            <path
              d={`M${a} ${foot} C${a} ${foot - high / 0.75} ${b} ${foot - high / 0.75} ${b} ${foot}`}
              fill="none"
              strokeWidth={3}
              strokeLinecap="round"
              className="stroke-primary"
            />
            <path d={`M${b - 6} ${foot - 7} L${b + 6} ${foot - 7} L${b} ${foot + 3} Z`} className="fill-primary" />
            {words && (
              <text x={(a + b) / 2} y={foot - high - 6} textAnchor="middle" fontSize={16} className="fill-foreground">
                {words}
              </text>
            )}
          </g>
        );
      })}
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
