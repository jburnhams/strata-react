import * as React from "react";
import { Check } from "lucide-react";
import { Button as AriaButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { numberWord } from "../lib/number-words";
import { Button } from "./button";
import { usePickPlace } from "./use-pick-place";

// Things sorted into two to four labelled bins, by a rule the story gives or to share fairly (issue #538, Flashtap's story
// rounds). Checked first: `PictureGroup` and `EqualGroups` draw groups, they do not move things between them; `PlaceBoard`
// puts each piece in its own place, and a bin takes many. So this is the sorting board on `usePickPlace`, the gesture
// `PlaceBoard` and `SceneBoard` share. Shaped that way because:
// - The placement is the app's (`placed`: item id to bin id, an item not in it is in the pile), as `SceneBoard`'s log, and
//   the board reports each move (`onPlace`, `bin: null` for back to the pile). Things move between bins freely until the
//   Check, which is how a child changes their mind.
// - Three ways to be right, one pure function, `sortResult`: a `key` (each item's bin); `equalShare` (every bin holds the
//   same, in any assignment, with the `remainder` left in the pile when the count does not divide); or neither, an open
//   sort ("name your rule" comes after), where the board reports the placement and the app judges. The result names what is
//   wrong (`wrong` items, `unequal` bins) and never what is right, so a hint need not give the answer.
// - A bin is a labelled group with its count in its name ("Things that float, 2 things"); `showCount` also draws the number,
//   off for early counting rounds where counting is the work. The bin's own control is its header, "Put in <label>", which
//   is lit while something is held; the things inside are the sources, so a nested button is never a target.
// - `capacity` closes a bin when it is full, which is how "one each" is taught.
// - Each thing is said on focus (`onSay`), so a child who cannot read the label hears it.

/** One thing to sort. */
export type SortItem = {
  id: string;
  label: string;
  /** What is said for it; default `label`. */
  say?: string;
  /** A picture: an emoji, an `<img alt="">` or a drawing. */
  picture?: React.ReactNode;
};

/** One bin. */
export type SortBin = {
  id: string;
  /** What goes in it: "Things that float". */
  label: string;
  /** A picture to name it by. */
  picture?: React.ReactNode;
  /** The most it holds. */
  capacity?: number;
};

/** How a sort went. `right` is whether the sort is right; the lists say what is not, without saying where it goes. */
export type SortResult = {
  right: boolean;
  /** Items in a bin that is not theirs (with a `key`), or in no bin at all. */
  wrong: string[];
  /** Bins whose count is not the fair share, `floor(items / bins)` (with `equalShare`). */
  unequal: string[];
  /** Items not yet in a bin. */
  unplaced: string[];
};

/** Judges a sort. With a `key`, each item must be in its bin; with `equalShare`, every bin must hold the same and what is left (`items % bins`) stays in the pile; with neither, it is `right` and the app judges. */
export function sortResult({
  items,
  bins,
  placed,
  key,
  equalShare = false,
}: {
  items: readonly SortItem[];
  bins: readonly SortBin[];
  placed: Readonly<Record<string, string>>;
  key?: Readonly<Record<string, string>>;
  equalShare?: boolean;
}): SortResult {
  const unplaced = items.filter((i) => placed[i.id] === undefined).map((i) => i.id);
  const wrong = key === undefined ? [] : items.filter((i) => placed[i.id] !== key[i.id]).map((i) => i.id);
  const counts = bins.map((b) => items.filter((i) => placed[i.id] === b.id).length);
  const each = Math.floor(items.length / Math.max(1, bins.length));
  const unequal = equalShare ? bins.filter((_, i) => counts[i] !== each).map((b) => b.id) : [];
  const left = equalShare ? (unplaced.length === items.length % bins.length ? [] : ["pile"]) : [];
  return { right: wrong.length === 0 && unequal.length === 0 && left.length === 0, wrong, unequal, unplaced };
}

/** Props of `SortBins`. */
export type SortBinsProps = {
  /** Names the board: "Sort the things that float". */
  label: string;
  items: readonly SortItem[];
  bins: readonly SortBin[];
  /** Where each thing is: item id to bin id; an item not in it is in the pile. The app's. */
  placed: Readonly<Record<string, string>>;
  /** A thing was put in a bin, or back in the pile (`bin` null). */
  onPlace: (item: string, bin: string | null) => void;
  /** The key, item id to bin id, for a rule the app knows. */
  answer?: Readonly<Record<string, string>>;
  /** Right when every bin holds the same, whichever things they hold. */
  equalShare?: boolean;
  /** Draw the number in each bin. Default true. */
  showCount?: boolean;
  /** A thing should be said: on focus. */
  onSay?: (say: string) => void;
  /** Words for the state and the pile: `{ held: "Picked up", pile: "Left to share" }`. */
  marks: { held: string; pile: string };
  /** The Check, drawn big under the board; its report is `sortResult`, and the placement. */
  check?: {
    label: string;
    onCheck: (result: SortResult, placed: Readonly<Record<string, string>>) => void;
    disabled?: boolean;
  };
  /** Nothing moves. */
  locked?: boolean;
  className?: string;
};

const PILE = "~pile";

const countWords = (n: number) => `${numberWord(n) ?? n} ${n === 1 ? "thing" : "things"}`;

/** Things sorted into labelled bins by two taps, by keyboard or by dragging; the app owns the placement and the rule. */
export function SortBins({
  label,
  items,
  bins,
  placed,
  onPlace,
  answer,
  equalShare = false,
  showCount = true,
  onSay,
  marks,
  check,
  locked = false,
  className,
}: SortBinsProps) {
  if (bins.length < 2 || bins.length > 4) throw new RangeError(`a sort has 2 to 4 bins, not ${bins.length}`);
  const inBin = (id: string) => items.filter((i) => placed[i.id] === id);
  const pile = items.filter((i) => placed[i.id] === undefined);
  const pp = usePickPlace({
    locked,
    accepts: (item, bin) => {
      if (bin === PILE) return placed[item] !== undefined;
      const b = bins.find((q) => q.id === bin);
      return placed[item] !== bin && (b?.capacity === undefined || inBin(bin).length < b.capacity);
    },
    onDrop: (item, bin) => onPlace(item, bin === PILE ? null : bin),
  });

  const thing = (i: SortItem) => {
    const source = pp.source(i.id);
    const holding = pp.held === i.id;
    return (
      <li key={i.id}>
        <AriaButton
          aria-label={i.label}
          aria-pressed={holding}
          isDisabled={locked}
          data-held={source["data-held"]}
          data-dragging={source["data-dragging"]}
          onFocus={() => onSay?.(i.say ?? i.label)}
          onPointerDown={source.onPointerDown}
          onClick={source.onClick}
          className="relative flex min-h-16 min-w-16 cursor-pointer touch-none flex-col items-center justify-center gap-1 rounded-overlay border-2 border-border bg-card p-2 text-card-foreground select-none outline-offset-2 transition-state press hover:border-primary focus-visible:outline-2 focus-visible:outline-ring data-[dragging]:opacity-60 data-[held]:border-primary data-[held]:ring-4 data-[held]:ring-primary disabled:cursor-default"
        >
          {i.picture !== undefined && (
            <span aria-hidden className="grid size-12 place-items-center">
              {i.picture}
            </span>
          )}
          <span className="type-caption">{i.label}</span>
          {holding && <span className="type-caption text-primary">{marks.held}</span>}
        </AriaButton>
      </li>
    );
  };

  const header = (id: string, text: string, picture?: React.ReactNode, count?: number) => {
    const t = pp.target(id);
    return (
      <AriaButton
        aria-label={`Put in ${text}`}
        isDisabled={locked || pp.held === null}
        data-over={t["data-over"]}
        data-open={t["data-open"]}
        onClick={t.onClick}
        ref={t.ref as unknown as React.Ref<HTMLButtonElement>}
        className="flex min-h-12 w-full items-center gap-2 rounded-control border-2 border-transparent px-2 text-left outline-offset-2 transition-state focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-default data-[open]:border-info data-[open]:bg-info-subtle data-[over]:border-primary data-[over]:ring-4 data-[over]:ring-primary"
      >
        {picture !== undefined && (
          <span aria-hidden className="grid size-10 shrink-0 place-items-center">
            {picture}
          </span>
        )}
        <span className="type-heading min-w-0 flex-1 break-words">{text}</span>
        {count !== undefined && (
          <span data-count className="type-figure tabular-nums">
            {count}
          </span>
        )}
      </AriaButton>
    );
  };

  return (
    <section aria-label={label} className={cn("grid min-w-0 gap-4", className)}>
      <div className="grid min-w-0 gap-4 [grid-template-columns:repeat(auto-fit,minmax(11rem,1fr))]">
        {bins.map((b) => {
          const here = inBin(b.id);
          return (
            <div
              key={b.id}
              role="group"
              aria-label={`${b.label}, ${countWords(here.length)}`}
              className="grid min-w-0 content-start gap-2 rounded-overlay border-2 border-dashed border-border bg-surface-sunken p-2"
            >
              {header(b.id, b.label, b.picture, showCount ? here.length : undefined)}
              <ul className="flex min-h-16 list-none flex-wrap gap-2 p-0">{here.map(thing)}</ul>
            </div>
          );
        })}
      </div>
      <div
        role="group"
        aria-label={`${marks.pile}, ${countWords(pile.length)}`}
        className="grid min-w-0 gap-2 rounded-overlay bg-muted p-2"
      >
        {header(PILE, marks.pile, undefined, showCount ? pile.length : undefined)}
        <ul className="flex min-h-16 list-none flex-wrap gap-2 p-0">{pile.map(thing)}</ul>
      </div>
      {check && (
        <div className="flex justify-center">
          <Button
            variant="default"
            size="lg"
            disabled={check.disabled || locked}
            onClick={() => check.onCheck(sortResult({ items, bins, placed, key: answer, equalShare }), placed)}
          >
            <Check aria-hidden strokeWidth={3} />
            {check.label}
            <Check aria-hidden strokeWidth={3} />
          </Button>
        </div>
      )}
    </section>
  );
}
