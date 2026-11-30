import type { ReactNode } from "react";
import { cn } from "../lib/utils";

// A digital clock showing one time, the other half of "a configurable clock component with variety of face options -
// digital vs analogue" (Flashtap's owner, 2026-11-29): a learner who reads an analogue clock is asked to match it to
// the digits on an oven or a phone, and key stage 2 asks for 12- and 24-hour times. Shaped that way because:
// - It is a picture, like `ClockFace`: an `img` named with the time as it is written ("3:45 pm", `digitalTime`), and an
//   app asking "What time is it?" passes its own `label`.
// - Three faces people know (`face`): the seven segments of an alarm clock or a cooker, lit over the faint unlit ones
//   (an "8" still shows its shape, which is how such a clock is read); the tiles of a flip clock; and plain figures
//   (a phone). Every face is drawn in SVG, each character in its own place, so it fills its width as `ClockFace` does
//   and two clocks side by side match in size; the figures are tabular, so "11:11" and "10:08" take the same room.
// - `hour12` (on by default, as a learner meets it first) drops the leading zero ("3:45"); 24-hour times keep it
//   ("03:45", "15:45"), as they are written. `period` adds am or pm, `seconds` a third pair.
// - Theme roles only: lit segments and figures in the foreground ink, unlit ones `muted`, flip tiles in the ink with
//   the background colour for the figures, so dark mode needs nothing extra. No motion: a time shown is still.

/** A `DigitalClock`'s face: seven segments (an alarm clock), flip tiles, or plain figures (a phone). */
export type DigitalClockStyle = "segments" | "flip" | "plain";

/** Every digital face, in the order a gallery shows them. */
export const DIGITAL_CLOCK_STYLES: readonly DigitalClockStyle[] = ["segments", "flip", "plain"];

/** Options of `digitalTime` (and the matching props of `DigitalClock`). */
export type DigitalTimeOptions = {
  /** A 12-hour clock (3:45), not a 24-hour one (15:45); on by default. */
  hour12?: boolean;
  /** Write am or pm after a 12-hour time; off by default. */
  period?: boolean;
  /** The seconds, written as a third pair. */
  seconds?: number;
};

const two = (n: number) => String(n).padStart(2, "0");

/** The hour a clock shows: 1 to 12 on a 12-hour clock (0 is 12), 0 to 23 on a 24-hour one. */
function shownHour(hours: number, hour12: boolean): number {
  const h = ((Math.floor(hours) % 24) + 24) % 24;
  return hour12 ? h % 12 || 12 : h;
}

/**
 * A time as a digital clock writes it: "3:45" on a 12-hour clock, "15:45" or "03:45" on a 24-hour one, "3:45 pm"
 * with `period`, "3:45:09" with `seconds`. Hours are 0 to 23, so 15 is "3:45 pm" and 0 is "12:00 am".
 */
export function digitalTime(hours: number, minutes: number, options: DigitalTimeOptions = {}): string {
  const { hour12 = true, period = false, seconds } = options;
  const h = shownHour(hours, hour12);
  const m = ((Math.floor(minutes) % 60) + 60) % 60;
  const time = `${hour12 ? h : two(h)}:${two(m)}${seconds === undefined ? "" : `:${two(((seconds % 60) + 60) % 60)}`}`;
  if (!hour12 || !period) return time;
  return `${time} ${((Math.floor(hours) % 24) + 24) % 24 < 12 ? "am" : "pm"}`;
}

/** Props of `DigitalClock`. */
export type DigitalClockProps = DigitalTimeOptions & {
  /** The hour, 0 to 23. */
  hours: number;
  /** The minutes, 0 to 59. */
  minutes: number;
  /** The clock's accessible name; the time as written (`digitalTime`) by default. Pass your own when it is the answer. */
  label?: string;
  /** The face; seven segments by default. */
  face?: DigitalClockStyle;
  /** Layout only, such as a width: the clock fills its width. */
  className?: string;
};

// Seven segments: a top, b upper right, c lower right, d bottom, e lower left, f upper left, g middle.
const DIGITS: Record<string, string> = {
  "0": "abcdef",
  "1": "bc",
  "2": "abged",
  "3": "abgcd",
  "4": "fgbc",
  "5": "afgcd",
  "6": "afgedc",
  "7": "abc",
  "8": "abcdefg",
  "9": "abcdfg",
};
const W = 40; // a digit's cell
const H = 72;
const T = 8; // a segment's thickness

/** A segment's hexagon: horizontal at height y from x0 to x1, or vertical at x from y0 to y1. */
function segment(id: string): string {
  const g = 1.5; // the gap where segments meet
  const horizontal = (y: number) => {
    const x0 = T / 2 + g;
    const x1 = W - T / 2 - g;
    return `${x0},${y} ${x0 + T / 2},${y - T / 2} ${x1 - T / 2},${y - T / 2} ${x1},${y} ${x1 - T / 2},${y + T / 2} ${x0 + T / 2},${y + T / 2}`;
  };
  const vertical = (x: number, y0: number, y1: number) => {
    const a = y0 + g;
    const b = y1 - g;
    return `${x},${a} ${x + T / 2},${a + T / 2} ${x + T / 2},${b - T / 2} ${x},${b} ${x - T / 2},${b - T / 2} ${x - T / 2},${a + T / 2}`;
  };
  const mid = H / 2;
  switch (id) {
    case "a":
      return horizontal(T / 2);
    case "g":
      return horizontal(mid);
    case "d":
      return horizontal(H - T / 2);
    case "f":
      return vertical(T / 2, T / 2, mid);
    case "b":
      return vertical(W - T / 2, T / 2, mid);
    case "e":
      return vertical(T / 2, mid, H - T / 2);
    default:
      return vertical(W - T / 2, mid, H - T / 2);
  }
}

