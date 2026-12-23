import * as React from "react";
import { cn } from "../lib/utils";
import { LinkBoard, type Link } from "./link-board";

// Living things joined by "is eaten by" arrows that the learner draws (learning-research `museum_evidence_desk`, "Trace a
// food web"). Shaped that way because:
// - The arrow goes the way the food goes, from the food to the eater, which is the thing children get backwards; every
//   arrow is named that way in words ("Grass is eaten by Rabbit") as well as drawn.
// - Drawing is `LinkBoard`'s: drag from one to another, or two taps, or keys; each arrow can be removed.
// - What a change does to a population is the server's (strata-python `science.effect`); the web only shows it, as a word
//   under each thing: more, fewer, the same, or "could go either way" when two routes disagree.

/** A thing in the web. Without `x` and `y` it takes its place on a ring, in order. */
export type Organism = { id: string; label: string; picture?: React.ReactNode; x?: number; y?: number };

/** `[food, eater]`. */
export type FoodArrow = Link;

/** What happens to a population. */
export type PopulationEffect = "more" | "fewer" | "same" | "competing";

const WORDS: Record<PopulationEffect, string> = {
  more: "more",
  fewer: "fewer",
  same: "the same",
  competing: "could go either way",
};

/** Props of `FoodWeb`. */
export type FoodWebProps = {
  /** Names the web ("Who eats what in the pond?"). */
  label: string;
  organisms: readonly Organism[];
  /** The learner's arrows (the app's). */
  arrows: readonly FoodArrow[];
  /** Absent: the web is only read. */
  onArrowsChange?: (arrows: FoodArrow[]) => void;
  /** Arrows already given, which cannot be removed. */
  fixed?: readonly FoodArrow[];
  /** Arrows to mark as not right (the server's). */
  wrong?: readonly FoodArrow[];
  /** The population that changes, for a "what happens next" question. */
  changed?: { id: string; change: "more" | "fewer" };
  /** What happens to others, once the app says. */
  effects?: Readonly<Record<string, PopulationEffect>>;
  locked?: boolean;
  aspect?: number;
  className?: string;
};

/** A food web to draw: arrows from food to eater, then what a change does. */
export function FoodWeb({
  label,
  organisms,
  arrows,
  onArrowsChange,
  fixed,
  wrong,
  changed,
  effects,
  locked,
  aspect = 4 / 3,
  className,
}: FoodWebProps) {
  const note = (id: string) =>
    changed?.id === id ? `${changed.change} of these` : effects?.[id] ? WORDS[effects[id]] : undefined;
  const nodes = organisms.map((o, i) => {
    const turn = (i / organisms.length) * 2 * Math.PI - Math.PI / 2;
    const said = note(o.id);
    return {
      id: o.id,
      name: said ? `${o.label}, ${said}` : o.label,
      x: o.x ?? 0.5 + 0.38 * Math.cos(turn),
      y: o.y ?? 0.5 + 0.38 * Math.sin(turn),
      children: (
        <>
          {o.picture && (
            <span aria-hidden className="type-title">
              {o.picture}
            </span>
          )}
          <span aria-hidden className="type-caption px-2">
            {o.label}
          </span>
          {said && (
            <span
              aria-hidden
              data-effect={changed?.id === o.id ? "changed" : effects![o.id]}
              className="type-caption rounded-pill bg-info-subtle px-2"
            >
              {said}
            </span>
          )}
        </>
      ),
    };
  });
  return (
    <section aria-label={label} className={cn("min-w-0", className)}>
      <LinkBoard
        label="Arrows from food to eater"
        nodes={nodes}
        links={arrows}
        onChange={onArrowsChange}
        fixed={fixed}
        wrong={wrong}
        directed
        locked={locked}
        aspect={aspect}
        nodeClass="min-w-16 rounded-surface p-1"
        linkWords={(a, b) => `${a.split(",")[0]} is eaten by ${b.split(",")[0]}`}
      />
    </section>
  );
}
