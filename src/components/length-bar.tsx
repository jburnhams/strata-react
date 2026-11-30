import { cn } from "../lib/utils";

// A thing drawn to a length, on a frame every tile shares: the picture of longer, shorter and taller. Year 1 asks a
// learner to compare lengths and heights ("long/short, longer/shorter, tall/short, double/half", national curriculum,
// mathematics, Year 1, measurement) and to measure them; Flashtap (2026-11-30) asks which is longest or tallest. Shaped
// that way because:
// - Every bar is drawn in the same frame (`max` units long), so bars on different tiles compare by eye as they would
//   laid side by side; a picture drawn to fill its tile would make every one the same size.
// - Three looks (`look`): a ribbon, a pencil (a thing with a point, the picture classrooms use) and a row or tower of
//   cubes, which is how a length is first measured, by counting the cubes it takes.
// - `upright` stands it up, for taller and shorter.
// - An `img` named in words ("A ribbon 6 cubes long", "A tower of 4 cubes"); pass `label` when the length is the answer.

/** How a `LengthBar` is drawn: a ribbon, a pencil, or cubes in a row (or a tower when upright). */
export type LengthLook = "ribbon" | "pencil" | "cubes";

/** Props of `LengthBar`. */
export type LengthBarProps = {
  /** How long it is, in units (cubes), from 1 to `max`. */
  length: number;
  /** The frame's length in units, the same on every bar that is compared; 10 by default. */
  max?: number;
  /** A ribbon, a pencil or cubes; a ribbon by default. */
  look?: LengthLook;
  /** Stand it up (taller and shorter) rather than lay it along. */
  upright?: boolean;
  /** What a screen reader hears; by default what it is and how long, in cubes. */
  label?: string;
  /** Layout at the call site (its width; the drawing keeps its proportions). */
  className?: string;
};

const SPAN = 184; // the frame inside a 200 view, 8 each side
const THICK = 30;

function Along({ length, max, look }: { length: number; max: number; look: LengthLook }) {
  const unit = SPAN / max;
  const w = unit * length;
  const y = 100 - THICK / 2;
  if (look === "cubes")
    return Array.from({ length }, (_, i) => (
      <rect key={i} x={8 + i * unit} y={100 - unit / 2} width={unit} height={unit} className="fill-primary" />
    ));
  if (look === "pencil") {
    const tip = Math.min(unit * 1.2, w / 2);
    return (
      <>
        <path
          d={`M8 ${y} L${8 + w - tip} ${y} L${8 + w} 100 L${8 + w - tip} ${y + THICK} L8 ${y + THICK} Z`}
          className="fill-secondary-9"
        />
        <path d={`M${8 + w - tip} ${y} L${8 + w - tip} ${y + THICK}`} className="fill-none" />
        <path
          d={`M${8 + w - tip * 0.35} ${100 - THICK * 0.17} L${8 + w} 100 L${8 + w - tip * 0.35} ${100 + THICK * 0.17} Z`}
          className="fill-foreground"
        />
      </>
    );
  }
  return <rect x={8} y={y} width={w} height={THICK} rx={6} className="fill-primary" />;
}

/** Something drawn to a length (a ribbon, a pencil or cubes) on a frame shared by every bar compared. */
export function LengthBar({ length, max = 10, look = "ribbon", upright = false, label, className }: LengthBarProps) {
  if (!Number.isInteger(length) || length < 1 || length > max)
    throw new RangeError(`length must be a whole number from 1 to ${max}, not ${length}`);
  const cubes = `${length} cube${length === 1 ? "" : "s"}`;
  const said =
    label ??
    (look === "cubes"
      ? upright
        ? `A tower of ${cubes}`
        : `A row of ${cubes}`
      : `A ${look} ${cubes} ${upright ? "tall" : "long"}`);
  return (
    <svg viewBox="0 0 200 200" role="img" aria-label={said} className={cn("block aspect-square w-full", className)}>
      {/* Upright grows from the bottom: turned a quarter about the centre, the start of the frame is at the foot. */}
      <g
        transform={upright ? "rotate(-90 100 100)" : undefined}
        strokeWidth={3}
        strokeLinejoin="round"
        className="stroke-foreground"
        data-length={length}
      >
        <Along length={length} max={max} look={look} />
      </g>
    </svg>
  );
}
