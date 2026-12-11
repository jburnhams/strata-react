import * as React from "react";
import { Volume2 } from "lucide-react";
import { Button } from "react-aria-components";
import { cn } from "../lib/utils";
import type { ChoiceMarks, ChoiceState } from "./choice-grid";
import { Status } from "./status";

// A short run said aloud a part at a time with each part lit as it is said, then the part the question is about left
// lit and pulsing: Flashtap's Missing number ("4 5 ? 7 8") and Missing day (the owner, 2026-11-29: "read out as part
// of question, highlighted in turn with 'missing' said out loud for question mark and then the question mark remains
// highlighted and pulsing after to make clear that's the one needed"). For someone who cannot read the run, or reads
// it slowly, the voice and the light go together, as a finger under the words does.
//
// The component only draws: which part is being said (`reading`, from `useReadAloud`, which the app also uses for its
// tiles so one reading runs on from the run to the answers) and which part to leave lit (`target`, set once the run
// has been said). The speech is the app's (its recordings, "missing" for "?"). A press on the run asks for it again
// (`onPress`), as a press on a SayPicture does; with no `onPress` it is plain text.
//
// Each part is drawn in its own box with a border, so two neighbours never run together: "4 5 ? 7 8" with no
// dividers read as one run of digits (the owner, 2026-12-04). The box is the card colour; a lit part takes the accent.
//
// The lit part gets the primary ring on the accent tint, held still while it is said; the target gets the same ring and the
// beckon swell repeated (`beckon-loop`, collapsed under reduced motion, at rest in a screenshot). Not a React Aria
// part beyond the Button: nothing here is a control but the press.

// Two more gestures on the same run (issue #528, Flashtap's words-and-sentences rounds, 2026-12-11), as props of this
// component, not a second one: both are a sentence drawn in boxes with one part lit while it is said.
// - A gap: a part with `gap: true` is the word left out. It is drawn as a box with a sound icon, never a blank line a
//   child who cannot read would not know to fill, and pulses as the `target`. Given its `text` too (once answered) it
//   shows the word, and the run read again lights it as any other part ("said whole afterwards").
// - Tap a part: with `onChoosePart` each part is a button ("tap the longest word", "tap the word that tells where"),
//   with `ChoiceGrid`'s states (`open`, `wrong`, `right`, `answer`, `picked`) and the word for each in `marks`; wrong is
//   neutral, and once one is right or `picked` the others stop. A part's name is its `label`, else its text.
// - `hideText`: the words are not drawn (a listening round), each part a bar the length of its word, a gap still its
//   sound icon; the names stay, so a screen reader still has the sentence.

/** One part of a run: its key and what is drawn. */
export type ReadAlongPart = {
  key: string;
  text: React.ReactNode;
  /** The word left out: drawn as a sound icon in a box until it has `text`, and the part a question is about. */
  gap?: boolean;
  /** The part's name when it is tapped (`onChoosePart`); default its text. */
  label?: string;
};

/** Props of `ReadAlong`. */
export type ReadAlongProps = {
  /** The run's parts in the order they are said. */
  parts: readonly ReadAlongPart[];
  /** The part being said now (`useReadAloud`'s `reading`), lit; null for none. */
  reading?: string | null;
  /** The part the question is about, left lit and pulsing (the gap), once the run has been said. Null for none. */
  target?: string | null;
  /** Hear the run again; the run is then one button named `label`. */
  onPress?: () => void;
  /** The run as it is said, for its name ("4, 5, missing, 7, 8"): the button's name with `onPress`, else the group's. */
  label: string;
  /** Do not draw the words (a round the learner only listens to): a bar the length of each, a gap its sound icon. The names stay. */
  hideText?: boolean;
  /** Make each part a button (tap a word): called with the part's key. Without `onPress`, which makes the whole run one button. */
  onChoosePart?: (key: string) => void;
  /** Each part's state when parts are tapped; default every part `open`. The app owns the answer. */
  partState?: (key: string) => ChoiceState;
  /** The word under a closed part, as `ChoiceGrid`'s `marks`; defaults "Not this one", "Right", "This one" and "Picked", and any can be replaced. */
  marks?: ChoiceMarks;
  className?: string;
};

