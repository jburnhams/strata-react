import * as React from "react";
import { Check, Volume2 } from "lucide-react";
import { Button, GridList, GridListItem } from "react-aria-components";
import { captionInTile, pictureInTile, pictureOnOneLine, textInTile, useBeckon } from "../lib/beckon";
import { cn } from "../lib/utils";
import { Status } from "./status";

// One question, a few pictures, exactly one right answer, tapped by someone who may not read yet:
// Flashtap's rounds ("Find the cow", "How many apples?") for children of two to five. Jonathan,
// 2026-11-22: "add components to strata react as needed"; Flashtap had hand-built these tiles in
// its own CSS. Neither existing grid fits. `SelectableGrid` keeps a set of chosen tiles for a bulk
// action and draws a checkbox; `TileGrid` opens a link and has no answer state. Here a press is an
// answer, an answer cannot be taken back, and the grid ends once the right one is shown.
//
// Behaviour is React Aria's GridList with `layout="grid"` and `onAction` (as `TileGrid`): a labelled
// grid whose arrow keys move across and down, Enter or a press answers, type-ahead by name. A tile
// already answered is in `disabledKeys` with `disabledBehavior="all"`, so it cannot be pressed twice
// or focused, and assistive technology hears it as unavailable; once a tile is `right` or `answer`
// every tile is disabled, so the grid needs no separate "finished" prop that could disagree with
// the tiles. Checked in `useGridListItem`: a disabled key with behaviour "all" gets no press, no
// focus and `aria-disabled`.
//
// The state of each tile is the app's (it knows the answer key; strata-react never does): `open`,
// `wrong` (tapped, not it), `right` (tapped, it) or `answer` (the right one shown because the tries
// ran out), and `picked` for a choice with no answer key at all ("Which one next?", "How was that
// one?", issue #306): the tile chosen, drawn with the primary border on the sunken surface (as a
// chosen `SelectableGrid` tile), never the success tint, which would say "correct" about a
// preference. `picked` closes the grid like `right`, so a second tap cannot land while the app's
// request runs, and the app may keep the grid on screen with the word "Picked" or "Sending…" until
// the request answers. A grid with no answer key passes `marks={{ picked: "…" }}` only. Each closed state carries its word under the picture (`marks`, required, so a state is
// never colour alone) and in the tile's name ("Cow, not this one"). Wrong is greyed and neutral,
// never red: a mistake is not punished (the early-years spec behind Flashtap, §17). Right and answer
// get the success role's border and tint.
//
// Sizes are for small, imprecise fingers: tiles at least 120px (`md`) or 160px (`lg`) square, well
// over the 44px touch minimum, growing to fill the row. The picture uses `type-picture`, the one
// step above 28px outside Persuade, because an emoji or a numeral a child must recognise across a
// table is a picture, not text to read. Feedback in sound (saying "No, that's a pig") is the app's.
//
// Two asks from Flashtap's owner (2026-11-27, "grow with viewport to fill ... pulse randomly alternately the answer
// buttons to make clearer which to press"): `stretch` shares the row out between the tiles there are (CSS grid
// `auto-fit`, which drops the empty tracks `auto-fill` keeps), so four tiles fill a wide screen instead of sitting at
// their minimum on its left; `beckon` makes the open tiles pulse one at a time, in a random order, so a child who
// does not know what to do sees that the pictures are what to press. A pulse is a slight swell and the primary
// border, never colour alone moving; it stops once the grid closes, never lands on a tile already tried, and is
// collapsed by the base layer's reduced-motion rule. Its first pulse waits one beat, so the prompt is heard first.
// Character by frequency: a round is a rare, deliberate act for its player, and the pulse is the app's to turn on.
// The tile is a size container and its picture is capped at 75% of it (`pictureInTile`), so an app that grows the
// picture step with the screen (as Flashtap does once tiles stretch) never pushes a picture out of a small tile; a
// picture that is a word ("Wednesday") is made smaller by its length, so the whole word fits across.
//
// `fitLine` (issue #505, Flashtap's number sentences): a picture that is a line of text ("3 + 4 = 7") stays on one line
// and shrinks with its length to fit the tile, down to a minimum size, instead of wrapping into two lines of a tile
// that is only as tall as it is wide. It is a prop here, not an app's CSS utility, so the fit knows the tile's width
// (the tile is a size container) and the tile's own `type-picture` step.
//
// For a learner who cannot read a tile's word yet (Flashtap's owner, 2026-11-29: day and month names, "speaking them
// means reading not needed"): `renderCaption` puts a line under the picture ("12 December" under a tree), `onHover`
// lets the app say a tile's word when a mouse comes over it (a touch presses, and the app already says what was
// pressed), and `reading` lights the tile being read aloud, so a round can read its tiles once in turn
// (`useReadAloud`) with the eye led to each as it is said. The light is the beckon's border plus a ring, held still
// (a highlight that waits on speech, not motion), and beckoning waits until the reading is over. Hover is the
// pointer's own `pointerenter`, not React Aria's `onHoverStart`, which a disabled tile never gets: a tile already
// tried can still be heard.