/** One seven-segment digit at x: every segment drawn, the lit ones in ink and the rest faint, as on a real display. */
function SegmentDigit({ digit, x }: { digit: string; x: number }) {
  const lit = DIGITS[digit] ?? "";
  return (
    <g data-digit={digit} transform={`translate(${x} 0)`}>
      {[..."abcdefg"].map((s) => (
        <polygon
          key={s}
          points={segment(s)}
          data-lit={lit.includes(s) || undefined}
          className={lit.includes(s) ? "fill-foreground" : "fill-muted"}
        />
      ))}
    </g>
  );
}

const Colon = ({ x, h, r }: { x: number; h: number; r: number }) => (
  <g className="fill-foreground">
    <circle cx={x} cy={h * 0.3} r={r} />
    <circle cx={x} cy={h * 0.7} r={r} />
  </g>
);

/** The groups a clock writes, hours first: ["3", "45"] or ["15", "45", "09"]. */
function groups(hours: number, minutes: number, hour12: boolean, seconds?: number): string[] {
  const h = shownHour(hours, hour12);
  const out = [hour12 ? String(h) : two(h), two(((Math.floor(minutes) % 60) + 60) % 60)];
  if (seconds !== undefined) out.push(two(((seconds % 60) + 60) % 60));
  return out;
}

/** A digital clock showing one time: seven segments, flip tiles or plain figures. */
export function DigitalClock({
  hours,
  minutes,
  seconds,
  hour12 = true,
  period = false,
  label,
  face = "segments",
  className,
}: DigitalClockProps) {
  const parts = groups(hours, minutes, hour12, seconds);
  const pm = ((Math.floor(hours) % 24) + 24) % 24 >= 12 ? "pm" : "am";
  const showPeriod = hour12 && period;
  const name = label ?? digitalTime(hours, minutes, { hour12, period, seconds });
  let body: ReactNode;
  let width: number;
  let height: number;
  if (face === "segments") {
    // Each group right-aligned in cells of two, so "3:45" and "12:45" keep the colon where it is.
    const pad = 12;
    const step = W + 10;
    const colonW = 24;
    const items: ReactNode[] = [];
    let x = pad;
    parts.forEach((group, gi) => {
      if (gi > 0) {
        items.push(<Colon key={`c${gi}`} x={x + colonW / 2 - 5} h={H} r={5} />);
        x += colonW;
      }
      const cells = group.padStart(2, " ");
      [...cells].forEach((ch, ci) => {
        if (ch !== " ") items.push(<SegmentDigit key={`${gi}-${ci}`} digit={ch} x={x} />);
        x += step;
      });
    });
    const periodW = showPeriod ? 44 : 0;
    if (showPeriod)
      items.push(
        <text key="p" x={x + 4} y={18} fontSize={18} className="fill-foreground font-semibold uppercase">
          {pm}
        </text>,
      );
    width = x + periodW + pad - 10;
    height = H + pad * 2;
    body = (
      <>
        <rect
          x={1}
          y={1}
          width={width - 2}
          height={height - 2}
          rx={12}
          strokeWidth={2}
          className="fill-card stroke-border"
        />
        <g transform={`translate(0 ${pad}) skewX(-5)`}>{items}</g>
      </>
    );
  } else if (face === "flip") {
    const tileW = 100;
    const tileH = 104;
    const gap = 10;
    width = parts.length * tileW + (parts.length - 1) * gap;
    height = tileH;
    body = parts.map((group, gi) => {
      const x = gi * (tileW + gap);
      return (
        <g key={gi} data-tile={group}>
          <rect x={x} y={0} width={tileW} height={tileH} rx={12} className="fill-foreground" />
          <text
            x={x + tileW / 2}
            y={tileH / 2 + 2}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={70}
            className="fill-background font-semibold tabular-nums"
          >
            {group}
          </text>
          <line x1={x} y1={tileH / 2} x2={x + tileW} y2={tileH / 2} strokeWidth={3} className="stroke-card" />
          {gi === 0 && showPeriod && (
            <text x={x + 9} y={tileH - 10} fontSize={13} className="fill-background font-semibold uppercase">
              {pm}
            </text>
          )}
        </g>
      );
    });
  } else {
    // Plain figures, each in its own place: digits 40 apart, a colon 20, so the width never depends on the glyphs.
    const chars = parts.join(":");
    const items: ReactNode[] = [];
    let x = 0;
    for (const [i, ch] of [...chars].entries()) {
      const w = ch === ":" ? 20 : 40;
      items.push(
        <text
          key={i}
          x={x + w / 2}
          y={44}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={72}
          className="fill-foreground font-semibold tabular-nums"
        >
          {ch}
        </text>,
      );
      x += w;
    }
    if (showPeriod) {
      items.push(
        <text key="p" x={x + 8} y={68} fontSize={26} className="fill-muted-foreground font-semibold">
          {pm}
        </text>,
      );
      x += 48;
    }
    width = x;
    height = 88;
    body = items;
  }
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={name}
      data-face={face}
      className={cn("block w-56", className)}
    >
      {body}
    </svg>
  );
}
