import { cn } from "../lib/utils";
import { format } from "../lib/format";

// Measured values compared as horizontal bars (issue #469, from agent-design's Formats page, where the same list
// was drawn by hand three times). Shaped that way because a bar chart is only honest if the drawing keeps three
// promises, and each is a default here rather than something a screen remembers:
// - Bars start at zero. The length is the value over `max` (the largest value unless given), so a bar twice as
//   long is a value twice as large; there is no axis to crop. Negative values throw: use `ForestPlot` or
//   `ScatterFrontier` for readings that cross zero.
// - The number is in text on every row, never only in the length (`formatValue`, `format.significant` by default),
//   and a value that is not known (`null`) prints `format.missing` with no bar rather than a bar of zero.
// - Sorted by value, largest first (`sort`), because a list people compare is read for its order; `"none"` keeps the
//   given order for a fixed one (weekdays, steps). One row can be highlighted (`highlight`: the row the sentence
//   above is about) with weight and a ring, not only a colour, and `aria-current` says so.
// A list (`ul`) of rows, so a screen reader hears "list, 5 items" and each row as its label then its value; the
// bar itself is decoration. Not a React Aria part: nothing there draws a bar.

/** One row of a `BarList`. */
export type BarItem = {
  id: string;
  label: string;
  /** The measured value, 0 or more; `null` when not known. */
  value: number | null;
  /** A short qualifier printed after the label ("n = 12", "preview"). */
  note?: string;
};

/** Props of `BarList`. */
export type BarListProps = {
  /** Names the list for screen readers (what is measured). */
  label: string;
  items: readonly BarItem[];
  /** The row to point at, by id. */
  highlight?: string;
  /** Largest value first (default), smallest first, or the given order. Rows with no value always go last. */
  sort?: "descending" | "ascending" | "none";
  /** What a full-length bar is; the largest value by default. Give the same `max` to lists that are compared. */
  max?: number;
  /** How a value is written; three significant figures by default. */
  formatValue?: (value: number) => string;
  className?: string;
};

/** Horizontal bars from zero with the value in text on every row, sorted, with one row optionally highlighted. */
export function BarList({
  label,
  items,
  highlight,
  sort = "descending",
  max,
  formatValue = (v) => format.significant(v),
  className,
}: BarListProps) {
  for (const i of items)
    if (i.value !== null && (!Number.isFinite(i.value) || i.value < 0))
      throw new RangeError(`${i.label} has ${i.value}: bars start at zero, so a value must be 0 or more`);
  const top = max ?? Math.max(0, ...items.map((i) => i.value ?? 0));
  const known = items.filter((i) => i.value !== null);
  const unknown = items.filter((i) => i.value === null);
  const ordered =
    sort === "none"
      ? [...items]
      : [...known].sort((a, b) => (sort === "descending" ? b.value! - a.value! : a.value! - b.value!)).concat(unknown);
  return (
    <ul aria-label={label} className={cn("grid gap-x-3 gap-y-1.5", className)}>
      {ordered.map((item) => {
        const on = item.id === highlight;
        const share = item.value === null || top <= 0 ? 0 : Math.min(1, item.value / top);
        return (
          <li
            key={item.id}
            aria-current={on || undefined}
            data-highlight={on || undefined}
            className={cn(
              "grid grid-cols-[minmax(6rem,12rem)_minmax(0,1fr)_auto] items-center gap-3 rounded-control px-2 py-1",
              on && "bg-muted ring-1 ring-ring",
            )}
          >
            <span
              className={cn("type-body-sm min-w-0 truncate", on ? "font-semibold text-foreground" : "text-foreground")}
            >
              {item.label}
              {item.note && <span className="type-caption ml-2 text-muted-foreground">{item.note}</span>}
            </span>
            <span aria-hidden className="h-3 rounded-pill bg-muted">
              {share > 0 && (
                <span
                  className={cn("block h-full rounded-pill", on ? "bg-primary" : "bg-chart-1")}
                  style={{ width: `${(share * 100).toFixed(2)}%` }}
                />
              )}
            </span>
            <span
              className={cn(
                "type-body-sm min-w-12 text-right tabular-nums",
                item.value === null
                  ? "text-muted-foreground"
                  : on
                    ? "font-semibold text-foreground"
                    : "text-foreground",
              )}
            >
              {item.value === null ? format.missing : formatValue(item.value)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