// Two more asks, from the story rounds (issues #533 and #530, Flashtap 2026-12-11). `badge` is a word kept on a tile
// whatever its state, for something the tile has already had: a story's cover with "Heard" is a choice that can be made
// again (the tile is still `open`), so it is a mark of its own, drawn as a tick and the word in the tile's corner and
// said in its name, never colour alone. It is why there is no `StoryPicker`: covers with a done mark are this grid
// with a `badge`. `columns` fixes the number of tiles in a row (a strip of three panels, two to four characters under
// a bubble), where `auto-fill` would wrap a short row; the tiles still grow to fill it and shrink with the screen.

/** Where a tile stands in the round: not yet tried, tried and wrong, tried and right, or shown as the answer after the tries ran out. */
export type ChoiceState = "open" | "wrong" | "right" | "answer" | "picked";

/** The word under each closed tile. A quiz gives `wrong`, `right` and `answer` (and `picked` if it ever uses it); a choice with no answer key gives only `picked`. A state with no word draws no word, so name every state the grid can reach. */
export type ChoiceMarks =
  | (Record<"wrong" | "right" | "answer", string> & { picked?: string })
  | { picked: string; wrong?: never; right?: never; answer?: never };

/** Smallest tile side: `md` 120px, `lg` 160px. Tiles grow to fill the row. */
export type ChoiceSize = "md" | "lg";

const minSide: Record<ChoiceSize, number> = { md: 120, lg: 160 };
// Tiles of wrapped text are wider at least, so two answers share a phone's row only when each can hold its words at a
// readable size; narrower, the grid drops to one column (`auto-fill` with this minimum) instead of squeezing both.
const textMinSide: Record<ChoiceSize, number> = { md: 160, lg: 180 };
const closed = (s: ChoiceState) => s === "right" || s === "answer" || s === "picked";

/** Props of `ChoiceGrid`. */
export type ChoiceGridProps<T> = {
  /** Names the grid: "Choices", or the question itself ("Find the cow"). */
  label: string;
  items: T[];
  itemKey: (item: T) => string;
  /** What the picture is, said by a screen reader and used for type-ahead: "cow", "3". Never drawn, which would give the answer away. */
  itemLabel: (item: T) => string;
  /** The picture: an emoji, a numeral or an `<img alt="">`; drawn at `type-picture`. */
  renderPicture: (item: T) => React.ReactNode;
  /** Each tile's state in the round. The app owns the answer; the grid only draws it. */
  state: (item: T) => ChoiceState;
  /** The word under a closed tile, for each closed state: `{ wrong: "Not this one", right: "Right", answer: "This one" }`, or `{ picked: "Picked" }` where there is no answer key. */
  marks: ChoiceMarks;
  /** An open tile was pressed (pointer, touch, Enter or Space). */
  onChoose: (item: T) => void;
  /** Default `md`. */
  size?: ChoiceSize;
  /** Share the row out between the tiles there are, so a few tiles fill a wide screen; default off (tiles keep to their minimum and the rest of the row is empty). */
  stretch?: boolean;
  /** Pulse the open tiles one at a time in a random order, every `beckonMs`, until the grid closes. */
  beckon?: boolean;
  /** Time between pulses while `beckon`; default 1600. */
  beckonMs?: number;
  /** A line under the picture, for a learner who cannot read the picture's word yet ("12 December" under a Christmas tree, "1" under Monday). Fitted to the tile. Default: none. */
  renderCaption?: (item: T) => React.ReactNode;
  /** The pointer came over a tile (a mouse or pen, never a touch, which presses instead): say its word, so a tile can be heard before it is chosen. */
  onHover?: (item: T) => void;
  /** A speaker button on each tile that says it without choosing it, for a touch screen, which has no hover. Only on a tile still open to choose. Default: none. */
  onHear?: (item: T) => void;
  /** Keep each tile's picture on one line and scale it to the tile, for text that is more than a word or a numeral ("3 + 4 = 7"); `{ min }` sets the smallest size in px (default 16). Default off: a word or a picture, as before. */
  fitLine?: boolean | { min?: number };
  /** Draw each tile's picture, when it is text, as words that wrap and scale to the tile (a story's answer: "the glue held it"): sized by the longest answer and the tile's width, so one question's tiles share a size, never below `{ min }` px (default 16), and past that a tile grows taller (tiles in a row may then differ in height) rather than cut the answer off. Tiles are wider at least, so a phone shows one column when two answers would not fit. A picture that is not text is drawn as before. Default off. */
  fitText?: boolean | { min?: number };
  /** The key of the tile being read aloud now (`useReadAloud`): drawn lit, and nothing beckons while it is set. */
  reading?: string | null;
  /** A word kept on a tile whatever its state, with a tick, for what it has already had ("Heard", "Done"); null for none. It is part of the tile's name. A tile with a badge can still be chosen. */
  badge?: (item: T) => string | null;
  /** A fixed number of tiles in each row (a strip of 2 to 5), not as many as fit; the tiles share the row. Default: as many as fit. */
  columns?: number;
  className?: string;
};

