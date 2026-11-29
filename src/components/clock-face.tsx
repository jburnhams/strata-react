import { cn } from "../lib/utils";

// An analogue clock showing one time: Flashtap's clock rounds (its owner, 2026-11-29: the time and clocks after days
// and months; England's key stage 1 asks for o'clock, half past, quarter past and to, then five minutes, and for
// drawing the hands to show them). Shaped that way because:
// - It is a picture, not a control: an `img` named with the time in words ("quarter past three", `clockWords`), as a
//   learner would say it, so a screen reader hears what a sighted learner reads off the hands. An app that is asking
//   "What time is it?" passes its own `label` ("A clock"), or the name would give the answer away.
// - The hands differ in two ways, not one: the hour hand short and thick in the ink colour, the minute hand long and
//   thinner in the one primary colour. Telling them apart is the first thing a learner gets wrong, and colour alone
//   fails a learner who cannot see it.
// - The numbers sit near the rim and both hands stop inside them, so no hand ever covers a number (the first draft's
//   minute hand ran over the 12 at every o'clock, the time a learner reads first). The minute hand is still half as
//   long again as the hour hand.
// - The hour hand moves between the numbers as the minutes pass (at half past three it is half way to 4), as on a
//   real clock: a hand parked on the 3 at 3:45 teaches the wrong thing and makes "quarter to four" unreadable.
// - The numbers are a difficulty a step can take away (`numbers`): all twelve, the four quarters, or none, with the
//   hour marks drawn heavier so the face can still be read. The minute marks (`minuteMarks`) are for reading five
//   minutes and less.
// - SVG in a 200-unit box that scales with its width (`className` sets it), so the numbers keep their size against
//   the face on a phone or a whiteboard; their size is in the box's units for that reason, not a type step.
// - Theme roles only: the face is a card with a border, the numbers the foreground, so it is right in dark mode
//   with nothing extra. No motion: a time shown is still.
// Not a React Aria part: there is nothing to press. A clock whose hands are dragged to a time is a later control.

/** How many numbers a `ClockFace` draws: all twelve, only 12, 3, 6 and 9, or none. */
export type ClockNumbers = "all" | "quarters" | "none";

/** Props of `ClockFace`. */
export type ClockFaceProps = {
  /** The hour, 0 to 23 (a 12-hour face: 15 and 3 look the same). */
  hours: number;
  /** The minutes, 0 to 59. */
  minutes: number;
  /** The clock's accessible name; the time in words (`clockWords`) by default. Pass your own when the time is the answer. */
  label?: string;
  /** Which numbers are drawn; all by default. */
  numbers?: ClockNumbers;
  /** Draw the sixty minute marks as well as the twelve hour marks; on by default. */
  minuteMarks?: boolean;
  /** Layout only, such as a width: the clock fills its width and is square. */
  className?: string;
};

const WORDS = ["twelve", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven"];
const MINUTE_WORDS: Record<number, string> = { 5: "five", 10: "ten", 20: "twenty", 25: "twenty-five" };
const NUMBER_WORDS = [
  "",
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

/** "one" to "twenty-nine", for the minutes said as a number ("seven minutes past three"). */
function minuteWord(n: number): string {
  if (n <= 20) return NUMBER_WORDS[n] ?? String(n);
  return `twenty-${NUMBER_WORDS[n - 20]}`;
}

/**
 * A time as it is said in UK English on a 12-hour clock: "three o'clock", "half past three", "quarter to four",
 * "twenty-five past three", "seven minutes to four". The words a clock round speaks and a `ClockFace` is named by.
 */
export function clockWords(hours: number, minutes: number): string {
  const m = ((Math.round(minutes) % 60) + 60) % 60;
  const hour = (n: number) => WORDS[((n % 12) + 12) % 12] as string;
  if (m === 0) return `${hour(hours)} o’clock`;
  if (m === 30) return `half past ${hour(hours)}`;
  const past = m < 30;
  const n = past ? m : 60 - m;
  const amount = n === 15 ? "quarter" : (MINUTE_WORDS[n] ?? `${minuteWord(n)} minute${n === 1 ? "" : "s"}`);
  return past ? `${amount} past ${hour(hours)}` : `${amount} to ${hour(hours + 1)}`;
}

const C = 100; // the centre of the 200-unit box

/** A point `r` from the centre at `deg` clockwise from 12. */
function at(deg: number, r: number): { x: number; y: number } {
  const a = ((deg - 90) * Math.PI) / 180;
  return { x: C + r * Math.cos(a), y: C + r * Math.sin(a) };
}

/** An analogue clock showing one time, its hands telling hours from minutes by length, width and colour. */
export function ClockFace({ hours, minutes, label, numbers = "all", minuteMarks = true, className }: ClockFaceProps) {
  const m = ((minutes % 60) + 60) % 60;
  const hourAngle = (((hours % 12) + 12) % 12) * 30 + m / 2;
  const minuteAngle = m * 6;
  const shown = (n: number) => numbers === "all" || (numbers === "quarters" && n % 3 === 0);
  const marks = Array.from({ length: minuteMarks ? 60 : 12 }, (_, i) => (minuteMarks ? i : i * 5));
  const hand = (deg: number, length: number) => {
    const tip = at(deg, length);
    const tail = at(deg + 180, 10);
    return { x1: tail.x, y1: tail.y, x2: tip.x, y2: tip.y };
  };
  return (
    <svg
      viewBox="0 0 200 200"
      role="img"
      aria-label={label ?? clockWords(hours, minutes)}
      className={cn("block aspect-square w-48", className)}
    >
      <circle cx={C} cy={C} r={94} strokeWidth={6} className="fill-card stroke-border" />
      {marks.map((i) => {
        const hourMark = i % 5 === 0;
        const outer = at(i * 6, 89);
        const inner = at(i * 6, hourMark ? 82 : 86);
        return (
          <line
            key={i}
            data-mark={hourMark ? "hour" : "minute"}
            x1={outer.x}
            y1={outer.y}
            x2={inner.x}
            y2={inner.y}
            strokeWidth={hourMark ? 3.5 : 1.5}
            strokeLinecap="round"
            className={hourMark ? "stroke-foreground" : "stroke-muted-foreground"}
          />
        );
      })}
      {Array.from({ length: 12 }, (_, i) => i + 1)
        .filter(shown)
        .map((n) => {
          const p = at(n * 30, 70);
          return (
            <text
              key={n}
              x={p.x}
              y={p.y}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={20}
              className="fill-foreground font-semibold tabular-nums"
            >
              {n}
            </text>
          );
        })}
      <line
        data-hand="hour"
        data-angle={hourAngle}
        {...hand(hourAngle, 38)}
        strokeWidth={9}
        strokeLinecap="round"
        className="stroke-foreground"
      />
      <line
        data-hand="minute"
        data-angle={minuteAngle}
        {...hand(minuteAngle, 58)}
        strokeWidth={5}
        strokeLinecap="round"
        className="stroke-primary"
      />
      <circle cx={C} cy={C} r={7} className="fill-foreground" />
    </svg>
  );
}
