import type { ReactNode } from "react";
import { cn } from "../lib/utils";

// An analogue clock showing one time, in the faces people know: Flashtap's clock rounds first (its owner, 2026-11-29:
// the time and clocks after days and months; England's key stage 1 asks for o'clock, half past, quarter past and to,
// then five minutes, and for drawing the hands to show them), then "a configurable clock component with variety of
// face options ... different hands and markings, swiss railway, all the classics" (the owner, the same evening).
// Shaped that way because:
// - It is a picture, not a control: an `img` named with the time in words ("quarter past three", `clockWords`), as a
//   learner would say it, so a screen reader hears what a sighted learner reads off the hands. An app that is asking
//   "What time is it?" passes its own `label` ("A clock"), or the name would give the answer away. `SetClock` is the
//   control, drawn by this same face.
// - One face is a preset (`face`) of four parts, each of which can be set on its own: the numerals (arabic, Roman or
//   none) and which of them (`numbers`), the marks round the rim (`marks`), the hands (`hands`), and the minutes
//   written outside the rim (`minuteNumbers`). A learner's clock is made harder by taking parts away one at a time,
//   and a learner who can read the teaching clock is checked on the clocks on real walls, with the same component.
// - The teaching face (the default) tells the hands apart in two ways, not one: the hour hand short and thick in the
//   ink colour, the minute hand long and thinner in the one primary colour. Telling them apart is the first thing a
//   learner gets wrong, and colour alone fails a learner who cannot see it. The other faces keep the shapes their
//   originals have (the railway clock's bars, the classic clock's Breguet hands), as a real clock does, in ink.
// - On the teaching face the numbers sit near the rim and both hands stop inside them, so no hand ever covers a number
//   (the first draft's minute hand ran over the 12 at every o'clock, the time a learner reads first). The other faces
//   reach the minute track, as their originals do.
// - The hour hand moves between the numbers as the minutes pass (at half past three it is half way to 4), as on a
//   real clock: a hand parked on the 3 at 3:45 teaches the wrong thing and makes "quarter to four" unreadable. A
//   second hand is drawn only when `seconds` is given; the railway clock's ends in its red disc.
// - SVG in a 200-unit box that scales with its width (`className` sets it), so the numbers keep their size against
//   the face on a phone or a whiteboard; their size is in the box's units for that reason, not a type step. Minute
//   numbers outside the rim widen the box rather than shrink the numbers inside.
// - Theme roles only: the face is a card, the ink the foreground, the teaching minute hand the primary, the railway
//   disc `danger` (the theme's red, which is what the disc is) and any other second hand the `accent`; right in dark
//   mode with nothing extra. Numerals are in the theme's own face, so a screenshot never depends on a system font.
//   No motion: a time shown is still.

/** Which numbers a `ClockFace` draws: all twelve, only 12, 3, 6 and 9, or none. */
export type ClockNumbers = "all" | "quarters" | "none";

/** How a `ClockFace` writes its numbers: 1 to 12, I to XII (IIII at four, as clock dials write it) or not at all. */
export type ClockNumerals = "arabic" | "roman" | "none";

/**
 * The marks round a `ClockFace`'s rim: every minute, the hours only, a dot for each hour, the railway clock's bars,
 * a classic minute track between two rings, or none.
 */
export type ClockMarks = "minutes" | "hours" | "dots" | "bars" | "track" | "none";

/**
 * A `ClockFace`'s hands: `teaching` (short thick ink hour, long primary minute), `railway` (tapered bars), `breguet`
 * (thin, with a hollow ring near the tip), `sword` (pointed blades), `baton` (rounded bars) or `stick` (thin lines).
 */
export type ClockHands = "teaching" | "railway" | "breguet" | "sword" | "baton" | "stick";

/**
 * A whole analogue face: `teaching` (a classroom clock), `railway` (the Swiss station clock), `classic` (Roman
 * numerals, minute track, Breguet hands), `bauhaus` (fine numerals and ticks, stick hands), `aviator` (a pilot's
 * watch: a triangle at 12 and the minutes round the rim), `modern` (dots and batons) or `minimal` (the hands alone).
 */
export type ClockFaceStyle = "teaching" | "railway" | "classic" | "bauhaus" | "aviator" | "modern" | "minimal";

/** Every analogue face, in the order a gallery shows them. */
export const CLOCK_FACE_STYLES: readonly ClockFaceStyle[] = [
  "teaching",
  "railway",
  "classic",
  "bauhaus",
  "aviator",
  "modern",
  "minimal",
];

