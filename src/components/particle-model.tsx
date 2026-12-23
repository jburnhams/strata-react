import * as React from "react";
import { cn } from "../lib/utils";
import { Checkbox } from "./checkbox";
import { ChoiceGroup } from "./field";

// The particle picture of a solid, a liquid and a gas, set by the learner (learning-research `museum_evidence_desk`,
// "Model a change of state"). Shaped that way because:
// - Three things, each its own choice (spacing, arrangement, motion), so a wrong one is seen on its own; the picture
//   follows the choices at once. The accepted description of each state is the server's (strata-python
//   `science.PARTICLE_STATES`); the model draws what it is set to and never says which state that is.
// - Positions come from a fixed table, not chance, so a picture is the same every time and a screenshot holds still.
// - Motion is CSS (`motion-safe` only): jiggling on the spot, sliding past neighbours, flying across. With reduced motion
//   the particles rest and the movement is drawn as marks beside them, so nothing is told by movement alone.

/** What a particle picture shows. */
export type ParticleSettings = {
  spacing: "close" | "apart";
  arrangement: "pattern" | "jumbled";
  motion: "vibrate" | "slide" | "fly";
};

/** A setting that can change. */
export type ParticleSetting = keyof ParticleSettings;

const CHOICES: {
  [K in ParticleSetting]: { legend: string; choices: { value: ParticleSettings[K]; label: string }[] };
} = {
  spacing: {
    legend: "How close?",
    choices: [
      { value: "close", label: "Close together" },
      { value: "apart", label: "Far apart" },
    ],
  },
  arrangement: {
    legend: "How are they arranged?",
    choices: [
      { value: "pattern", label: "In a pattern" },
      { value: "jumbled", label: "Jumbled" },
    ],
  },
  motion: {
    legend: "How do they move?",
    choices: [
      { value: "vibrate", label: "Jiggle on the spot" },
      { value: "slide", label: "Slide past each other" },
      { value: "fly", label: "Fly about" },
    ],
  },
};

// Small fixed offsets that stand for "jumbled" (in units of the grid step).
const JITTER = [0.31, -0.22, 0.12, -0.34, 0.27, -0.08, 0.19, -0.29, 0.05, -0.17, 0.33, -0.13, 0.23, -0.31, 0.09, -0.25];

/** Where the 16 particles sit, in a 100 by 100 box. */
export function particlePositions({ spacing, arrangement }: Pick<ParticleSettings, "spacing" | "arrangement">) {
  const step = spacing === "close" ? 12 : 24;
  return Array.from({ length: 16 }, (_, i) => {
    const jumble = arrangement === "jumbled" ? step * 0.7 : 0;
    // Close particles settle at the bottom of the box; far apart ones fill it.
    const x = 50 + ((i % 4) - 1.5) * step + JITTER[i]! * jumble;
    const y = (spacing === "close" ? 72 : 50) + (Math.floor(i / 4) - 1.5) * step + JITTER[(i + 7) % 16]! * jumble;
    return { x, y };
  });
}

const words = (s: ParticleSettings) =>
  (Object.keys(CHOICES) as ParticleSetting[])
    .map((k) => CHOICES[k].choices.find((c) => c.value === s[k])!.label.toLowerCase())
    .join(", ");

const RADIUS = 4.5;

// How far a particle may go each way before it would leave the box: the keyframes' steps (strata.bare.css), cut short
// for particles near a side.
function reach(x: number, y: number) {
  const side = (most: number, at: number) => `${Math.max(0, Math.min(most, at - RADIUS))}px`;
  const back = (most: number, at: number) => `${-Math.max(0, Math.min(most, at - RADIUS))}px`;
  return {
    "--slide-right": side(6, 100 - x),
    "--slide-left": back(5, x),
    "--fly-x1": side(16, 100 - x),
    "--fly-y1": back(12, y),
    "--fly-x2": back(6, x),
    "--fly-y2": back(18, y),
    "--fly-x3": back(16, x),
    "--fly-y3": side(8, 100 - y),
  } as React.CSSProperties;
}

/** Props of `ParticleBox`. */
export type ParticleBoxProps = { settings: ParticleSettings; label?: string; className?: string };

/** Sixteen particles in a box, drawn and moving as set. */
export function ParticleBox({ settings, label = "Particles", className }: ParticleBoxProps) {
  return (
    <svg
      role="img"
      aria-label={`${label}: ${words(settings)}`}
      viewBox="0 0 100 100"
      className={cn("w-full max-w-64 rounded-surface border-2 border-border bg-card", className)}
    >
      {particlePositions(settings).map(({ x, y }, i) => (
        <g
          key={i}
          data-particle={settings.motion}
          className={
            settings.motion === "vibrate"
              ? "motion-safe:particle-vibrate"
              : settings.motion === "slide"
                ? "motion-safe:particle-slide"
                : "motion-safe:particle-fly"
          }
          style={{ animationDelay: `${-((i * 137) % 1000)}ms`, ...reach(x, y) }}
        >
          <circle cx={x} cy={y} r={RADIUS} className="fill-info" />
          <path
            d={
              settings.motion === "vibrate"
                ? `M${x - 6.5} ${y - 2}v4M${x + 6.5} ${y - 2}v4`
                : settings.motion === "slide"
                  ? `M${x - 9} ${y}h3`
                  : `M${x - 11} ${y + 5}l5 -3M${x - 9} ${y + 8}l5 -3`
            }
            className="stroke-muted-foreground motion-safe:hidden"
            strokeWidth={1}
          />
        </g>
      ))}
    </svg>
  );
}

/** Props of `ParticleModel`. */
export type ParticleModelProps = {
  /** Names the task ("Show the particles in ice"). */
  label: string;
  value: ParticleSettings;
  onChange?: (value: ParticleSettings) => void;
  locked?: boolean;
  className?: string;
};

/** The box and the three choices that set it. */
export function ParticleModel({ label, value, onChange, locked, className }: ParticleModelProps) {
  const name = React.useId();
  return (
    <section aria-label={label} className={cn("flex min-w-0 flex-wrap items-start gap-4", className)}>
      <ParticleBox settings={value} />
      <div inert={locked || onChange === undefined || undefined} className="grid gap-3">
        {(Object.keys(CHOICES) as ParticleSetting[]).map((k) => (
          <ChoiceGroup
            key={k}
            name={`${name}-${k}`}
            legend={CHOICES[k].legend}
            choices={CHOICES[k].choices}
            value={value[k]}
            onChange={(v) => onChange?.({ ...value, [k]: v })}
          />
        ))}
      </div>
    </section>
  );
}

/** Props of `ParticleChange`. */
export type ParticleChangeProps = {
  /** The question ("What changes when ice melts?"). */
  label: string;
  value: readonly ParticleSetting[];
  onChange: (value: ParticleSetting[]) => void;
  locked?: boolean;
  className?: string;
};

const CHANGES: Record<ParticleSetting, string> = {
  spacing: "How close they are",
  arrangement: "How they are arranged",
  motion: "How they move",
};

/** Predict which settings change, before watching the change. */
export function ParticleChange({ label, value, onChange, locked, className }: ParticleChangeProps) {
  return (
    <fieldset className={cn("grid gap-2", className)} disabled={locked}>
      <legend className="type-body">{label}</legend>
      {(Object.keys(CHANGES) as ParticleSetting[]).map((k) => (
        <Checkbox
          key={k}
          label={CHANGES[k]}
          disabled={locked}
          checked={value.includes(k)}
          onCheckedChange={(on) => onChange(on ? [...value, k] : value.filter((v) => v !== k))}
        />
      ))}
    </fieldset>
  );
}
