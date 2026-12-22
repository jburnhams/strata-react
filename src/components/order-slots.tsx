import * as React from "react";
import { Button as AriaButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { Act } from "./answer-chips";
import { usePickPlace } from "./use-pick-place";

// Putting cards into numbered places, shared by the calendar and position order questions. Drag a card to a place, or
// tap a card then a place; a full place swaps. A stroke shorter than 3 mm (about 11 CSS px) is a tap. Undo goes back
// one change at a time until the answer is sent.

/** 3 mm at CSS's 96 px to the inch. */
export const TAP_STROKE = 11;

/** What a change to the places was. */
export type OrderChange = { type: "place" | "swap" | "deselect" | "undo"; item?: string; slot?: number };

/** Props of `OrderSlots`. */
export type OrderSlotsProps = {
  cards: readonly { id: string; name: string; art?: React.ReactNode }[];
  /** The card in each place, `null` when empty. */
  slots: readonly (string | null)[];
  onChange: (next: (string | null)[], change: OrderChange) => void;
  disabled?: boolean;
  /** Extra content on a filled place (a count mark). */
  mark?: (slot: number) => React.ReactNode;
};

/** Cards and numbered places. */
export function OrderSlots({ cards, slots, onChange, disabled = false, mark }: OrderSlotsProps) {
  const past = React.useRef<(string | null)[][]>([]);
  const byId = (id: string) => cards.find((c) => c.id === id)!;
  const change = (next: (string | null)[], c: OrderChange) => {
    past.current.push([...slots]);
    onChange(next, c);
  };

  const pp = usePickPlace({
    locked: disabled,
    start: TAP_STROKE,
    onDrop: (item, target) => {
      const slot = Number(target);
      const next = [...slots];
      const from = next.indexOf(item);
      const occupant = next[slot] ?? null;
      if (occupant === item) return;
      if (from >= 0) next[from] = occupant;
      next[slot] = item;
      change(next, { type: occupant ? "swap" : "place", item, slot });
    },
  });

  const card = (id: string) => (
    <>
      {byId(id).art}
      <span>{byId(id).name}</span>
    </>
  );
  const CARD =
    "press grid min-h-(--control-h-touch) min-w-20 cursor-pointer touch-none justify-items-center rounded-surface border border-border bg-card p-1 type-caption disabled:cursor-default data-[dragging]:opacity-60 data-[held]:border-2 data-[held]:border-primary data-[held]:bg-info-subtle";

  return (
    <div className="grid w-full justify-items-center gap-3">
      <div role="group" aria-label="Cards" className="flex min-h-(--control-h-touch) flex-wrap justify-center gap-2">
        {cards
          .filter((c) => !slots.includes(c.id))
          .map((c) => (
            <AriaButton
              key={c.id}
              {...pp.source(c.id)}
              isDisabled={disabled}
              aria-pressed={pp.held === c.id}
              aria-label={c.name}
              className={CARD}
            >
              {card(c.id)}
            </AriaButton>
          ))}
      </div>
      <ol aria-label="Your order" className="flex flex-wrap justify-center gap-2">
        {slots.map((id, i) => {
          const target = pp.target(String(i));
          const source = id ? pp.source(id) : null;
          return (
            <li key={i} className="relative">
              <AriaButton
                {...source}
                ref={target.ref}
                isDisabled={disabled}
                data-over={target["data-over"]}
                aria-label={`Place ${i + 1}: ${id ? byId(id).name : "empty"}`}
                // A held card goes here; with nothing held, a tap on a full place takes its card back.
                onClick={() => {
                  if (pp.dragged()) return;
                  if (pp.held !== null) return target.onClick();
                  if (id)
                    change(
                      slots.map((s, k) => (k === i ? null : s)),
                      { type: "deselect", item: id },
                    );
                }}
                className={cn(CARD, "border-dashed data-[over]:ring-4 data-[over]:ring-primary")}
              >
                <span aria-hidden>{i + 1}.</span>
                {id ? card(id) : <span aria-hidden>…</span>}
              </AriaButton>
              {mark?.(i)}
            </li>
          );
        })}
      </ol>
      <Act
        disabled={disabled || past.current.length === 0}
        onPress={() => onChange(past.current.pop()!, { type: "undo" })}
      >
        Undo
      </Act>
    </div>
  );
}
