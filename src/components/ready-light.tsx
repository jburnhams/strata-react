import * as React from "react";
import { Hourglass, Pointer } from "lucide-react";
import { cn } from "../lib/utils";

// Whether a press counts yet, for a board that waits for its question to be said (Flashtap's rounds; the owner's plan
// of 2026-12-31, learning-research `design/flashtap-way-forward.md`, "Taps, speech and the ready light"). A child who
// taps a board that is not open yet learns to tap until something happens, which is the habit that shows up as guessing
// once it opens. The light says plainly when a tap counts: red and an hourglass while shut, green and a pointing hand
// when open, each with its word, so it is never colour alone (the words are the app's, as `ChoiceGrid`'s marks are).
//
// A press on the shut board does nothing but pulse the light: the app counts those presses and passes the count as
// `presses`, and the lamp swells once each time it rises. The pulse is the `beckon` utility under its two names, taken
// in turn, because a CSS animation runs again only when its name changes (as `useBeckon` does); it starts and ends at
// rest and the base layer's reduced-motion rule collapses it. The turn is a count of rises seen while shut, not the
// parity of `presses`: a rise of two in one render still pulses, and a board that shuts again with the count it had
// (the next question) is at rest until it is pressed. No pause and no "wait" picture here: the plan's first
// build shows the light and counts red taps only, since a pause for tapping can become a game of its own.
//
// It is a `status` live region, so a screen reader hears the board open once ("Tap now"); the pulse says nothing.
// Not a `Status`: that mark is a word on a tint with nothing moving, and this is a lamp a non-reader watches.

/** Props of `ReadyLight`. */
export type ReadyLightProps = {
  /** Whether a press on the board counts now. */
  open: boolean;
  /** The word beside the lamp in each state: `{ shut: "Wait", open: "Tap now" }`. */
  words: { shut: string; open: string };
  /** How many presses the shut board has had; the lamp pulses once each time this rises while shut. Default 0. */
  presses?: number;
  /** Default `md` (a 28px lamp); `lg` is 44px, for a board seen across a table. */
  size?: "md" | "lg";
  className?: string;
};

/** A lamp by a board that waits: red with an hourglass while a press does not count, green with a pointing hand once it does, each with its word; it pulses when the shut board is pressed. */
export function ReadyLight({ open, words, presses: given = 0, size = "md", className }: ReadyLightProps) {
  // A count that is no number is no presses: it cannot loop the render below, and it is a reset like any fall.
  const presses = Number.isFinite(given) ? given : 0;
  // State that follows props, set in render as React's docs do: `beat` counts the rises seen while shut and goes back
  // to 0 when the board opens, so nothing carries over to the next time it is shut.
  const [seen, setSeen] = React.useState({ presses, open, beat: 0 });
  // A count that falls (an app starting a new round at 0) is a reset, and puts the lamp at rest.
  if (seen.presses !== presses || seen.open !== open)
    setSeen({
      presses,
      open,
      beat: open || presses < seen.presses ? 0 : !seen.open && presses > seen.presses ? seen.beat + 1 : seen.beat,
    });
  const beat = open ? 0 : seen.beat;
  const Icon = open ? Pointer : Hourglass;
  return (
    <span
      role="status"
      data-ready={open ? "open" : "shut"}
      className={cn(
        "inline-flex items-center gap-2 font-medium transition-state",
        size === "lg" ? "type-body" : "type-label",
        open ? "text-success" : "text-danger",
        className,
      )}
    >
      <span
        aria-hidden
        data-lamp
        className={cn(
          "flex shrink-0 items-center justify-center rounded-pill border-2 transition-state",
          size === "lg" ? "size-11" : "size-7",
          open ? "border-success bg-success-subtle" : "border-danger bg-danger-subtle",
          beat > 0 && (beat % 2 ? "beckon" : "beckon-again"),
        )}
      >
        <Icon className={size === "lg" ? "size-6" : "size-4"} />
      </span>
      {open ? words.open : words.shut}
    </span>
  );
}
