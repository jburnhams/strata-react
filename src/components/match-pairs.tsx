import * as React from "react";
import { Check } from "lucide-react";
import { Button as AriaButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { Button } from "./button";
import { usePickPlace } from "./use-pick-place";

// Two columns of cards, each joined to its pair (issue #537, Flashtap's story rounds: cause and effect, problem and fix,
// material and job, more or fewer). Checked first: `PlaceBoard` puts pieces in places, a different shape (many pieces,
// each place takes one, the places are the answer); `ChoiceGrid` picks one of many; `PairVote` is two people voting, not a
// match. Here both sides are cards and either may be picked up first, so this is a board of its own on `usePickPlace`,
// the gesture `SceneBoard` and `PlaceBoard` share. Shaped that way because:
// - Both ways to join, the same words: tap a card then its pair (either side first), or drag one onto the other. Tab
//   walks the cards, with one held the cards on the other side are the targets, Enter or Space joins. Each card is said on
//   focus (`onSay`), which is how a child who cannot read the card gets it.
// - A joined pair is drawn with the same number on both cards (a shape, not a colour), so it reads on a phone where a line
//   between columns would cross the page. Tapping a joined card breaks its pair (`onUndo`); nothing else removes one.
// - The pairs are the app's, as `SceneBoard`'s log: `pairs` in, `onJoin` out, so the app's own state is the answer and it
//   can restore a half-done round. One to one by default (a card joins once); `many` lets several left cards share a right.
// - Checking is the app's `answer` (left id to right id), or `immediate`: each join is judged as it is made, a wrong one is
//   refused (it springs back: nothing is joined) and reported to `onAttempt`, so the app counts attempts. Without `immediate`
//   every join is kept and the Check reports `matchResult`: right, wrong or missing, per left card, never which is right.
// - `decoys` are just extra right cards the answer does not use; nothing in the board is special about them.
// - `rows` puts the left cards in a row above the right ones, for a phone; `columns` (default) is two columns.

/** One card: its words and, if it has one, its picture. */
export type MatchCard = {
  id: string;
  /** Its text, shown and read by a screen reader. */
  label: string;
  /** What is said for it when the app speaks (on focus); default `label`. */
  say?: string;
  /** A picture: an emoji, an `<img alt="">` or a drawing. */
  picture?: React.ReactNode;
};

/** One join: a left card and the right card it is joined to. */
export type MatchPair = { left: string; right: string };

/** For each left card: right, wrong or missing (never joined). */
export type MatchResult = Record<string, "right" | "wrong" | "missing">;

/** Judges the pairs against `answer` (left id to right id). */
export function matchResult(pairs: readonly MatchPair[], answer: Readonly<Record<string, string>>): MatchResult {
  const out: MatchResult = {};
  for (const left of Object.keys(answer)) {
    const p = pairs.find((q) => q.left === left);
    out[left] = p === undefined ? "missing" : p.right === answer[left] ? "right" : "wrong";
  }
  return out;
}

/** Props of `MatchPairs`. */
export type MatchPairsProps = {
  /** Names the board: "Match each cause to its effect". */
  label: string;
  left: readonly MatchCard[];
  /** The right cards, with any decoys the answer does not use. */
  right: readonly MatchCard[];
  /** The joins so far: the app's. */
  pairs: readonly MatchPair[];
  /** A pair was made (a tap then a tap, or a drop). The app adds it. */
  onJoin: (pair: MatchPair) => void;
  /** A joined card was tapped: the app removes the pair. */
  onUndo: (pair: MatchPair) => void;
  /** The key, left id to right id. Needed for `immediate` and for the result a Check reports. */
  answer?: Readonly<Record<string, string>>;
  /** Judge each join as it is made: a wrong one is refused and reported to `onAttempt`. Needs `answer`. */
  immediate?: boolean;
  /** A join was tried: whether it was right. Called for every join when `immediate`. */
  onAttempt?: (pair: MatchPair, right: boolean) => void;
  /** A right card may be joined by several left cards. Default one to one. */
  many?: boolean;
  /** A card should be said: on focus. */
  onSay?: (say: string) => void;
  /** Words for the state: `{ held: "Picked up" }`. */
  marks: { held: string };
  /** The Check, drawn big under the board: reports `matchResult` against `answer`. */
  check?: { label: string; onCheck: (result: MatchResult) => void; disabled?: boolean };
  /** `columns` (default) or `rows`, for a phone. */
  layout?: "columns" | "rows";
  /** Nothing moves. */
  locked?: boolean;
  className?: string;
};

const L = "l:";
const R = "r:";

/** Two sets of cards joined in pairs by two taps, by keyboard or by dragging; the app owns the pairs and the key. */
export function MatchPairs({
  label,
  left,
  right,
  pairs,
  onJoin,
  onUndo,
  answer,
  immediate = false,
  onAttempt,
  many = false,
  onSay,
  marks,
  check,
  layout = "columns",
  locked = false,
  className,
}: MatchPairsProps) {
  if (immediate && answer === undefined) throw new RangeError("`immediate` needs `answer`");
  const joinedLeft = new Set(pairs.map((p) => p.left));
  const joinedRight = new Set(pairs.map((p) => p.right));
  const split = (key: string) => (key.startsWith(L) ? { l: key.slice(2) } : { r: key.slice(2) });
  const accepts = (a: string, b: string) => {
    if (a.startsWith(L) === b.startsWith(L)) return false;
    const l = a.startsWith(L) ? a.slice(2) : b.slice(2);
    const r = a.startsWith(R) ? a.slice(2) : b.slice(2);
    return !joinedLeft.has(l) && (many || !joinedRight.has(r));
  };
  const pp = usePickPlace({
    locked,
    accepts,
    onDrop: (a, b) => {
      const pair: MatchPair = { left: (split(a).l ?? split(b).l)!, right: (split(a).r ?? split(b).r)! };
      const right = answer === undefined ? true : answer[pair.left] === pair.right;
      if (answer !== undefined) onAttempt?.(pair, right);
      if (immediate && !right) return;
      onJoin(pair);
    },
  });
  const numberOf = (pair: MatchPair) => pairs.indexOf(pair) + 1;
  // With `many` a right card can be in several pairs: it shows each of their numbers.
  const numbersOn = (c: MatchCard, side: "l" | "r") =>
    pairs.filter((p) => (side === "l" ? p.left === c.id : p.right === c.id)).map(numberOf);

  const card = (c: MatchCard, side: "l" | "r") => {
    const key = (side === "l" ? L : R) + c.id;
    const pair = pairs.find((p) => (side === "l" ? p.left === c.id : p.right === c.id));
    const holding = pp.held === key;
    const source = pp.source(key);
    const target = pp.target(key);
    return (
      <li key={key} className="min-w-0">
        <AriaButton
          aria-label={pair ? `${c.label}, joined, pair ${numbersOn(c, side).join(", ")}` : c.label}
          aria-pressed={pair ? undefined : holding}
          isDisabled={locked}
          data-held={source["data-held"]}
          data-over={target["data-over"]}
          data-open={target["data-open"]}
          data-joined={pair ? "" : undefined}
          data-dragging={source["data-dragging"]}
          onFocus={() => onSay?.(c.say ?? c.label)}
          onPointerDown={pair ? undefined : source.onPointerDown}
          onClick={() => {
            if (pp.held !== null && pp.held !== key && accepts(pp.held, key)) target.onClick();
            else if (pair) onUndo(pair);
            else source.onClick();
          }}
          ref={target.ref as unknown as React.Ref<HTMLButtonElement>}
          className={cn(
            "relative flex min-h-20 w-full cursor-pointer items-center gap-2 rounded-overlay border-2 border-border bg-card p-3 text-left text-card-foreground select-none outline-offset-2 transition-state press",
            "hover:border-primary focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-default",
            !locked && !pair && "touch-none",
            "data-[open]:border-info data-[open]:bg-info-subtle data-[over]:border-primary data-[over]:ring-4 data-[over]:ring-primary",
            "data-[held]:border-primary data-[held]:ring-4 data-[held]:ring-primary data-[dragging]:opacity-60",
            "data-[joined]:border-success data-[joined]:bg-success-subtle",
          )}
        >
          {c.picture !== undefined && (
            <span aria-hidden className="grid size-12 shrink-0 place-items-center">
              {c.picture}
            </span>
          )}
          <span className="type-body min-w-0 font-medium break-words">{c.label}</span>
          {holding && <span className="type-caption ml-auto shrink-0 text-primary">{marks.held}</span>}
          {pair && (
            <span
              data-pair-number
              aria-hidden
              className="type-label ml-auto grid size-7 shrink-0 place-items-center rounded-pill bg-primary text-primary-foreground tabular-nums"
            >
              {numbersOn(c, side).join(", ")}
            </span>
          )}
        </AriaButton>
      </li>
    );
  };

  const list = (cards: readonly MatchCard[], side: "l" | "r") => (
    <ul
      className={cn(
        "grid min-w-0 list-none content-start gap-3 p-0",
        layout === "rows" && "grid-cols-[repeat(auto-fit,minmax(9rem,1fr))]",
      )}
    >
      {cards.map((c) => card(c, side))}
    </ul>
  );

  return (
    <section aria-label={label} className={cn("grid min-w-0 gap-4", className)}>
      <div className={cn("grid min-w-0 gap-6", layout === "columns" ? "grid-cols-2" : "grid-cols-1")}>
        {list(left, "l")}
        {list(right, "r")}
      </div>
      {check && answer && (
        <div className="flex justify-center">
          <Button
            variant="default"
            size="lg"
            disabled={check.disabled || locked}
            onClick={() => check.onCheck(matchResult(pairs, answer))}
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