const closed = (s: ChoiceState) => s === "right" || s === "answer" || s === "picked";
const nameOf = (p: ReadAlongPart) =>
  p.label ?? (typeof p.text === "string" || typeof p.text === "number" ? String(p.text) : p.key);
// A state is never colour alone, so a part tapped gets a word even when the app gave none.
const DEFAULT_MARKS = { wrong: "Not this one", right: "Right", answer: "This one", picked: "Picked" };

/** A run of words or numbers read aloud a part at a time, each lit as it is said, with the part the question is about left lit and pulsing. */
export function ReadAlong({
  parts,
  reading = null,
  target = null,
  onPress,
  label,
  hideText = false,
  onChoosePart,
  partState = () => "open",
  marks,
  className,
}: ReadAlongProps) {
  const over = onChoosePart !== undefined && parts.some((p) => closed(partState(p.key)));
  const face = (p: ReadAlongPart) => {
    const empty = p.text === undefined || p.text === null || p.text === false;
    if (p.gap && (empty || hideText)) return <Volume2 aria-hidden className="inline size-5 align-text-bottom" />;
    if (hideText)
      return (
        <span
          aria-hidden
          className="inline-block h-4 rounded-pill bg-muted align-middle"
          style={{ width: `${Math.max(2, typeof p.text === "string" ? p.text.length : 3)}ch` }}
        />
      );
    return p.text;
  };
  const look = (p: ReadAlongPart, state: ChoiceState) =>
    cn(
      "inline-block min-w-6 rounded-control border border-border bg-card text-card-foreground px-2 ring-primary transition-state",
      p.gap && "min-w-12 border-dashed",
      p.key === reading && "bg-accent text-accent-foreground ring-4",
      p.key === target && reading === null && "beckon-loop bg-accent text-accent-foreground ring-4",
      state === "wrong" && "opacity-40",
      (state === "right" || state === "answer") && "border-2 border-success bg-success-subtle",
      state === "picked" && "border-2 border-primary bg-surface-sunken",
    );
  const lit = (p: ReadAlongPart) => ({
    "data-part": p.key,
    "data-reading": p.key === reading || undefined,
    "data-target": (p.key === target && reading === null) || undefined,
  });
  const drawn = parts.map((p) =>
    onChoosePart ? (
      <span key={p.key} className="inline-flex flex-col items-center gap-1">
        {(() => {
          const state = partState(p.key);
          const mark =
            state === "open"
              ? null
              : (({ ...DEFAULT_MARKS, ...marks } as Partial<Record<ChoiceState, string>>)[state] ?? null);
          return (
            <>
              <Button
                {...lit(p)}
                data-choice={state}
                isDisabled={over || state !== "open"}
                aria-label={mark ? `${nameOf(p)}, ${mark.toLowerCase()}` : nameOf(p)}
                onPress={() => onChoosePart(p.key)}
                className={cn(look(p, state), "cursor-pointer press hover:border-primary disabled:cursor-default")}
              >
                <span aria-hidden>{face(p)}</span>
              </Button>
              {mark && <Status tone={state === "wrong" || state === "picked" ? "neutral" : "success"}>{mark}</Status>}
            </>
          );
        })()}
      </span>
    ) : (
      <span key={p.key} {...lit(p)} className={look(p, "open")}>
        {face(p)}
      </span>
    ),
  );
  const row = "flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center";
  // Parts that are buttons are the run's controls: each is named, so nothing in them is hidden from a reader.
  if (onChoosePart)
    return (
      <div role="group" aria-label={label} className={cn(row, className)}>
        {drawn}
      </div>
    );
  return onPress ? (
    <Button
      aria-label={label}
      onPress={onPress}
      className={cn(row, "cursor-pointer rounded-surface transition-state press", className)}
    >
      <span aria-hidden className="contents">
        {drawn}
      </span>
    </Button>
  ) : (
    <div role="group" aria-label={label} className={cn(row, className)}>
      <span aria-hidden className="contents">
        {drawn}
      </span>
    </div>
  );
}
