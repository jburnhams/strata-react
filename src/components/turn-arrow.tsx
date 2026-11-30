import { cn } from "../lib/utils";

// An arrow pointing one of four ways, and the turn that moves it: the picture of whole, half, quarter and
// three-quarter turns. Year 1 asks a learner to "describe position, direction and movement, including whole, half,
// quarter and three-quarter turns" (national curriculum, mathematics, Year 1, geometry); Flashtap (2026-11-30) shows an
// arrow and a turn and asks where it points after. Shaped that way because:
// - An arrow, not a picture of a thing: which way an arrow points is never in doubt, where a face or a car facing
//   "right" can be read either way.
// - The turn is drawn as a curved arrow round the outside, as far round as the turn goes (a quarter of the circle for
//   a quarter turn) and in its direction, so the drawing is the turn and not only its name.
// - An `img` named in words ("An arrow pointing up, turning a quarter turn clockwise"); pass `label` when the
//   direction or the turn is the answer.

/** Which way a `TurnArrow` points: up, right, down or left. */
export type Facing = "up" | "right" | "down" | "left";

/** A turn: how many quarters (1 to 4, 4 a whole turn) and which way. */
export type Turn = { quarters: 1 | 2 | 3 | 4; clockwise: boolean };

/** Props of `TurnArrow`. */
export type TurnArrowProps = {
  /** Which way the arrow points. */
  facing: Facing;
  /** A turn drawn round it, starting where the arrow points; none by default. */
  turn?: Turn;
  /** What a screen reader hears; by default where it points and the turn, in words. */
  label?: string;
  /** Layout at the call site (its width; the drawing keeps its proportions). */
  className?: string;
};

/** The four ways an arrow points, clockwise from up. */
export const FACINGS: readonly Facing[] = ["up", "right", "down", "left"];

const DEGREES: Record<Facing, number> = { up: 0, right: 90, down: 180, left: 270 };
const round = (n: number) => Math.round(n * 100) / 100;

/** Where an arrow points after a turn: up, a quarter turn clockwise, is right. */
export function turned(facing: Facing, turn: Turn): Facing {
  const step = turn.clockwise ? turn.quarters : -turn.quarters;
  return FACINGS[(((FACINGS.indexOf(facing) + step) % 4) + 4) % 4];
}

/** A turn as it is said: "a quarter turn clockwise", "a half turn", "a whole turn". A half or a whole turn ends in the
 * same place either way, so they are said without a direction. */
export function turnWords(turn: Turn): string {
  const size = ["", "a quarter turn", "a half turn", "a three-quarter turn", "a whole turn"][turn.quarters];
  if (turn.quarters === 2 || turn.quarters === 4) return size;
  return `${size} ${turn.clockwise ? "clockwise" : "anticlockwise"}`;
}

const R = 84; // the turn's circle, round the arrow

/** An arrow pointing up, right, down or left, with a turn drawn round it: the picture of quarter and half turns. */
export function TurnArrow({ facing, turn, label, className }: TurnArrowProps) {
  const said = label ?? `An arrow pointing ${facing}${turn ? `, turning ${turnWords(turn)}` : ""}`;
  let arc: { d: string; head: string } | null = null;
  if (turn) {
    // From just past where the arrow points, round by the turn (a whole turn stops short of closing the circle).
    const start = DEGREES[facing] + (turn.clockwise ? 12 : -12);
    const sweep = Math.min(turn.quarters * 90, 336) - 24;
    const end = start + (turn.clockwise ? sweep : -sweep);
    const at = (deg: number, r = R): [number, number] => {
      const t = (deg * Math.PI) / 180;
      return [round(100 + r * Math.sin(t)), round(100 - r * Math.cos(t))];
    };
    const [x0, y0] = at(start);
    const [x1, y1] = at(end);
    const large = sweep > 180 ? 1 : 0;
    // The head: a small triangle at the end, pointing along the circle.
    const back = end + (turn.clockwise ? -10 : 10);
    const [ox, oy] = at(back, R + 9);
    const [ix, iy] = at(back, R - 9);
    arc = {
      d: `M${x0} ${y0} A${R} ${R} 0 ${large} ${turn.clockwise ? 1 : 0} ${x1} ${y1}`,
      head: `M${x1} ${y1} L${ox} ${oy} L${ix} ${iy} Z`,
    };
  }
  return (
    <svg
      viewBox="0 0 200 200"
      role="img"
      aria-label={said}
      className={cn("block aspect-square w-full", className)}
      data-facing={facing}
    >
      <g transform={`rotate(${DEGREES[facing]} 100 100)`}>
        <path
          d="M100 30 L140 78 L114 78 L114 165 L86 165 L86 78 L60 78 Z"
          strokeWidth={4}
          strokeLinejoin="round"
          className="fill-primary stroke-foreground"
        />
      </g>
      {arc && (
        <g className="stroke-secondary-9">
          <path d={arc.d} strokeWidth={6} strokeLinecap="round" className="fill-none" />
          <path d={arc.head} strokeWidth={2} strokeLinejoin="round" className="fill-secondary-9" />
        </g>
      )}
    </svg>
  );
}
