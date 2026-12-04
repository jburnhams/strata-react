import * as React from "react";
import { Button } from "react-aria-components";
import { cn } from "../lib/utils";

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

/** One part of a run: its key and what is drawn. */
export type ReadAlongPart = { key: string; text: React.ReactNode };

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
  className?: string;
};

/** A run of words or numbers read aloud a part at a time, each lit as it is said, with the part the question is about left lit and pulsing. */
export function ReadAlong({ parts, reading = null, target = null, onPress, label, className }: ReadAlongProps) {
  const drawn = parts.map((p) => (
    <span
      key={p.key}
      data-part={p.key}
      data-reading={p.key === reading || undefined}
      data-target={(p.key === target && reading === null) || undefined}
      className={cn(
        "inline-block min-w-6 rounded-control border border-border bg-card text-card-foreground px-2 ring-primary transition-state",
        p.key === reading && "bg-accent text-accent-foreground ring-4",
        p.key === target && reading === null && "beckon-loop bg-accent text-accent-foreground ring-4",
      )}
    >
      {p.text}
    </span>
  ));
  const row = "flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center";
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
