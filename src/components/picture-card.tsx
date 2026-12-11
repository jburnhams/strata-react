import * as React from "react";
import { Check, X } from "lucide-react";
import { Button as AriaButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { numberWord } from "../lib/number-words";
import { Picture } from "./picture";

// One named picture, the thing every picture round draws (issue #542, Flashtap's story rounds). Checked first:
// `BoxedPicture` is a photo with boxes drawn on it and `Thumbnail` a file preview, neither a story thing; `Picture` is the
// bare icon with no name, state or speech; `ChoiceGrid`'s tile is a choice, which this is drawn inside, not instead of
// (a tile's `renderPicture` can return a `PictureCard`). So this is the one place for what a story picture needs that
// those do not: the spoken name, the missing and loading states, and the marks. Shaped that way because:
// - The picture is one of `src` (a file or URL) or `icon` (a `Picture` name: an emoji or a line icon). With neither, or
//   when the file does not load, the name is drawn big on a plain tile, never a broken image: a round still plays when
//   one picture is missing. `loading` is a skeleton of the same size, so nothing moves when it arrives.
// - The spoken name is built from the parts a language needs, `article` and `plural` with `count` ("a hat", "two hats"),
//   so an app says what the picture shows without gluing strings; `spokenName` is the pure function, exported for
//   an app that speaks it itself. The component only reports it (`onSay`, on press): the app's speech does the saying.
// - `correct` and `wrong` are a mark in the corner (a tick, a cross) as well as a colour, never colour alone; `selected`
//   is a heavier outline. They are drawn, not announced twice: a screen reader hears them in the name.
// - Not the tile of `ChoiceGrid`, `PlaceBoard` or `SceneBoard`, checked when those were moved onto `usePickPlace`: a
//   `ChoiceGrid` tile is a cell of a labelled grid with its own states and words, so a button would nest in it; a piece takes any node.
// - Sizes are the `ChoiceGrid` ones, so a card drops into a tile with no resizing; it fills its parent's width and is square.
// - Pressable only when it does something (`onPress` or `onSay`): a plain picture is an `img`, not a button.

/** The words for a picture's name in speech: "a hat", "two hats", "the frog". */
export function spokenName({
  name,
  plural,
  article,
  count,
}: {
  name: string;
  plural?: string;
  article?: string;
  count?: number;
}): string {
  if (count !== undefined && count !== 1) return `${numberWord(count) ?? count} ${plural ?? `${name}s`}`;
  return article ? `${article} ${name}` : name;
}

/** Props of `PictureCard`. */
export type PictureCardProps = {
  /** What it is called: "hat". Also the alt text unless `alt` says otherwise. */
  name: string;
  /** The picture's file or URL. */
  src?: string;
  /** Or a `Picture` name ("noto:cat"). With neither, the name is drawn instead. */
  icon?: string;
  /** What a screen reader hears if not the spoken name. */
  alt?: string;
  /** For the spoken name: "hats". Default `name` and "s". */
  plural?: string;
  /** For the spoken name: "a", "an", "the". */
  article?: string;
  /** How many the picture shows, for the spoken name. */
  count?: number;
  /** Pressed; the card is a button. */
  onPress?: () => void;
  /** Called on press with the spoken name, for the app's speech. */
  onSay?: (spoken: string) => void;
  /** Chosen; a pressable card with this set (even `false`) is a toggle button. */
  selected?: boolean;
  correct?: boolean;
  wrong?: boolean;
  /** The picture is still on its way: a skeleton of the same size. */
  loading?: boolean;
  disabled?: boolean;
  /** Words for the marks, for a screen reader: `{ correct: "right", wrong: "not this one" }`. Only needed if `correct` or `wrong` is used. */
  marks?: { correct: string; wrong: string };
  className?: string;
};

/** A named story picture: the picture, or its name when there is none, with the spoken name, a loading skeleton and shape marks for right and wrong. */
export function PictureCard({
  name,
  src,
  icon,
  alt,
  plural,
  article,
  count,
  onPress,
  onSay,
  selected,
  correct = false,
  wrong = false,
  loading = false,
  disabled = false,
  marks,
  className,
}: PictureCardProps) {
  if ((correct || wrong) && marks === undefined)
    throw new RangeError("`correct` and `wrong` need `marks`, the words a screen reader hears");
  const [broken, setBroken] = React.useState(false);
  React.useEffect(() => setBroken(false), [src]);
  const spoken = spokenName({ name, plural, article, count });
  const label = alt ?? spoken;
  const mark = correct ? marks?.correct : wrong ? marks?.wrong : undefined;
  const box = cn(
    "relative grid aspect-square w-full min-w-0 place-items-center overflow-hidden rounded-overlay border bg-card p-2",
    selected ? "border-2 border-primary" : "border-border",
    className,
  );

  if (loading) return <span aria-hidden className={cn(box, "block border-transparent bg-muted")} />;

  const drawn =
    src !== undefined && !broken ? (
      <img
        src={src}
        alt=""
        draggable={false}
        className="max-h-full max-w-full object-contain"
        onError={() => setBroken(true)}
      />
    ) : icon !== undefined ? (
      <Picture name={icon} label="" className="size-full object-contain" />
    ) : (
      <span className="type-heading break-words text-center">{name}</span>
    );
  const badge =
    correct || wrong ? (
      <span
        data-mark={correct ? "correct" : "wrong"}
        className={cn(
          "absolute top-1 right-1 grid size-6 place-items-center rounded-pill",
          correct ? "bg-success-subtle text-success" : "bg-danger-subtle text-danger",
        )}
      >
        {correct ? <Check aria-hidden className="size-4" /> : <X aria-hidden className="size-4" />}
      </span>
    ) : null;
  const named = mark ? `${label}, ${mark}` : label;

  if (onPress === undefined && onSay === undefined)
    return (
      <span role="img" aria-label={named} className={box}>
        {drawn}
        {badge}
      </span>
    );
  return (
    <AriaButton
      aria-label={named}
      aria-pressed={selected}
      isDisabled={disabled}
      onPress={() => {
        onSay?.(spoken);
        onPress?.();
      }}
      className={cn(
        box,
        "transition-state press cursor-pointer focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50",
      )}
    >
      {drawn}
      {badge}
    </AriaButton>
  );
}
