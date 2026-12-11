import * as React from "react";
import { Volume2 } from "lucide-react";
import { Button } from "react-aria-components";
import { cn } from "../lib/utils";
import { ChoiceGrid, type ChoiceMarks, type ChoiceState } from "./choice-grid";

// Who said it (issue #532, Flashtap's story rounds, 2026-12-11): two to four characters in a row and a speech bubble over
// them, its tail pointing at the one speaking. Used for "who said it" (the bubble's words heard, not shown, and a tap on a
// character answers), for dialogue (the speaker known, the words shown) and for the redirected line of an instruction round.
// `Conversation` was checked first: it is a thread of message rows with times and delivery, not a picture of a spoken line.
// What is new here is only the bubble, so the characters are a `ChoiceGrid` as the issue suggested, with its states and
// marks, its arrows, its type-ahead and its hover and reading hooks, not a second grid. Shaped that way because:
// - The bubble's words are `text`; `showText` false draws a sound icon in place of the words (the child heard them), and
//   the words are still in the bubble's name, so a screen reader has the line (the listening itself is the app's speech).
//   With `onSay` the bubble is a button to hear the line again, as a `SayPicture` is.
// - The tail points at `from`, one character's key, by its column: the grid has a fixed number of columns (`columns`
//   on `ChoiceGrid`), so the tail's place is a fraction of the row and needs no measuring. With `from` null (not known
//   yet) the bubble has no tail: pointing would give the answer away.
// - Without `onChoose` the characters are not tappable: a plain list of figures for display, as dialogue in a story. With
//   it, the characters answer as a `ChoiceGrid` does (`state`, `marks`), and the grid closes on the right one.
// Nothing here is speech: the app says the line (`onSay`, the clip library) and names the characters.

/** Props of `SpeakerBubble`. */
export type SpeakerBubbleProps<T> = {
  /** Names the group: the question ("Who said it?") or the line's scene. */
  label: string;
  /** The characters, two to four, in the order drawn. */
  speakers: readonly T[];
  speakerKey: (speaker: T) => string;
  /** The character's name, said by a screen reader and used for type-ahead ("the duck"). */
  speakerLabel: (speaker: T) => string;
  /** The character's picture; an emoji, an `<img alt="">` or a drawing. */
  renderSpeaker: (speaker: T) => React.ReactNode;
  /** What was said. */
  text: string;
  /** Draw the words (dialogue) or a sound icon in their place (heard, not read). Default true. */
  showText?: boolean;
  /** The character the tail points at, or null for no tail (not known yet). */
  from?: string | null;
  /** Hear the line again: the bubble becomes a button named "Hear: …". Not drawn as a button without it. */
  onSay?: () => void;
  /** A character was chosen: the characters are a `ChoiceGrid`. Without it they are a list of pictures. */
  onChoose?: (speaker: T) => void;
  /** Each character's state when chosen; default `open`. */
  state?: (speaker: T) => ChoiceState;
  /** The word under a closed character. Needed with `onChoose`. */
  marks?: ChoiceMarks;
  /** The pointer came over a character: say its name. */
  onHover?: (speaker: T) => void;
  /** The key of the character being read aloud now (`useReadAloud`): drawn lit. */
  reading?: string | null;
  className?: string;
};

/** A speech bubble over two to four characters, its tail on the one speaking, the words shown or heard only; the characters can be tapped to answer "who said it". */
export function SpeakerBubble<T>({
  label,
  speakers,
  speakerKey,
  speakerLabel,
  renderSpeaker,
  text,
  showText = true,
  from = null,
  onSay,
  onChoose,
  state = () => "open",
  marks,
  onHover,
  reading = null,
  className,
}: SpeakerBubbleProps<T>) {
  if (speakers.length < 2 || speakers.length > 4)
    throw new RangeError(`a speaker bubble has two to four characters, not ${speakers.length}`);
  const at = from === null ? -1 : speakers.findIndex((s) => speakerKey(s) === from);
  if (from !== null && at < 0) throw new RangeError(`no character with the key ${from}`);
  const n = speakers.length;
  const body = showText ? <span className="type-body">{text}</span> : <Volume2 aria-hidden className="size-8" />;
  const bubble = cn(
    "relative mx-auto flex min-h-14 w-fit max-w-full min-w-24 items-center justify-center rounded-overlay border-2 border-border bg-card px-5 py-3 text-center text-card-foreground",
  );
  const tail =
    at < 0 ? null : (
      <span
        aria-hidden
        data-tail={from}
        className="absolute -bottom-2.5 size-4 -translate-x-1/2 rotate-45 border-r-2 border-b-2 border-border bg-card"
        // The tail's place is the middle of its character's column, as a share of the row.
        // (the columns are `gap-4` apart, 1rem, which is taken out of the row before it is shared.)
        style={{ left: `calc((100% - ${n - 1}rem) / ${n} * ${at + 0.5} + ${at}rem)` }}
      />
    );
  return (
    <section aria-label={label} className={cn("grid min-w-0 gap-5", className)}>
      {/* The tail is positioned against the row, so the bubble spans it and centres its own content. */}
      <div className="relative">
        {onSay ? (
          <Button
            onPress={onSay}
            aria-label={`Hear: ${text}`}
            className={cn(bubble, "cursor-pointer transition-state press")}
          >
            {body}
          </Button>
        ) : (
          <p className={bubble}>
            {body}
            {!showText && <span className="sr-only">{text}</span>}
          </p>
        )}
        {tail}
      </div>
      {onChoose ? (
        <ChoiceGrid
          label={label}
          items={[...speakers]}
          itemKey={speakerKey}
          itemLabel={speakerLabel}
          renderPicture={renderSpeaker}
          state={state}
          marks={marks ?? { picked: "Picked" }}
          onChoose={onChoose}
          onHover={onHover}
          reading={reading}
          columns={n}
        />
      ) : (
        <ul className="grid min-w-0 gap-4" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
          {speakers.map((s) => (
            <li
              key={speakerKey(s)}
              data-speaker={speakerKey(s)}
              data-reading={speakerKey(s) === reading || undefined}
              aria-label={speakerLabel(s)}
              onPointerEnter={onHover && ((e) => e.pointerType !== "touch" && onHover(s))}
              className={cn(
                "flex aspect-square min-w-0 items-center justify-center rounded-overlay border-2 border-border bg-card",
                speakerKey(s) === reading && "border-primary ring-4 ring-primary",
              )}
            >
              <span aria-hidden className="type-picture">
                {renderSpeaker(s)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
