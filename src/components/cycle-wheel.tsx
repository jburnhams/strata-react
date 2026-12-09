import * as React from "react";
import { RotateCw } from "lucide-react";
import { Button as AriaButton, ToggleButton } from "react-aria-components";
import { cn } from "../lib/utils";

// Cards placed round a circle (issue #497): the seasons, a day and its night, a life cycle, the water cycle, the months,
// the church's year, the festivals of a year. The order is cyclic, so "what comes after winter" and "what comes before
// spring" both have answers and the ring has no first card; a straight `PlaceBoard` sequence has a first and a last and
// teaches the wrong thing here. Shaped that way because:
// - The slots are drawn on a circle with an arrow going the way round (clockwise, as a clock), so the direction is on
//   the picture and a learner is not asked to guess it. A slot holds one card; putting a card on a full slot sends the
//   one there back to the pile (as `PlaceBoard` does with `limit`).
// - Two taps, as `PlaceBoard`: a card in the pile is picked up (a ring and a word say so), then a slot is pressed; a
//   placed card is pressed to take it back; the app owns where each card is (`placement`) and checks it (strata-python
//   `exercises.check_cycle`, which accepts any rotation unless the ring is anchored). Drag is left to PlaceBoard; a ring
//   of eight slots is a small target for a drag and two taps work by touch, keyboard and screen reader alike.
// - `anchor` fixes one card in the first slot (the wheel starts at "winter"), which is how a ring is set when its start
//   matters (a day starts at morning) and the check is anchored too.
// - Cards and slots have names ("Put summer in the slot after spring"): a slot is named by the card before it, so a
//   screen reader hears the ring in order, and an empty slot never says what belongs there.
// - Theme roles only; the held card is `info`, as in `PlaceBoard`; right and wrong are the app's `placeState`, drawn with
//   a word as well as a tint.

/** Props of `CycleWheel`. */
export type CycleWheelProps<P> = {
  /** Names the wheel: "Put the seasons in order". Required. */
  label: string;
  /** The cards to place, in any order. */
  pieces: readonly P[];
  pieceKey: (piece: P) => string;
  /** What a card is, for its name ("summer"). Never drawn: `renderPiece` is the picture. */
  pieceLabel: (piece: P) => string;
  /** The card's face: an emoji, a word, an icon. */
  renderPiece: (piece: P) => React.ReactNode;
  /** How many slots round the ring, 3 to 12. */
  slots: number;
  /** A card fixed in the first slot, so the ring has a start; it is not in `pieces` and cannot be moved. */
  anchor?: { label: string; render: React.ReactNode };
  /** Where each card is: card key to slot index (0 is the top; with an `anchor`, the first free slot is 1). A card with no entry is in the pile. */
  placement: Readonly<Record<string, number | undefined>>;
  /** The learner moved a card to a slot, or back to the pile (`null`). The app applies it. */
  onMove: (pieceKey: string, slot: number | null) => void;
  /** Each slot's state after the app checked the ring; default every slot open. */
  slotState?: (slot: number) => "open" | "right" | "wrong";
  /** Words for the states: `{ held: "Picked up", right: "Right", wrong: "Not yet" }`. */
  marks: { held: string; right: string; wrong: string };
  /** Names the pile ("Seasons"). */
  pileLabel: string;
  /** The round is over. */
  locked?: boolean;
  className?: string;
};

/** The state in a word under a card (pile rows are spaced to clear it; on a ring of more than about eight slots a long word can reach a neighbour, so keep `marks` short there), so a ring or a tint is never the only sign (the name carries it for a screen reader). */
function StateWord({ children }: { children: React.ReactNode }) {
  return (
    <span
      aria-hidden
      data-state-word
      className="absolute left-1/2 top-full z-10 mt-0.5 -translate-x-1/2 rounded-control bg-background/90 px-1 type-caption whitespace-nowrap"
    >
      {children}
    </span>
  );
}

const SIZE = 100;
const R = 36;

/** The centre of slot `i` of `n` on the ring, in percent of the wheel, starting at the top and going clockwise. */
export function slotCentre(i: number, n: number): { x: number; y: number } {
  const a = (2 * Math.PI * i) / n;
  return { x: SIZE / 2 + R * Math.sin(a), y: SIZE / 2 - R * Math.cos(a) };
}

