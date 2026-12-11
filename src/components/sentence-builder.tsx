import { Volume2 } from "lucide-react";
import { IconButton } from "./button";
import { PlaceBoard, type PlaceState } from "./place-board";
import { cn } from "../lib/utils";

// Words put in order to make a sentence (issue #529, Flashtap's story rounds, 2026-12-11): the child hears a sentence,
// then builds it from word tiles, with a capital letter and a full stop as tiles of their own when the round teaches
// them. `PlaceBoard` was checked first, as the issue asked, and is the board: pieces and a row of one-piece places is
// already "put these in order", with two taps, drag, `limit`, Check greyed until all are placed. The three gaps (text
// pieces, tiles as wide as their word, the places side by side) are props of it now (`tile="word"`, `onPick`), so this is
// only the sentence's own parts: the tiles (words, plus a capital and a stop on request), the slots, a replay button, and
// the order as a result. Shaped that way because:
// - No word is hidden: a child who cannot read a tile's word yet hears it when it is picked up (`onSayWord`), and the whole
//   sentence again from the replay button (`onSay`). Both are the app's speech.
// - The judge is the app's: `orderOf(placement, count)` gives the keys in slot order (null for an empty slot), and the
//   app compares them with the sentence, accepting another order if it is another good sentence. Nothing here knows the
//   answer, so it cannot say "right" by itself; `slotState` marks each slot after the app has checked.
// - A tile's key is the app's (two "the" tiles are two keys), except the two reserved ones, `capital` and `stop`.

/** The key of the capital letter tile in a `SentenceBuilder` and in the order it gives. */
export const CAPITAL_KEY = "capital";
/** The key of the full stop tile. */
export const STOP_KEY = "stop";

/** One word tile: its key, what is drawn and what is said when it is picked up (default the text). */
export type SentenceTile = { key: string; text: string; say?: string };

/** The keys in slot order, `null` for an empty slot: the learner's sentence, for the app to judge. */
export function orderOf(placement: Readonly<Record<string, string | undefined>>, count: number): (string | null)[] {
  const slots: (string | null)[] = Array.from({ length: count }, () => null);
  for (const [piece, at] of Object.entries(placement)) {
    const i = at?.startsWith("slot-") ? Number(at.slice(5)) : NaN;
    if (Number.isInteger(i) && i >= 0 && i < count) slots[i] = piece;
  }
  return slots;
}

/** Props of `SentenceBuilder`. */
export type SentenceBuilderProps = {
  /** Names the board: the question ("Build the sentence you heard"). */
  label: string;
  /** The word tiles, in the order they sit in the pile (the app shuffles them). */
  tiles: readonly SentenceTile[];
  /** Also give a capital letter tile (`CAPITAL_KEY`), drawn "Aa". */
  capital?: boolean;
  /** Also give a full stop tile (`STOP_KEY`), drawn ".". */
  stop?: boolean;
  /** Where each tile is: tile key to slot key (`slot-0`, `slot-1`, …); a tile with no entry is in the pile. */
  placement: Readonly<Record<string, string | undefined>>;
  /** The learner asked to move a tile to a slot, or back to the pile (`null`). The app applies it. */
  onMove: (tileKey: string, slotKey: string | null) => void;
  /** Say a tile's word, called when it is picked up. */
  onSayWord?: (tile: SentenceTile) => void;
  /** Hear the whole sentence again: a button over the board. Not drawn without it. */
  onSay?: () => void;
  /** The app's check, as `PlaceBoard`'s: drawn big under the slots, greyed until every tile is placed. */
  check?: { label: string; onCheck: () => void; disabled?: boolean };
  /** Each slot's state after the check, by its index; default `open`. */
  slotState?: (index: number) => PlaceState;
  /** Words for the states: `{ held: "Picked up", right: "Right", wrong: "Not yet" }`. */
  marks: { held: string; right: string; wrong: string };
  /** The round is over. */
  locked?: boolean;
  /** The key of the tile being said now (`useReadAloud`): drawn lit. */
  reading?: string | null;
  className?: string;
};

/** Word tiles to put in order, side by side in numbered slots, with a capital letter and a full stop as optional tiles of their own; the order is the result and the app judges it. */
export function SentenceBuilder({
  label,
  tiles,
  capital = false,
  stop = false,
  placement,
  onMove,
  onSayWord,
  onSay,
  check,
  slotState = () => "open",
  marks,
  locked = false,
  reading = null,
  className,
}: SentenceBuilderProps) {
  const all: SentenceTile[] = [
    ...tiles,
    ...(capital ? [{ key: CAPITAL_KEY, text: "Aa", say: "capital letter" }] : []),
    ...(stop ? [{ key: STOP_KEY, text: ".", say: "full stop" }] : []),
  ];
  const slots = all.map((_, i) => i);
  const names = new Map(all.map((t) => [t.key, t.say ?? t.text]));
  return (
    <div className={cn("grid min-w-0 gap-3", className)}>
      {onSay && (
        <div className="flex justify-center">
          <IconButton icon={Volume2} label="Hear the sentence" onPress={onSay} />
        </div>
      )}
      <PlaceBoard
        tile="word"
        label={label}
        pieces={all}
        pieceKey={(t) => t.key}
        pieceLabel={(t) => names.get(t.key) ?? t.text}
        renderPiece={(t) => t.text}
        places={slots}
        placeKey={(i) => `slot-${i}`}
        placeLabel={(i) => `word ${i + 1}`}
        renderPlace={(i) => i + 1}
        limit={() => 1}
        placement={placement}
        onMove={onMove}
        onPick={onSayWord && ((t) => onSayWord(t))}
        pileLabel="Words"
        placeState={(i) => slotState(i)}
        marks={marks}
        locked={locked}
        reading={reading}
        check={check && { ...check, untilPlaced: true }}
      />
    </div>
  );
}
