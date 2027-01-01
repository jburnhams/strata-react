import * as React from "react";
import { cn } from "../lib/utils";

// A row that stays on one line while it fits and otherwise splits evenly. Plain `flex-wrap` fills each line before it
// starts the next, so eleven boxes in a board one box too narrow were ten and one (Flashtap's owner, 2027-01-01: "if did need to
// overflow then should split so multiple on each line never single"). The row is halved, and each half halved again,
// as nested wrapping rows: a half goes to its own line only when the two do not fit side by side, so the browser does
// it at any width and nothing is measured. A pattern's `unit` moves the cut to the nearest repeat.
// `data-balanced` and each `data-line` (a part never split) let an app that scales its screen see whether it split.

/** A part this short is not halved: five 56px boxes still fit the narrowest phone. Five wider ones wrap plainly. */
const WHOLE = 5;

/** Where to cut `n` things in two: the middle, or the repeat of `unit` nearest it if neither part gets much longer. */
export function evenCut(n: number, unit = 1): number {
  const middle = Math.ceil(n / 2);
  const repeat = Math.round(n / 2 / unit) * unit;
  return unit > 1 && Math.min(repeat, n - repeat) >= Math.max(2, Math.floor(n / 3)) ? repeat : middle;
}

function Part({ items, unit, gap }: { items: React.ReactNode[]; unit: number; gap: string }) {
  if (items.length <= WHOLE)
    return (
      <span data-line className={cn("flex max-w-full flex-wrap justify-center", gap)}>
        {items}
      </span>
    );
  const at = evenCut(items.length, unit);
  return (
    <span className={cn("flex max-w-full flex-wrap justify-center", gap)}>
      <Part items={items.slice(0, at)} unit={unit} gap={gap} />
      <Part items={items.slice(at)} unit={unit} gap={gap} />
    </span>
  );
}

/** Things in a row that, when they do not fit on one line, split into even lines with never one left alone. */
export function BalancedRow({
  label,
  unit = 1,
  gap = "gap-2",
  children,
}: {
  label: string;
  /** How many things a pattern repeats after: a line ends at a repeat where it can. */
  unit?: number;
  gap?: string;
  children: React.ReactNode;
}) {
  return (
    <div data-balanced role="group" aria-label={label} className="flex max-w-full justify-center">
      <Part items={React.Children.toArray(children)} unit={unit} gap={gap} />
    </div>
  );
}