/** Cards placed round a ring in a cyclic order, with an arrow showing the way round: two taps put a card in a slot. */
export function CycleWheel<P>({
  label,
  pieces,
  pieceKey,
  pieceLabel,
  renderPiece,
  slots,
  anchor,
  placement,
  onMove,
  slotState = () => "open",
  marks,
  pileLabel,
  locked = false,
  className,
}: CycleWheelProps<P>) {
  if (!Number.isInteger(slots) || slots < 3 || slots > 12)
    throw new RangeError(`a wheel has 3 to 12 slots, not ${slots}`);
  const free = slots - (anchor ? 1 : 0);
  if (pieces.length > free) throw new RangeError(`${pieces.length} cards do not fit in ${free} free slots`);
  const [heldKey, setHeld] = React.useState<string | null>(null);
  // A held card the app has since removed from `pieces` is let go, so a label is never looked up for nothing.
  const heldPiece = heldKey === null ? undefined : pieces.find((x) => pieceKey(x) === heldKey);
  const held = heldPiece === undefined ? null : heldKey;
  const first = anchor ? 1 : 0;
  const who = new Map<number, P>();
  for (const p of pieces) {
    const s = placement[pieceKey(p)];
    if (s === undefined) continue;
    if (!Number.isInteger(s) || s < first || s >= slots)
      throw new RangeError(`${pieceKey(p)} is in slot ${s}, outside the ring`);
    if (who.has(s)) throw new RangeError(`two cards are in slot ${s}`);
    who.set(s, p);
  }
  const slotName = (i: number) => {
    const before = i === 0 ? slots - 1 : i - 1;
    const prev = before === 0 && anchor ? anchor.label : who.has(before) ? pieceLabel(who.get(before)!) : null;
    return prev ? `the slot after ${prev}` : `slot ${i + 1} of ${slots}`;
  };
  const card =
    "relative flex size-14 items-center justify-center rounded-overlay border-2 type-title leading-none select-none";
  const pile = pieces.filter((p) => placement[pieceKey(p)] === undefined);
  return (
    <section aria-label={label} className={cn("grid justify-items-center gap-6", className)}>
      <div className="relative aspect-square w-80 max-w-full">
        <RotateCw
          aria-hidden
          className="absolute left-1/2 top-1/2 size-16 -translate-x-1/2 -translate-y-1/2 text-muted-foreground"
          strokeWidth={1}
        />
        {Array.from({ length: slots }, (_, i) => {
          const c = slotCentre(i, slots);
          const pos = { left: `${c.x}%`, top: `${c.y}%` };
          if (i === 0 && anchor)
            return (
              <span
                key={i}
                aria-label={anchor.label}
                role="img"
                data-anchor
                style={pos}
                className={cn(card, "absolute -translate-x-1/2 -translate-y-1/2 border-foreground bg-muted")}
              >
                <span aria-hidden>{anchor.render}</span>
              </span>
            );
          const p = who.get(i);
          const st = slotState(i);
          return (
            <AriaButton
              key={i}
              isDisabled={locked || (p === undefined && held === null)}
              onPress={() => {
                if (p !== undefined && held === null) onMove(pieceKey(p), null);
                else if (held !== null) {
                  // A full slot sends its card back first, so the app never holds two cards in one slot.
                  if (p !== undefined) onMove(pieceKey(p), null);
                  onMove(held, i);
                  setHeld(null);
                }
              }}
              aria-label={
                p !== undefined
                  ? `${pieceLabel(p)}, ${st === "open" ? slotName(i) : marks[st].toLowerCase()}. Take it back`
                  : heldPiece
                    ? `Put ${pieceLabel(heldPiece)} in ${slotName(i)}`
                    : `Empty, ${slotName(i)}`
              }
              data-slot={i}
              data-state={st}
              style={pos}
              className={cn(
                card,
                "absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer outline-offset-2 press",
                p !== undefined ? "border-primary bg-card" : "border-dashed border-border bg-surface-sunken",
                st === "right" && "border-success bg-success-subtle",
                st === "wrong" && "border-border bg-muted",
                held !== null && p === undefined && "border-info",
              )}
            >
              <span aria-hidden>{p !== undefined ? renderPiece(p) : null}</span>
              {p !== undefined && st !== "open" && <StateWord>{marks[st]}</StateWord>}
            </AriaButton>
          );
        })}
      </div>
      <div role="group" aria-label={pileLabel} className="flex min-h-14 flex-wrap justify-center gap-x-2 gap-y-6">
        {pile.map((p) => {
          const k = pieceKey(p);
          return (
            <ToggleButton
              key={k}
              isSelected={held === k}
              isDisabled={locked}
              onChange={(on) => setHeld(on ? k : null)}
              aria-label={held === k ? `${pieceLabel(p)}, ${marks.held.toLowerCase()}` : pieceLabel(p)}
              className={cn(
                card,
                "cursor-pointer border-border bg-card outline-offset-2 press selected:border-info selected:bg-info-subtle selected:ring-4 selected:ring-info",
              )}
            >
              <span aria-hidden>{renderPiece(p)}</span>
              {held === k && <StateWord>{marks.held}</StateWord>}
            </ToggleButton>
          );
        })}
      </div>
    </section>
  );
}
