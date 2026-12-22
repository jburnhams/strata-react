import { cn } from "../lib/utils";

// A balance with a thing in each pan, tipped toward the heavier: the picture of heavier and lighter. Year 1 asks a
// learner to compare mass and weight ("heavy/light, heavier than, lighter than", national curriculum, mathematics,
// Year 1, measurement); Flashtap (2026-11-30) shows a balance and asks which is heavier. Shaped that way because:
// - A balance, not two pictures side by side: whether a thing is heavy is not in how big it looks (a balloon is big
//   and light, a stone small and heavy), and a balance shows the weighing itself. Level pans say "the same".
// - The things are pictures (an emoji or a short word), drawn as text in the pans, so any app's pictures fit.
// - An `img` named in words ("A balance: a stone on the left, a balloon on the right, the left side down"); an app
//   whose question is which side is down passes its own `label`.

/** Which side of a `Balance` is down: the heavier, or `level` for the same. */
export type BalanceSide = "left" | "right" | "level";

/** Props of `Balance`. */
export type BalanceProps = {
  /** The picture in the left pan (an emoji or a short word). */
  left: string;
  /** The picture in the right pan. */
  right: string;
  /** Which side is down: the heavier one, or `level`. */
  down: BalanceSide;
  /** What a screen reader hears; by default what is in each pan and which side is down. */
  label?: string;
  /** Layout at the call site (its width; the drawing keeps its proportions). */
  className?: string;
};

const TILT = 14; // degrees: plain to see, and the pans still clear the base
const ARM = 60; // the pans (32 either side of the beam's end) stay inside the view
const PIVOT: [number, number] = [100, 62];
const SWING = "motion-safe:transition-transform motion-safe:duration-500";
const round = (n: number) => Math.round(n * 100) / 100;

/** A balance with a picture in each pan, tipped toward the heavier side or level. */
export function Balance({ left, right, down, label, className }: BalanceProps) {
  const a = ((down === "left" ? -1 : down === "right" ? 1 : 0) * TILT * Math.PI) / 180;
  // The beam turns about the pivot; each pan hangs straight down from its end.
  const end = (side: -1 | 1): [number, number] => [
    round(PIVOT[0] + side * ARM * Math.cos(a)),
    round(PIVOT[1] + side * ARM * Math.sin(a)),
  ];
  const [lx, ly] = end(-1);
  const [rx, ry] = end(1);
  const said =
    label ??
    `A balance: ${left} on the left, ${right} on the right, ${down === "level" ? "level" : `the ${down} side down`}`;
  // Pans are drawn level and moved to the beam's ends, and the beam is turned, so a change of tilt swings
  // (motion-safe only; reduced motion jumps).
  const degrees = down === "left" ? -TILT : down === "right" ? TILT : 0;
  const pan = (x: number, y: number, thing: string, side: -1 | 1) => {
    const x0 = PIVOT[0] + side * ARM;
    return (
      <g
        data-side={side < 0 ? "left" : "right"}
        className={SWING}
        style={{ transform: `translate(${round(x - x0)}px, ${round(y - PIVOT[1])}px)` }}
      >
        <path
          d={`M${x0} ${PIVOT[1]} L${x0 - 28} ${PIVOT[1] + 52} M${x0} ${PIVOT[1]} L${x0 + 28} ${PIVOT[1] + 52}`}
          strokeWidth={2}
          className="stroke-muted-foreground"
        />
        <text
          x={x0}
          y={PIVOT[1] + 36}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={thing.length > 2 ? 14 : 34}
          className="fill-foreground font-sans"
        >
          {thing}
        </text>
        <path
          d={`M${x0 - 32} ${PIVOT[1] + 52} Q${x0} ${PIVOT[1] + 72} ${x0 + 32} ${PIVOT[1] + 52} Z`}
          strokeWidth={3}
          className="fill-card stroke-foreground"
        />
      </g>
    );
  };
  return (
    <svg
      viewBox="0 0 200 200"
      role="img"
      aria-label={said}
      className={cn("block aspect-square w-full", className)}
      data-down={down}
    >
      <g strokeLinejoin="round" strokeLinecap="round">
        <path
          d={`M${PIVOT[0]} ${PIVOT[1]} L${PIVOT[0]} 188 M70 188 L130 188`}
          strokeWidth={5}
          className="stroke-foreground"
        />
        <path
          d={`M${PIVOT[0] - ARM} ${PIVOT[1]} L${PIVOT[0] + ARM} ${PIVOT[1]}`}
          strokeWidth={5}
          className={cn("stroke-foreground", SWING)}
          style={{ transform: `rotate(${degrees}deg)`, transformOrigin: `${PIVOT[0]}px ${PIVOT[1]}px` }}
        />
        <circle cx={PIVOT[0]} cy={PIVOT[1]} r={6} className="fill-primary" />
        {pan(lx, ly, left, -1)}
        {pan(rx, ry, right, 1)}
      </g>
    </svg>
  );
}