// `wordPx`: the width the longest word needs at the smallest text size, so a column is never narrower than that and the
// text keeps its minimum (a phone gets one column) rather than shrinking below it.
const columnsOf = (size: ChoiceSize, stretch = false, fixed?: number, text = false, wordPx = 0) => {
  if (fixed !== undefined && (!Number.isInteger(fixed) || fixed < 1))
    throw new RangeError(`columns must be a whole number from 1, not ${fixed}`);
  return {
    gridTemplateColumns:
      fixed === undefined
        ? `repeat(${stretch ? "auto-fit" : "auto-fill"}, minmax(min(${Math.max((text ? textMinSide : minSide)[size], wordPx)}px, 100%), 1fr))`
        : `repeat(${fixed}, minmax(0, 1fr))`,
  };
};

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
/** The length of a drawn picture that is a string, in characters a person sees; 0 for anything that is not text (an `img`, an icon), which `fitText` leaves as it was. */
const textLength = (drawn: React.ReactNode) =>
  typeof drawn === "string" ? [...graphemes.segment(drawn.trim())].length : 0;

/** A grid of large picture tiles for answering one question with a tap: each tile open, wrong, right, shown as the answer or (no answer key) picked, with its word; answered tiles cannot be pressed again, and the grid closes once the answer shows. */
export function ChoiceGrid<T>({
  label,
  items,
  itemKey,
  itemLabel,
  renderPicture,
  state,
  marks,
  onChoose,
  size = "md",
  stretch = false,
  beckon = false,
  beckonMs = 1600,
  renderCaption,
  onHover,
  onHear,
  reading = null,
  fitLine = false,
  fitText = false,
  badge,
  columns,
  className,
}: ChoiceGridProps<T>) {
  const byKey = new Map(items.map((item) => [itemKey(item), item]));
  // The longest answer sets every tile's text size, so a question's tiles are one size (see `textInTile`).
  const texts = fitText ? items.map((item) => renderPicture(item)) : [];
  const longest = Math.max(0, ...texts.map(textLength));
  const longestWord = Math.max(
    0,
    ...texts.flatMap((t) => (typeof t === "string" ? t.split(/\s+/).map(textLength) : [])),
  );
  const over = items.some((item) => closed(state(item)));
  const disabledKeys = items.filter((item) => over || state(item) !== "open").map(itemKey);
  const lit = useBeckon(
    beckon && !over && reading === null,
    items.filter((item) => state(item) === "open").map(itemKey),
    beckonMs,
  );

  return (
    <GridList
      aria-label={label}
      layout="grid"
      disabledKeys={disabledKeys}
      disabledBehavior="all"
      onAction={(key) => {
        const item = byKey.get(String(key));
        if (item !== undefined) onChoose(item);
      }}
      className={cn("grid min-w-0 gap-4 outline-none", className)}
      style={columnsOf(
        size,
        stretch,
        columns,
        longest > 0,
        // 0.6 em a letter, as in `textInTile`, plus the tile's padding
        Math.ceil(longestWord * 0.6 * (fitText === true || fitText === false ? 16 : (fitText.min ?? 16))) + 32,
      )}
    >
      {items.map((item) => {
        const key = itemKey(item);
        const s = state(item);
        const mark = s === "open" ? null : ((marks as Partial<Record<ChoiceState, string>>)[s] ?? null);
        const badged = badge?.(item) ?? null;
        const said = [itemLabel(item), badged, mark].filter((w): w is string => !!w);
        return (
          <GridListItem
            key={key}
            id={key}
            textValue={itemLabel(item)}
            aria-label={said.map((w, i) => (i === 0 ? w : w.toLowerCase())).join(", ")}
            data-choice={s}
            data-beckon={key === lit?.key || undefined}
            data-reading={key === reading || undefined}
            // Pointer events, not React Aria's hover: a tile already answered is disabled, and its word can still be heard.
            onPointerEnter={onHover && ((e) => e.pointerType !== "touch" && onHover(item))}
            className={cn(
              "@container relative flex aspect-square min-w-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-overlay border-2 border-border bg-card p-2 text-card-foreground select-none outline-offset-2 transition-state press",
              "hover:border-primary disabled:cursor-default disabled:hover:border-border",
              key === lit?.key && cn(lit.className, "border-primary"),
              key === reading && "border-primary ring-4 ring-primary",
              (s === "right" || s === "answer") &&
                "border-4 border-success bg-success-subtle disabled:hover:border-success",
              s === "picked" && "border-4 border-primary bg-surface-sunken disabled:hover:border-primary",
              // room above the words for the speaker button, which sat on top of them
              onHear && !over && s === "open" && "pt-12",
            )}
          >
            {onHear && !over && s === "open" && (
              <Button
                aria-label={`Hear ${itemLabel(item)}`}
                onPress={() => onHear(item)}
                className="absolute top-1 right-1 z-10 flex size-11 cursor-pointer items-center justify-center rounded-full border border-border bg-card text-foreground outline-offset-2 press"
              >
                <Volume2 aria-hidden className="size-5" />
              </Button>
            )}
            {(() => {
              const drawn = renderPicture(item);
              return (
                <span
                  aria-hidden
                  className={cn(
                    "type-picture transition-state",
                    fitLine && "max-w-full overflow-hidden",
                    s === "wrong" && "opacity-40",
                  )}
                  style={
                    fitText && textLength(drawn) > 0
                      ? textInTile(longest, fitText === true ? undefined : fitText.min, longestWord)
                      : fitLine
                        ? pictureOnOneLine(drawn, fitLine === true ? undefined : fitLine.min)
                        : pictureInTile(drawn)
                  }
                >
                  {drawn}
                </span>
              );
            })()}
            {renderCaption &&
              (() => {
                const caption = renderCaption(item);
                return (
                  <span
                    aria-hidden
                    data-caption
                    className={cn("type-body max-w-full truncate font-medium", s === "wrong" && "opacity-40")}
                    style={captionInTile(caption)}
                  >
                    {caption}
                  </span>
                );
              })()}
            {mark && (
              <Status tone={s === "wrong" || s === "picked" ? "neutral" : "success"} className="max-w-full truncate">
                {mark}
              </Status>
            )}
            {badged && (
              <span data-badge className="absolute top-1 right-1 left-1 flex justify-end">
                <Status tone="success" icon={Check} className="max-w-full truncate">
                  {badged}
                </Status>
              </span>
            )}
          </GridListItem>
        );
      })}
    </GridList>
  );
}

/** The loading shape of a `ChoiceGrid`: `count` tiles at the same size, for a `DataView` skeleton. */
export function ChoiceGridSkeleton({
  count = 4,
  size = "md",
  stretch = false,
  columns,
  className,
}: {
  /** As the grid it stands in for. */
  columns?: number;
  count?: number;
  size?: ChoiceSize;
  /** As the grid it stands in for. */
  stretch?: boolean;
  className?: string;
}) {
  return (
    <div aria-hidden className={cn("grid min-w-0 gap-4", className)} style={columnsOf(size, stretch, columns)}>
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className="block aspect-square rounded-overlay bg-muted" />
      ))}
    </div>
  );
}
