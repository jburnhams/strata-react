import * as React from "react";
import { ListBox, ListBoxItem } from "react-aria-components";
import { cn } from "../lib/utils";
import { format } from "../lib/format";

// A year of days as a grid of weeks, each day filled by how much happened on it, and chosen to open it (asked for by
// strata-places: "which days did I travel?"). React Aria's ListBox gives the one tab stop, arrow keys and type-ahead;
// the fill is the primary role mixed by strength, as HeatTable's, and every day's words carry its value, so colour is
// never the only cue.

export type YearCalendarProps = {
  /** Names the grid ("Distance travelled each day of 2025"). */
  label: string;
  year: number;
  /** Each day with something, keyed `YYYY-MM-DD`. A day without a key is empty. */
  values: ReadonlyMap<string, number>;
  /** Writes a day's value ("12 km"). Default the plain number. */
  formatValue?: (value: number) => string;
  /** The value drawn at full strength. Default the 95th percentile, so one long flight does not flatten the rest. */
  max?: number;
  selected?: string | null;
  onSelect?: (date: string) => void;
  className?: string;
};

const DAY = 86_400_000;

/** Every day of the year as `YYYY-MM-DD`, with the row (Monday first) the first one sits in. */
export function yearDays(year: number): { first: number; days: string[] } {
  const start = Date.UTC(year, 0, 1);
  const count = (Date.UTC(year + 1, 0, 1) - start) / DAY;
  return {
    first: (new Date(start).getUTCDay() + 6) % 7,
    days: Array.from({ length: count }, (_, i) => new Date(start + i * DAY).toISOString().slice(0, 10)),
  };
}

export function YearCalendar({
  label,
  year,
  values,
  formatValue = String,
  max,
  selected,
  onSelect,
  className,
}: YearCalendarProps) {
  const { first, days } = React.useMemo(() => yearDays(year), [year]);
  const top = React.useMemo(() => {
    if (max !== undefined) return max;
    const sorted = [...values.values()].sort((a, b) => a - b);
    return sorted[Math.floor((sorted.length - 1) * 0.95)] ?? 0;
  }, [values, max]);
  return (
    <div className={cn("overflow-x-auto", className)}>
      <ListBox
        aria-label={label}
        layout="grid"
        orientation="horizontal"
        selectionMode="single"
        selectedKeys={selected ? [selected] : []}
        onAction={onSelect && ((key) => onSelect(String(key)))}
        className="grid w-max grid-flow-col grid-rows-7 gap-0.5 p-1"
      >
        {days.map((day, i) => {
          const value = values.get(day);
          const strength = value === undefined || top <= 0 ? 0 : Math.min(1, value / top);
          const words = `${format.date(`${day}T12:00:00Z`)}${value === undefined ? ", nothing" : `, ${formatValue(value)}`}`;
          return (
            <ListBoxItem
              key={day}
              id={day}
              textValue={words}
              aria-label={words}
              style={{
                // every day is placed: locking only the first would let the rest fill the cells above it
                gridRowStart: ((first + i) % 7) + 1,
                gridColumnStart: Math.floor((first + i) / 7) + 1,
                backgroundColor:
                  value === undefined
                    ? undefined
                    : `color-mix(in oklch, var(--primary) ${Math.round(20 + strength * 80)}%, transparent)`,
              }}
              className={cn(
                "size-3 cursor-pointer rounded-control bg-muted outline-none",
                "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
                "selected:outline-2 selected:outline-offset-1 selected:outline-foreground",
              )}
            >
              <span title={words} className="block size-full" />
            </ListBoxItem>
          );
        })}
      </ListBox>
    </div>
  );
}
