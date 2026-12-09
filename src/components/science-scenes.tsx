import * as React from "react";
import { cn } from "../lib/utils";

// More scenes for the `Experiment` frame (issue #503): a post and its shadow, a magnet and what it picks up, a seedling
// and what it was given. Each is a function of `ran`, as `SinkFloat` is, so one frame holds any of them. Shaped that way:
// - A scene never moves on its own: before the run it shows the start and after it the end (reduced motion needs no case).
// - The rule that decides the end is the server's (strata-python `exercises.shadow`, `attracted`, `plant_outcome`); a scene
//   draws what it is given (`shadowOf` is the one pure rule here, the same sum, so the picture and the mark agree), and
//   never works out the answer from a hidden table.
// - Every scene is one `img` named in words for both states, so a learner who cannot see it hears what happened; nothing
//   is told by colour alone. Theme roles only; an app draws its own things (`draw`).

/** The length of a post's shadow (same units as `height`) with the sun `elevation` degrees up (above 0, to 90): low sun, long shadow. */
export function shadowOf(elevation: number, height: number): number {
  if (!(elevation > 0 && elevation <= 90)) throw new RangeError("the sun must be above the horizon, 0 to 90 degrees");
  return height / Math.tan((elevation * Math.PI) / 180);
}

/** Props of `SunShadow`. */
export type SunShadowProps = {
  /** Degrees of the sun above the horizon, above 0 to 90. */
  elevation: number;
  /** Which side the sun is on; the shadow falls on the other. */
  side: "left" | "right";
  /** Has the test been run? Before it the sun shows and the shadow does not. */
  ran: boolean;
  label?: string;
  className?: string;
};

const W = 200;
const GROUND = 80;
const POST = 40;

/** A post in the sun: where the sun is, and (after the run) the shadow it throws, long when the sun is low. */
export function SunShadow({ elevation, side, ran, label = "A post in the sun", className }: SunShadowProps) {
  const len = Math.min(shadowOf(elevation, POST), 90);
  const dir = side === "left" ? 1 : -1;
  const px = W / 2;
  const sun = {
    x: px - dir * 70 * Math.cos((elevation * Math.PI) / 180) - dir * 10,
    y: GROUND - 20 - 55 * Math.sin((elevation * Math.PI) / 180),
  };
  const high = elevation >= 60 ? "high" : elevation >= 30 ? "middle" : "low";
  const words = `${label}: the sun is ${high} on the ${side}${ran ? `, the shadow is ${len > 45 ? "long" : len > 20 ? "medium" : "short"} and falls to the ${side === "left" ? "right" : "left"}` : ""}`;
  return (
    <svg role="img" aria-label={words} viewBox={`0 0 ${W} 100`} className={cn("w-full max-w-md", className)}>
      <line x1={0} x2={W} y1={GROUND} y2={GROUND} className="stroke-border" strokeWidth={2} />
      <circle cx={sun.x} cy={sun.y} r={9} data-sun className="fill-warning" />
      <rect x={px - 2} y={GROUND - POST} width={4} height={POST} data-post className="fill-foreground" />
      {ran ? (
        <rect
          x={dir > 0 ? px : px - len}
          y={GROUND - 2}
          width={len}
          height={4}
          data-shadow={Math.round(len)}
          className="fill-muted-foreground"
        />
      ) : null}
    </svg>
  );
}

/** One thing to hold to the magnet. */
export type MagnetItem = { key: string; label: string; attracted: boolean; draw: React.ReactNode };

/** A magnet and the things to try: apart before the run, the ones it pulls stuck to it after. */
export function Magnets({
  items,
  ran,
  label = "A magnet",
  className,
}: {
  items: readonly MagnetItem[];
  ran: boolean;
  label?: string;
  className?: string;
}) {
  if (items.length === 0) throw new RangeError("Magnets needs something to try");
  const words = ran
    ? items.map((i) => `${i.label} ${i.attracted ? "sticks" : "does not stick"}`).join(", ")
    : items.map((i) => i.label).join(", ");
  return (
    <div
      role="img"
      aria-label={`${label}: ${words}`}
      className={cn("flex items-center gap-4 rounded-surface border border-border p-4", className)}
    >
      <div aria-hidden className="flex h-12 w-8 shrink-0 flex-col overflow-hidden rounded-control" data-magnet>
        <span className="flex-1 bg-danger" />
        <span className="flex-1 bg-info" />
      </div>
      <div aria-hidden className="flex flex-1 items-center justify-around type-title">
        {items.map((i) => (
          <span
            key={i.key}
            data-item={i.key}
            data-at={ran && i.attracted ? "stuck" : "apart"}
            className={cn("transition-state", ran && i.attracted ? "order-first -ml-2" : "order-last")}
          >
            {i.draw}
          </span>
        ))}
      </div>
    </div>
  );
}

/** What a seedling made of a week's water and light. */
export type PlantOutcome = "thrives" | "weak" | "dies";

/** Props of `PlantGrowth`. */
export type PlantGrowthProps = {
  /** What it was given: 0 none, 1 a little, 2 plenty. */
  water: 0 | 1 | 2;
  light: 0 | 1 | 2;
  /** How the week ended; the app's (strata-python `exercises.plant_outcome`). */
  outcome: PlantOutcome;
  ran: boolean;
  label?: string;
  className?: string;
};

const amount = ["no", "a little", "plenty of"] as const;
const HEIGHT = { thrives: 55, weak: 22, dies: 10 } as const;

/** A seedling in a pot with the water and light it is given, and (after the run) how it did. */
export function PlantGrowth({ water, light, outcome, ran, label = "A seedling", className }: PlantGrowthProps) {
  const words = `${label} with ${amount[water]} water and ${amount[light]} light${ran ? `: it ${outcome === "thrives" ? "grows tall" : outcome === "weak" ? "is small and weak" : "dies"}` : ""}`;
  const h = ran ? HEIGHT[outcome] : 18;
  return (
    <svg role="img" aria-label={words} viewBox="0 0 120 100" className={cn("w-full max-w-xs", className)}>
      <rect x={40} y={70} width={40} height={24} rx={4} className="fill-muted" />
      <rect
        x={59}
        y={70 - h}
        width={3}
        height={h}
        data-stem={ran ? outcome : "start"}
        className={ran && outcome === "dies" ? "fill-muted-foreground" : "fill-success"}
      />
      {ran && outcome !== "dies" ? (
        <ellipse cx={60} cy={70 - h} rx={outcome === "thrives" ? 14 : 7} ry={6} className="fill-success" />
      ) : null}
      {Array.from({ length: water }, (_, i) => (
        <circle key={`w${i}`} cx={14 + i * 12} cy={20} r={4} data-water className="fill-info" />
      ))}
      {Array.from({ length: light }, (_, i) => (
        <circle key={`l${i}`} cx={98 + i * 10} cy={14 + i * 4} r={5} data-light className="fill-warning" />
      ))}
    </svg>
  );
}
