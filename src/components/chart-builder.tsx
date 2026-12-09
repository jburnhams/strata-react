import * as React from "react";
import { Minus, Plus } from "lucide-react";
import { cn } from "../lib/utils";
import { IconButton } from "./button";
import { TallyMarks } from "./tally-marks";

// Make a chart instead of reading one (issue #498): the learner adds to a tally, a pictogram, a block diagram or a table
// one at a time, as a survey comes in. `Pictogram` and `TallyMarks` only draw a finished count; the skills ("make and
// read tally charts, block diagrams and simple tables", and science's "record data", a weather log, a class vote) are
// the making. Shaped that way because:
// - The counts are the app's (`counts`, controlled, `onChange`), since the answer is checked by the server (strata-python
//   `exercises.check_counts`) and the app keeps the survey; the builder reports the next counts and never decides.
// - Each category is a row with its own add and take-away buttons, named for the category ("Add one cat", "Take one cat
//   off"): a row of identical "+" buttons is unreadable to a screen reader, and taking one off is as much a part of
//   counting accurately as adding.
// - Four looks for one count: `tally` (gates of five, the existing `TallyMarks`), `pictogram` (one picture per count,
//   the app's `renderPicture`), `blocks` (a bar of equal squares, the block diagram) and `table` (the number as a
//   numeral). The same survey can be shown as each, which is how a learner sees they are the same facts.
// - A `max` per category (default 20) stops a learner running off the picture; `locked` stops the round.
// - Named in words by its row ("Cat, 3"); the chart as a whole is a labelled group.

/** A category of the survey: an id kept in the counts, and its name. */
export type ChartCategory = { id: string; label: string };

/** How the counts are drawn. */
export type ChartKind = "tally" | "pictogram" | "blocks" | "table";

/** Props of `ChartBuilder`. */
export type ChartBuilderProps = {
  /** Names the chart: "Our favourite pets". Required. */
  label: string;
  categories: readonly ChartCategory[];
  /** The counts, by category id; a category with no entry is 0. The app owns them. */
  counts: Readonly<Record<string, number>>;
  /** The learner added or took one off: the new counts. */
  onChange: (counts: Record<string, number>) => void;
  /** How it is drawn; default `tally`. */
  kind?: ChartKind;
  /** One picture per count, for `pictogram`: an emoji or an icon. Default a filled dot. */
  renderPicture?: (category: ChartCategory) => React.ReactNode;
  /** Most per category, 1 to 50; default 20. */
  max?: number;
  /** The round is over: the buttons stop. */
  locked?: boolean;
  className?: string;
};

/** A count by own property, so an id such as `constructor` is 0, not an inherited function. */
function countOf(counts: Readonly<Record<string, number>>, id: string): number {
  return Object.hasOwn(counts, id) ? counts[id]! : 0;
}

/** The next counts after one is added to or taken off a category, kept between 0 and `max`; never changes its input. */
export function bump(
  counts: Readonly<Record<string, number>>,
  id: string,
  by: 1 | -1,
  max = 20,
): Record<string, number> {
  const next = Math.min(max, Math.max(0, countOf(counts, id) + by));
  return { ...counts, [id]: next };
}

/** A chart the learner builds a count at a time: a row per category with add and take-away buttons, drawn as tally marks, a pictogram, a block diagram or a table. */
export function ChartBuilder({
  label,
  categories,
  counts,
  onChange,
  kind = "tally",
  renderPicture,
  max = 20,
  locked = false,
  className,
}: ChartBuilderProps) {
  if (!Number.isInteger(max) || max < 1 || max > 50)
    throw new RangeError(`max must be a whole number from 1 to 50, not ${max}`);
  if (categories.length === 0) throw new RangeError("a chart needs at least one category");
  for (const c of categories) {
    const n = countOf(counts, c.id);
    if (!Number.isInteger(n) || n < 0 || n > max)
      throw new RangeError(`the count for ${c.label} must be a whole number from 0 to ${max}, not ${n}`);
  }
  const draw = (c: ChartCategory, n: number) => {
    if (kind === "tally")
      return <TallyMarks count={n} label={`${c.label}, ${n} in tally marks`} className="h-12 w-44" />;
    if (kind === "table")
      return (
        <span aria-hidden className="type-title w-12 text-center tabular-nums">
          {n}
        </span>
      );
    const cells = Array.from({ length: n }, (_, i) =>
      kind === "pictogram" ? (
        <span
          key={i}
          aria-hidden
          className="flex size-8 items-center justify-center type-title leading-none [&>svg]:size-7"
        >
          {renderPicture ? renderPicture(c) : <span className="size-4 rounded-pill bg-primary" />}
        </span>
      ) : (
        <span key={i} aria-hidden className="size-8 border-2 border-background bg-primary" />
      ),
    );
    return (
      <span aria-hidden data-drawn className={cn("flex min-h-8 flex-wrap items-center", kind === "blocks" && "w-fit")}>
        {cells}
      </span>
    );
  };
  return (
    <div role="group" aria-label={label} className={cn("grid gap-2", className)}>
      {categories.map((c) => {
        const n = countOf(counts, c.id);
        return (
          <div key={c.id} data-row={c.id} className="flex items-center gap-3 border-b border-border pb-2">
            <span className="type-label w-24 shrink-0">{c.label}</span>
            <IconButton
              icon={Minus}
              label={`Take one ${c.label} off`}
              variant="outline"
              disabled={locked || n <= 0}
              onPress={() => onChange(bump(counts, c.id, -1, max))}
            />
            <IconButton
              icon={Plus}
              label={`Add one ${c.label}`}
              variant="outline"
              disabled={locked || n >= max}
              onPress={() => onChange(bump(counts, c.id, 1, max))}
            />
            <div className="min-w-0 flex-1">{draw(c, n)}</div>
            <span role="status" className="sr-only">{`${c.label}, ${n}`}</span>
          </div>
        );
      })}
    </div>
  );
}
