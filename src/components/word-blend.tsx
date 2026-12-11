import * as React from "react";
import { Slider as AriaSlider, SliderThumb, SliderTrack, Button as AriaButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { ChoiceGrid, type ChoiceMarks, type ChoiceState } from "./choice-grid";

// A decodable word shown as its sounds, each in a box, for the "read a story word" round and phonics (issue #543,
// Flashtap's story rounds). Checked first: `ReadAlong` lights words in a sentence and has no sounds inside a word;
// `SentenceBuilder` and `PlaceBoard` arrange whole words; `ChoiceGrid` is the picture choice at the end, used as it is.
// What is new is the word cut into sounds and the three ways to meet them, so this is a row of boxes and a `ChoiceGrid`.
// Shaped that way because:
// - The unit is the sound, not the letter: a box holds a grapheme (`sh`, `igh`, `a`) and is named by its phoneme, so a
//   digraph is one box and the child is taught that two letters can make one sound. A `tricky` box is a letter group that is
//   not decoded by its sounds ("the", "was"); it is drawn with a dashed outline and says its whole sound, so a child is
//   not asked to blend what cannot be blended.
// - Three modes, one per skill: `tap` (each box says its sound when pressed, in any order, as a child will), `slide` (a
//   slider sweeps left to right, by finger or by arrow keys, and each box lights and says its sound as it is reached; at the
//   end the sounds join and the whole word is said, `onBlend`), `read` (nothing is said or pressable; the child reads the
//   boxes and chooses the picture). `slide` is React Aria's `Slider` with one step to a sound, as `SceneScrubber` is.
// - What is said is the app's: `onSay` is called with the text or clip id for a sound (`say`, else the `phoneme`, else
//   the grapheme) and, at the blend, the whole word (`sayWord`, else `word`). The app's speech or clip library does the
//   saying, as `ReadAlong` and `SayPicture` do.
// - The app learns how it went: `onSegment` with the sound and how many replays so far (a sound pressed again after it has
//   been pressed once is a replay), `onBlend` at the end of a slide, `onChoose` with the picture chosen. The picture
//   choice is `ChoiceGrid` as it is, so its states, marks and keyboard are the ones children already know; the app judges.
// - Reduced motion needs nothing: lighting a box is a colour and a ring, never a move.

/** One sound of the word. */
export type BlendSegment = {
  id: string;
  /** The letters in the box: "sh". */
  grapheme: string;
  /** The sound's name, for a screen reader and speech: "sh". Default the grapheme. */
  phoneme?: string;
  /** What is said for it (text or a clip id); default `phoneme`. */
  say?: string;
  /** Not decoded by its sounds: drawn dashed, says its whole sound. */
  tricky?: boolean;
};

/** A picture to choose. */
export type BlendChoice = { id: string; label: string; picture: React.ReactNode };

/** How the word is met: tap each sound, slide to blend, or just read. */
export type BlendMode = "tap" | "slide" | "read";

/** Props of `WordBlend`. */
export type WordBlendProps = {
  /** Names the round: "Read the word". */
  label: string;
  /** The word's sounds, in order. */
  segments: readonly BlendSegment[];
  /** The whole word: "ship". */
  word: string;
  /** What is said for the whole word when it is blended; default `word`. */
  sayWord?: string;
  mode: BlendMode;
  /** The pictures to choose between (the word's picture and decoys). */
  choices?: readonly BlendChoice[];
  /** A choice's state; default `open`. */
  choiceState?: (choice: BlendChoice) => ChoiceState;
  /** The words under a closed choice. Needed with `choices`. */
  marks?: ChoiceMarks;
  onChoose?: (choice: BlendChoice) => void;
  /** A sound or the blended word should be said. */
  onSay?: (say: string) => void;
  /** A sound was pressed or reached; `replays` is how many presses so far were of a sound already pressed. */
  onSegment?: (segment: BlendSegment, replays: number) => void;
  /** The slide reached the end: the sounds join. */
  onBlend?: () => void;
  /** Words for the slider in `slide` mode: "Slide to blend". */
  slideLabel?: string;
  /** Drawn small, inside a sentence of a `StoryReader` (its `renderWord`): `tap` mode with no `choices`. */
  inline?: boolean;
  className?: string;
};

/** A word cut into its sounds, each in a box: tap a sound to hear it, slide to blend them, or read it and choose the picture. */
export function WordBlend({
  label,
  segments,
  word,
  sayWord,
  mode,
  choices,
  choiceState,
  marks,
  onChoose,
  onSay,
  onSegment,
  onBlend,
  slideLabel,
  inline = false,
  className,
}: WordBlendProps) {
  if (inline && (mode !== "tap" || choices !== undefined))
    throw new RangeError("`inline` is for `tap` mode with no `choices`: a word inside a sentence");
  if (mode === "slide" && slideLabel === undefined) throw new RangeError("`slide` mode needs `slideLabel`");
  if (choices && marks === undefined) throw new RangeError("`choices` need `marks`");
  const [reached, setReached] = React.useState(0);
  const pressed = React.useRef(new Set<string>());
  const replays = React.useRef(0);
  const said = (s: BlendSegment) => s.say ?? s.phoneme ?? s.grapheme;
  // The word or its sounds changing is a new round: nothing lit, nothing pressed, no replays.
  const roundKey = `${word}|${segments.map((s) => s.id).join(",")}`;
  const [round, setRound] = React.useState(roundKey);
  if (round !== roundKey) {
    setRound(roundKey);
    setReached(0);
    pressed.current = new Set();
    replays.current = 0;
  }
  const hear = (s: BlendSegment, speak = true) => {
    if (speak) onSay?.(said(s));
    if (pressed.current.has(s.id)) replays.current += 1;
    pressed.current.add(s.id);
    onSegment?.(s, replays.current);
  };

  // Inside a sentence the parts are spans (a section, list and item cannot sit in a span) with the same roles.
  const Root = inline ? "span" : "section";
  const List = inline ? "span" : "ul";
  const Item = inline ? "span" : "li";
  const boxClass = (s: BlendSegment, lit: boolean) =>
    cn(
      inline
        ? "type-body grid min-h-8 min-w-6 place-items-center rounded-control border-2 px-1 font-mono"
        : "type-title grid min-h-16 min-w-14 place-items-center rounded-control border-2 px-3 py-2 font-mono",
      s.tricky ? "border-dashed border-muted-foreground" : "border-border",
      lit ? "border-primary bg-info-subtle ring-4 ring-primary" : "bg-card",
    );

  return (
    <Root
      {...(inline ? { role: "group" } : {})}
      aria-label={label}
      className={cn(inline ? "inline-block align-middle" : "grid min-w-0 justify-items-center gap-4", className)}
    >
      <List
        {...(inline ? { role: "list" } : {})}
        aria-label={word}
        className={cn("flex list-none flex-wrap justify-center p-0", inline ? "gap-1" : "gap-2")}
      >
        {segments.map((s, i) => {
          const lit = mode === "slide" && i < reached;
          const name = `${s.grapheme}${s.phoneme && s.phoneme !== s.grapheme ? `, sound ${s.phoneme}` : ""}${s.tricky ? ", tricky" : ""}`;
          return (
            <Item
              key={s.id}
              {...(inline ? { role: "listitem" } : {})}
              data-tricky={s.tricky || undefined}
              data-lit={lit || undefined}
            >
              {mode === "tap" ? (
                <AriaButton
                  aria-label={name}
                  onPress={() => hear(s)}
                  className={cn(
                    boxClass(s, false),
                    "cursor-pointer outline-offset-2 transition-state press hover:border-primary focus-visible:outline-2 focus-visible:outline-ring",
                  )}
                >
                  {s.grapheme}
                </AriaButton>
              ) : (
                <span aria-label={name} role="img" className={boxClass(s, lit)}>
                  {s.grapheme}
                </span>
              )}
            </Item>
          );
        })}
      </List>
      {mode === "slide" && (
        <AriaSlider
          aria-label={slideLabel}
          minValue={0}
          maxValue={segments.length}
          step={1}
          value={reached}
          onChange={(v) => {
            // A jump over several sounds says only the newest: speech said in one burst would cut itself off.
            if (v > reached) for (let i = reached; i < v; i++) hear(segments[i]!, i === v - 1);
            if (v === segments.length && reached < v) {
              onSay?.(sayWord ?? word);
              onBlend?.();
            }
            setReached(v);
          }}
          className="w-full max-w-sm px-3"
        >
          <SliderTrack className="relative flex h-12 w-full cursor-pointer items-center">
            <div className="h-2 w-full rounded-pill bg-muted" />
            <SliderThumb className="top-1/2 size-9 rounded-pill border-2 border-primary bg-card shadow-overlay outline-offset-2 focus-visible:ring-4 focus-visible:ring-primary" />
          </SliderTrack>
        </AriaSlider>
      )}
      {choices && marks && (
        <ChoiceGrid
          label={`${label}: the picture`}
          items={[...choices]}
          itemKey={(c) => c.id}
          itemLabel={(c) => c.label}
          renderPicture={(c) => c.picture}
          state={(c) => choiceState?.(c) ?? "open"}
          marks={marks}
          onChoose={(c) => onChoose?.(c)}
          className="w-full"
        />
      )}
    </Root>
  );
}
