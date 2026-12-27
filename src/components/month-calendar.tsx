import * as React from "react";
import { ListBox, ListBoxItem } from "react-aria-components";
import { cn } from "../lib/utils";
import { format } from "../lib/format";

// A month of days with what happened on each, chosen to open it (asked for by strata-diem, a calendar of what actually
// happened). React Aria's `Calendar` was considered: it picks dates, but its values are `@internationalized/date`
// objects, which is not a dependency of this package. So this is a ListBox in a grid, as YearCalendar: one tab stop,
// arrow keys by row and column, and every day's words carry its entries and their state, so colour and border are
// never the only cue. Days are `YYYY-MM-DD` strings worked in UTC, so no time zone moves one; which day an instant
// falls on is the caller's decision.

/** One thing on a day. `tone` draws how sure it is: `solid` (it happened), `dashed` (perhaps), `quiet` (not yet). */
export type MonthCalendarItem = {
  id: string;
  text: string;
  tone?: "solid" | "dashed" | "quiet";
  /** The state in words ("possible"), read with the text. */
  state?: string;
};

export type MonthCalendarProps = {
  /** Names the grid ("What happened in March 2025"). */
  label: string;
  /** `YYYY-MM`. */
  month: string;
  /** Each day's entries in the order to show them, keyed `YYYY-MM-DD`. */
  items: ReadonlyMap<string, readonly MonthCalendarItem[]>;
  /** How many entries a day shows before "+2 more". */
  limit?: number;
  selected?: string | null;
  /** The day marked as today. */
  today?: string;
  onSelect?: (date: string) => void;
  className?: string;
};

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const TONES = {
  solid: "border-primary bg-primary text-primary-foreground",
  dashed: "border-dashed border-primary",
  quiet: "border-muted-foreground bg-muted text-muted-foreground",
};

/** Every day of a `YYYY-MM` month as `YYYY-MM-DD`, with the column (Monday is 0) of the first. */
export function monthDays(month: string): { first: number; days: string[] } {
  const [year, m] = month.split("-").map(Number);
  const count = new Date(Date.UTC(year, m, 0)).getUTCDate();
  return {
    first: (new Date(Date.UTC(year, m - 1, 1)).getUTCDay() + 6) % 7,
    days: Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`),
  };
}

export function MonthCalendar({
  label,
  month,
  items,
  limit = 3,
  selected,
  today,
  onSelect,
  className,
}: MonthCalendarProps) {
  const { first, days } = React.useMemo(() => monthDays(month), [month]);
  return (
    <div className={cn("grid gap-1", className)}>
      <div aria-hidden className="grid grid-cols-7 gap-1 type-caption text-muted-foreground">
        {WEEKDAYS.map((d) => (
          <span key={d} className="px-1">
            {d}
          </span>
        ))}
      </div>
      <ListBox
        aria-label={label}
        layout="grid"
        orientation="horizontal"
        selectionMode="single"
        selectedKeys={selected ? [selected] : []}
        disallowEmptySelection
        className="grid grid-cols-7 gap-1"
      >
        {days.map((day, i) => {
          const list = items.get(day) ?? [];
          const spoken = list.map((it) => (it.state ? `${it.text} (${it.state})` : it.text));
          const words = `${format.date(`${day}T12:00:00Z`)}${day === today ? ", today" : ""}, ${spoken.join(", ") || "nothing"}`;
          return (
            <ListBoxItem
              key={day}
              id={day}
              textValue={words}
              // Not `onAction` (silent while anything is selected) or `onSelectionChange` (silent on the chosen day).
              onPress={() => onSelect?.(day)}
              aria-label={words}
              style={i === 0 ? { gridColumnStart: first + 1 } : undefined}
              className={cn(
                "flex min-h-14 min-w-0 cursor-pointer flex-col gap-1 rounded-control border border-border p-1 outline-none sm:min-h-24",
                "hover:bg-accent selected:border-primary selected:outline-2 selected:outline-primary",
                "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
              )}
            >
              <span
                className={cn(
                  "w-fit rounded-pill px-1.5 type-caption tabular-nums",
                  day === today && "bg-primary text-primary-foreground",
                )}
              >
                {i + 1}
              </span>
              {/* A phone's cell has no room for words: a mark per entry, and the chosen day is read below. */}
              <span className="flex flex-wrap gap-1 sm:hidden">
                {list.slice(0, limit).map((it) => (
                  <span key={it.id} className={cn("size-2 rounded-pill border", TONES[it.tone ?? "solid"])} />
                ))}
                {list.length > limit ? (
                  <span className="type-caption leading-none text-muted-foreground">+{list.length - limit}</span>
                ) : null}
              </span>
              <span className="hidden min-w-0 flex-col gap-0.5 sm:flex">
                {list.slice(0, limit).map((it) => (
                  <span
                    key={it.id}
                    title={it.text}
                    className={cn("truncate rounded-control border px-1 type-caption", TONES[it.tone ?? "solid"])}
                  >
                    {it.text}
                  </span>
                ))}
                {list.length > limit ? (
                  <span className="px-1 type-caption text-muted-foreground">+{list.length - limit} more</span>
                ) : null}
              </span>
            </ListBoxItem>
          );
        })}
      </ListBox>
    </div>
  );
}
