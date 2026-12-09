import * as React from "react";
import { Button as AriaButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { Button } from "./button";

// The frame of a science experiment (issue #503): predict, run, see, say what happened. Shaped that way because:
// - Predicting first is the lesson ("working scientifically": a guess, then a test). The frame has three phases that
//   follow from its props, never from a hidden state: no `prediction` yet (choose), a prediction and not `ran` (run it),
//   and `ran` (the result is drawn and the prediction is marked against `outcome`).
// - The app owns `prediction`, `ran` and the answer key; the scene is a render prop, `(ran) => node`, so any scene (a tank
//   of water, a sun and its shadow) fits one frame. The check is the server's (strata-python `exercises`: `floats`,
//   `shadow`, `attracted`, `plant_outcome`); the frame only says right or not yet, in words as well as colour.
// - A scene never moves on its own: before the run it shows the start, after it the end, so reduced motion needs no case.
// - `SinkFloat` is the first scene: objects held above a tank, then at the top of the water or on the bottom.

/** Props of `Experiment`. */
export type ExperimentProps = {
  /** Names the experiment: "Will it sink or float?". Required. */
  label: string;
  /** What to predict, as a sentence. */
  question: string;
  /** What it might do. */
  options: readonly { key: string; label: string }[];
  /** The learner's guess, or `null` before one. The app owns it. */
  prediction: string | null;
  onPredict: (key: string) => void;
  /** The learner pressed Run it. */
  onRun: () => void;
  /** The test has been run. */
  ran: boolean;
  /** What happened (an option key), known once `ran`; the frame marks the prediction against it. */
  outcome?: string;
  /** The result in words, shown after the run. */
  resultText?: string;
  /** Words for the buttons and marks. */
  words: { run: string; right: string; notYet: string };
  /** Draws the scene; `ran` says whether the test has been run. */
  scene: (ran: boolean) => React.ReactNode;
  className?: string;
};

/** Predict, run, see: the frame every experiment shares. */
export function Experiment({
  label,
  question,
  options,
  prediction,
  onPredict,
  onRun,
  ran,
  outcome,
  resultText,
  words,
  scene,
  className,
}: ExperimentProps) {
  if (ran && prediction === null) throw new RangeError("An experiment cannot have run without a prediction");
  if (ran && outcome === undefined) throw new RangeError("a finished experiment needs its outcome");
  const right = ran && prediction === outcome;
  return (
    <section aria-label={label} className={cn("flex flex-col gap-3", className)}>
      <div>{scene(ran)}</div>
      <p className="type-body">{question}</p>
      <div role="group" aria-label="Prediction" className="flex flex-wrap gap-2">
        {options.map((o) => (
          <AriaButton
            key={o.key}
            isDisabled={ran}
            onPress={() => onPredict(o.key)}
            aria-pressed={prediction === o.key}
            className={cn(
              "transition-state press rounded-control border border-border px-4 py-2",
              prediction === o.key && "border-info bg-info-subtle",
            )}
          >
            {o.label}
          </AriaButton>
        ))}
      </div>
      {!ran ? (
        <Button className="self-start" disabled={prediction === null} onClick={onRun}>
          {words.run}
        </Button>
      ) : (
        <p
          role="status"
          className={cn(
            "type-body rounded-surface border p-3",
            right ? "border-success bg-success-subtle" : "border-warning bg-warning-subtle",
          )}
        >
          <strong>{right ? words.right : words.notYet}</strong> {resultText}
        </p>
      )}
    </section>
  );
}

/** One thing to drop in the tank. */
export type SinkFloatItem = { key: string; label: string; floats: boolean; draw: React.ReactNode };

/** A tank of water and the things to try: held above it before the run, at the top of the water or on the bottom after. */
export function SinkFloat({
  items,
  ran,
  label = "Tank of water",
}: {
  items: readonly SinkFloatItem[];
  ran: boolean;
  label?: string;
}) {
  if (items.length === 0) throw new RangeError("SinkFloat needs something to drop");
  return (
    <div
      role="img"
      aria-label={`${label}: ${items.map((i) => (ran ? `${i.label} ${i.floats ? "floats" : "sinks"}` : `${i.label} above the water`)).join(", ")}`}
      className="relative h-48 rounded-surface border border-border"
    >
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-32 rounded-b-surface bg-info-subtle" />
      <div aria-hidden className="absolute inset-0 flex items-stretch justify-around">
        {items.map((i) => (
          <div
            key={i.key}
            data-item={i.key}
            data-at={!ran ? "above" : i.floats ? "top" : "bottom"}
            className={cn(
              "flex w-16 flex-col items-center type-title",
              !ran ? "justify-start pt-2" : i.floats ? "justify-start pt-14" : "justify-end pb-2",
            )}
          >
            {i.draw}
          </div>
        ))}
      </div>
    </div>
  );
}