/** The parts a face is drawn from: what `face` presets and each prop overrides. */
export type ClockParts = {
  numerals: ClockNumerals;
  numbers: ClockNumbers;
  marks: ClockMarks;
  hands: ClockHands;
  minuteNumbers: boolean;
};

type Rim = "plain" | "bold" | "double" | "thin" | "none";
type Preset = ClockParts & { rim: Rim; numeralSize: number; numeralWeight: string; pip: boolean };

const PRESETS: Record<ClockFaceStyle, Preset> = {
  teaching: {
    numerals: "arabic",
    numbers: "all",
    marks: "minutes",
    hands: "teaching",
    minuteNumbers: false,
    rim: "plain",
    numeralSize: 20,
    numeralWeight: "font-semibold",
    pip: false,
  },
  railway: {
    numerals: "none",
    numbers: "all",
    marks: "bars",
    hands: "railway",
    minuteNumbers: false,
    rim: "bold",
    numeralSize: 20,
    numeralWeight: "font-semibold",
    pip: false,
  },
  classic: {
    numerals: "roman",
    numbers: "all",
    marks: "track",
    hands: "breguet",
    minuteNumbers: false,
    rim: "double",
    numeralSize: 15,
    numeralWeight: "font-normal",
    pip: false,
  },
  bauhaus: {
    numerals: "arabic",
    numbers: "all",
    marks: "minutes",
    hands: "stick",
    minuteNumbers: false,
    rim: "thin",
    numeralSize: 13,
    numeralWeight: "font-normal",
    pip: false,
  },
  aviator: {
    numerals: "arabic",
    numbers: "all",
    marks: "minutes",
    hands: "sword",
    minuteNumbers: true,
    rim: "bold",
    numeralSize: 21,
    numeralWeight: "font-bold",
    pip: true,
  },
  modern: {
    numerals: "none",
    numbers: "all",
    marks: "dots",
    hands: "baton",
    minuteNumbers: false,
    rim: "none",
    numeralSize: 20,
    numeralWeight: "font-semibold",
    pip: false,
  },
  minimal: {
    numerals: "none",
    numbers: "all",
    marks: "none",
    hands: "stick",
    minuteNumbers: false,
    rim: "thin",
    numeralSize: 20,
    numeralWeight: "font-semibold",
    pip: false,
  },
};

/** The parts a face is drawn from, once a preset and the props that override it are put together. */
export function clockParts(face: ClockFaceStyle = "teaching", over: Partial<ClockParts> = {}): ClockParts {
  const p = PRESETS[face];
  return {
    numerals: over.numerals ?? p.numerals,
    numbers: over.numbers ?? p.numbers,
    marks: over.marks ?? p.marks,
    hands: over.hands ?? p.hands,
    minuteNumbers: over.minuteNumbers ?? p.minuteNumbers,
  };
}

/** Props of `ClockFace`. */
export type ClockFaceProps = {
  /** The hour, 0 to 23 (a 12-hour face: 15 and 3 look the same). */
  hours: number;
  /** The minutes, 0 to 59. */
  minutes: number;
  /** The seconds, 0 to 59: given, a second hand is drawn. */
  seconds?: number;
  /** The clock's accessible name; the time in words (`clockWords`) by default. Pass your own when the time is the answer. */
  label?: string;
  /** The face: a preset of numerals, marks and hands; `teaching` by default. */
  face?: ClockFaceStyle;
  /** Which numbers are drawn; the face's own by default (all, where it has numerals). */
  numbers?: ClockNumbers;
  /** How the numbers are written; the face's own by default. */
  numerals?: ClockNumerals;
  /** The marks round the rim; the face's own by default. */
  marks?: ClockMarks;
  /** The hands; the face's own by default. */
  hands?: ClockHands;
  /** Write the minutes (05 to 55) outside the rim, for reading five minutes; the face's own by default. */
  minuteNumbers?: boolean;
  /** Draw the sixty minute marks as well as the twelve hour marks. Kept from 2.1.12; `marks` says more. */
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

/** Options of `clockWords`. */
export type ClockWordsOptions = {
  /**
   * Say which part of the day a 24-hour time falls in: "in the morning" (to 11:59), "in the afternoon" (12:01 to
   * 5:59 pm), "in the evening" (6 to 9:59 pm), "at night"; twelve o'clock is "midday" or "midnight".
   */
  dayPart?: boolean;
};

/** The part of the day a 24-hour time falls in, as `clockWords` says it with `dayPart`. */
export function dayPart(hours: number): "morning" | "afternoon" | "evening" | "night" {
  const h = ((Math.floor(hours) % 24) + 24) % 24;
  if (h >= 5 && h < 12) return "morning";
  if (h >= 12 && h < 18) return "afternoon";
  if (h >= 18 && h < 22) return "evening";
  return "night";
}

/**
 * A time as it is said in UK English on a 12-hour clock: "three o'clock", "half past three", "quarter to four",
 * "twenty-five past three", "seven minutes to four". The words a clock round speaks and a `ClockFace` is named by.
 * With `dayPart`, the hours are read as 0 to 23: "half past three in the afternoon", "twelve o'clock midnight".
 */
export function clockWords(hours: number, minutes: number, options: ClockWordsOptions = {}): string {
  const m = ((Math.round(minutes) % 60) + 60) % 60;
  const hour = (n: number) => WORDS[((n % 12) + 12) % 12] as string;
  let said: string;
  if (m === 0) said = `${hour(hours)} o’clock`;
  else if (m === 30) said = `half past ${hour(hours)}`;
  else {
    const past = m < 30;
    const n = past ? m : 60 - m;
    const amount = n === 15 ? "quarter" : (MINUTE_WORDS[n] ?? `${minuteWord(n)} minute${n === 1 ? "" : "s"}`);
    said = past ? `${amount} past ${hour(hours)}` : `${amount} to ${hour(hours + 1)}`;
  }
  if (!options.dayPart) return said;
  const h = ((Math.floor(hours) % 24) + 24) % 24;
  if (m === 0 && h === 12) return `${said} midday`;
  if (m === 0 && h === 0) return `${said} midnight`;
  const part = dayPart(h);
  return part === "night" ? `${said} at night` : `${said} in the ${part}`;
}

const ROMAN = ["XII", "I", "II", "III", "IIII", "V", "VI", "VII", "VIII", "IX", "X", "XI"];

/** A clock dial's Roman numeral for an hour, 1 to 12 (IIII at four, as dials write it, not IV). */
export function romanHour(n: number): string {
  return ROMAN[((n % 12) + 12) % 12] as string;
}

export const C = 100; // the centre of the 200-unit box

/** A point `r` from the centre at `deg` clockwise from 12. */
export function at(deg: number, r: number): { x: number; y: number } {
  const a = ((deg - 90) * Math.PI) / 180;
  return { x: C + r * Math.cos(a), y: C + r * Math.sin(a) };
}

/** The angles the hands point at, clockwise from 12: the hour hand between the numbers as the minutes pass. */
export function handAngles(
  hours: number,
  minutes: number,
  seconds = 0,
): { hour: number; minute: number; second: number } {
  const m = ((minutes % 60) + 60) % 60;
  const s = ((seconds % 60) + 60) % 60;
  return { hour: (((hours % 12) + 12) % 12) * 30 + m / 2, minute: m * 6, second: s * 6 };
}

/** Points along a hand drawn pointing at 12, `from` below the centre to `to` above it, as an SVG polygon. */
const poly = (pts: [number, number][]) => pts.map(([x, y]) => `${C + x},${C - y}`).join(" ");

/** One hand drawn pointing at 12 (the group around it turns it): its shape by style, ink by role. */
function handShape(style: ClockHands, which: "hour" | "minute"): ReactNode {
  const hour = which === "hour";
  switch (style) {
    case "teaching":
      return (
        <line
          x1={C}
          y1={C + 10}
          x2={C}
          y2={C - (hour ? 38 : 58)}
          strokeWidth={hour ? 9 : 5}
          strokeLinecap="round"
          className={hour ? "stroke-foreground" : "stroke-primary"}
        />
      );
    case "railway": {
      const [tail, tip, base, end] = hour ? [20, 54, 6, 4.5] : [22, 84, 4.5, 3.25];
      return (
        <polygon
          points={poly([
            [-base, -tail],
            [base, -tail],
            [end, tip],
            [-end, tip],
          ])}
          className="fill-foreground"
        />
      );
    }
    case "breguet": {
      const [len, ring] = hour ? [46, 30] : [74, 52];
      return (
        <g className="stroke-foreground">
          <line x1={C} y1={C + 14} x2={C} y2={C - ring + 5} strokeWidth={2.5} strokeLinecap="round" />
          <circle cx={C} cy={C - ring} r={5} strokeWidth={2.2} className="fill-card" />
          <line x1={C} y1={C - ring - 5} x2={C} y2={C - len} strokeWidth={hour ? 2.5 : 1.8} strokeLinecap="round" />
        </g>
      );
    }
    case "sword": {
      const [len, w] = hour ? [46, 6] : [74, 4.5];
      return (
        <polygon
          points={poly([
            [0, -12],
            [w, len * 0.3],
            [0, len],
            [-w, len * 0.3],
          ])}
          className="fill-foreground"
        />
      );
    }
    case "baton":
      return (
        <line
          x1={C}
          y1={C + 8}
          x2={C}
          y2={C - (hour ? 48 : 74)}
          strokeWidth={hour ? 8 : 6}
          strokeLinecap="round"
          className="stroke-foreground"
        />
      );
    case "stick":
      return (
        <line
          x1={C}
          y1={C + 12}
          x2={C}
          y2={C - (hour ? 50 : 80)}
          strokeWidth={hour ? 4.5 : 3}
          strokeLinecap="butt"
          className="stroke-foreground"
        />
      );
  }
}

/** The second hand: the railway clock's red disc, a fine accent line on any other face. */
function secondShape(style: ClockHands): ReactNode {
  if (style === "railway")
    return (
      <g className="fill-danger stroke-danger">
        <line x1={C} y1={C + 26} x2={C} y2={C - 58} strokeWidth={2.5} />
        <circle cx={C} cy={C - 58} r={9.5} />
        <circle cx={C} cy={C} r={3.5} />
      </g>
    );
  return (
    <g className="fill-accent stroke-accent">
      <line x1={C} y1={C + 18} x2={C} y2={C - 84} strokeWidth={1.4} />
      <circle cx={C} cy={C} r={3} />
    </g>
  );
}

/** A hand of a `ClockFace` or `SetClock`, turned to its angle: what `data-hand` and `data-angle` mark for tests. */
export function ClockHand({
  which,
  style,
  angle,
}: {
  which: "hour" | "minute" | "second";
  style: ClockHands;
  angle: number;
}) {
  return (
    <g data-hand={which} data-angle={angle} transform={`rotate(${angle} ${C} ${C})`}>
      {which === "second" ? secondShape(style) : handShape(style, which)}
    </g>
  );
}

/** The hub over the hands' ends: a cap in the hands' own ink. */
export function ClockHub({ hands }: { hands: ClockHands }) {
  if (hands === "railway") return <circle cx={C} cy={C} r={4} className="fill-foreground" />;
  if (hands === "breguet")
    return <circle cx={C} cy={C} r={4} strokeWidth={1.5} className="fill-card stroke-foreground" />;
  if (hands === "stick" || hands === "sword") return <circle cx={C} cy={C} r={4.5} className="fill-foreground" />;
  return <circle cx={C} cy={C} r={7} className="fill-foreground" />;
}

/** The rim and the face it holds. */
function Rim({ rim }: { rim: Rim }) {
  switch (rim) {
    case "plain":
      return <circle cx={C} cy={C} r={94} strokeWidth={6} className="fill-card stroke-border" />;
    case "bold":
      return <circle cx={C} cy={C} r={94} strokeWidth={6} className="fill-card stroke-foreground" />;
    case "double":
      return (
        <g className="stroke-foreground">
          <circle cx={C} cy={C} r={95} strokeWidth={2.5} className="fill-card" />
          <circle cx={C} cy={C} r={91} strokeWidth={0.8} fill="none" />
        </g>
      );
    case "thin":
      return <circle cx={C} cy={C} r={95} strokeWidth={1.5} className="fill-card stroke-foreground" />;
    case "none":
      return <circle cx={C} cy={C} r={96} className="fill-muted" />;
  }
}

/** The marks round the rim, each tagged `data-mark` with what it marks. */
function Marks({ marks }: { marks: ClockMarks }) {
  if (marks === "none") return null;
  if (marks === "dots")
    return (
      <g className="fill-foreground">
        {Array.from({ length: 12 }, (_, i) => {
          const p = at(i * 30, 84);
          return <circle key={i} data-mark="hour" cx={p.x} cy={p.y} r={i % 3 === 0 ? 5 : 3.2} />;
        })}
      </g>
    );
  if (marks === "bars")
    return (
      <g className="fill-foreground">
        {Array.from({ length: 60 }, (_, i) => {
          const hourMark = i % 5 === 0;
          const [w, from, to] = hourMark ? [7, 62, 89] : [2.6, 81, 89];
          return (
            <rect
              key={i}
              data-mark={hourMark ? "hour" : "minute"}
              x={C - w / 2}
              y={C - to}
              width={w}
              height={to - from}
              transform={`rotate(${i * 6} ${C} ${C})`}
            />
          );
        })}
      </g>
    );
  if (marks === "track")
    return (
      <g className="stroke-foreground">
        <circle cx={C} cy={C} r={87} strokeWidth={0.8} fill="none" />
        <circle cx={C} cy={C} r={80} strokeWidth={0.8} fill="none" />
        {Array.from({ length: 60 }, (_, i) => {
          const hourMark = i % 5 === 0;
          const outer = at(i * 6, 87);
          const inner = at(i * 6, 80);
          return (
            <line
              key={i}
              data-mark={hourMark ? "hour" : "minute"}
              x1={outer.x}
              y1={outer.y}
              x2={inner.x}
              y2={inner.y}
              strokeWidth={hourMark ? 2.6 : 0.8}
            />
          );
        })}
      </g>
    );
  const every = marks === "minutes";
  return (
    <g>
      {Array.from({ length: every ? 60 : 12 }, (_, k) => (every ? k : k * 5)).map((i) => {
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
    </g>
  );
}

/** The face without its hands: rim, marks, numerals, minute numbers. Shared with `SetClock`. */
export function ClockDial({ face = "teaching", parts }: { face?: ClockFaceStyle; parts: ClockParts }) {
  const preset = PRESETS[face];
  const shown = (n: number) =>
    parts.numerals !== "none" &&
    (parts.numbers === "all" || (parts.numbers === "quarters" && n % 3 === 0)) &&
    !(preset.pip && n === 12);
  const radius = parts.marks === "track" ? 66 : parts.marks === "bars" ? 50 : 70;
  return (
    <>
      <Rim rim={preset.rim} />
      <Marks marks={parts.marks} />
      {preset.pip && parts.numerals !== "none" && (
        <polygon
          data-mark="pip"
          points={`${C - 7},${C - 79} ${C + 7},${C - 79} ${C},${C - 66}`}
          className="fill-foreground"
        />
      )}
      {Array.from({ length: 12 }, (_, i) => i + 1)
        .filter(shown)
        .map((n) => {
          const p = at(n * 30, radius);
          return (
            <text
              key={n}
              x={p.x}
              y={p.y}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={parts.numerals === "roman" ? Math.min(preset.numeralSize, 15) : preset.numeralSize}
              className={cn("fill-foreground tabular-nums", preset.numeralWeight)}
            >
              {parts.numerals === "roman" ? romanHour(n) : n}
            </text>
          );
        })}
      {parts.minuteNumbers &&
        Array.from({ length: 12 }, (_, i) => i * 5).map((m) => {
          const p = at(m * 6, 108);
          return (
            <text
              key={`m${m}`}
              data-minute-number={m}
              x={p.x}
              y={p.y}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={12}
              className="fill-muted-foreground tabular-nums"
            >
              {String(m).padStart(2, "0")}
            </text>
          );
        })}
    </>
  );
}

/** The SVG box: wider when minute numbers are written outside the rim, so nothing inside shrinks. */
export const clockViewBox = (minuteNumbers: boolean) => (minuteNumbers ? "-22 -22 244 244" : "0 0 200 200");

/** An analogue clock showing one time, in a face people know (a classroom clock by default, its hands told apart). */
export function ClockFace({
  hours,
  minutes,
  seconds,
  label,
  face = "teaching",
  numbers,
  numerals,
  marks,
  hands,
  minuteNumbers,
  minuteMarks,
  className,
}: ClockFaceProps) {
  const preset = PRESETS[face];
  const parts = clockParts(face, {
    numbers,
    numerals,
    hands,
    minuteNumbers,
    marks: marks ?? (minuteMarks === false && preset.marks === "minutes" ? "hours" : undefined),
  });
  const angle = handAngles(hours, minutes, seconds);
  return (
    <svg
      viewBox={clockViewBox(parts.minuteNumbers)}
      role="img"
      aria-label={label ?? clockWords(hours, minutes)}
      data-face={face}
      className={cn("block aspect-square w-48", className)}
    >
      <ClockDial face={face} parts={parts} />
      <ClockHand which="hour" style={parts.hands} angle={angle.hour} />
      <ClockHand which="minute" style={parts.hands} angle={angle.minute} />
      {seconds !== undefined && <ClockHand which="second" style={parts.hands} angle={angle.second} />}
      <ClockHub hands={parts.hands} />
    </svg>
  );
}
