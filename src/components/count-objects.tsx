import * as React from "react";
import { Undo2 } from "lucide-react";
import { Button as AriaButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { numberWord } from "../lib/number-words";
import { Button } from "./button";
import { groupBox, groupCells, type GroupCell } from "./picture-group";

// A set of pictures counted by tapping each one, then the total chosen (issue #541, Flashtap's story rounds: count what the
// story had, more or fewer). Checked first: `PictureGroup` draws a group to be counted and does not take a tap, so this
// reuses its cells (`groupCells`, `groupBox`: the same positions, so a round repeats exactly and groups compared share a
// scale); `Pictogram` and `TallyMarks` draw a count already made, here the child makes it; `ChoiceGrid` is the answer's shape,
// but a plain numeral row is lighter than a grid of pictures for a number. Shaped that way because:
// - Counting is a skill with parts, so each part is a prop of layout and not a mode: `line` (the easiest: left to right),
//   `group` (a tight block), `scatter` (the same things with room between, the hardest to keep track of), and `ten-frame`
//   (two rows of five, for seeing a number by its shape).
// - A tap rings a thing, puts its number on it and says the number (`onSay`, "three"), and the order of the taps is the
//   answer to "how did they count" (`onCount(order)`, the indexes in the order tapped), so an app sees a child who counts
//   a thing twice or skips one. A thing is counted once: tapping it again is ignored, and Undo takes back the last count, the
//   way to fix a double tap. The app sees every change, so the `order` is the app's to keep or not.
// - The total is chosen from `answers` (numerals, named by their number words), and the app judges; the board never knows
//   the target. `chosen` is drawn as the picked answer.
// - `hideAfterMs` hides the things after a look (a dotted place each) for counting from memory; `hidden` is the same, set by
//   the app. A hidden thing cannot be tapped, so the child counts in the head and chooses.
// - Compare mode, `sets`: two or more groups drawn at one scale (`groupBox`), each a button the child taps to choose it ("which
//   has more?"); the app judges. Add and take-away with things that move is `ChangeSet`, which shares the answer row.
// - Keyboard: Tab walks the things in the layout's order, Space counts one.

/** How the things are laid out. */
export type CountLayout = "line" | "group" | "scatter" | "ten-frame";

function cellsFor(layout: CountLayout, count: number): { cells: GroupCell[]; cols: number; rows: number } {
  if (layout === "line")
    return { cells: Array.from({ length: count }, (_, x) => ({ x, y: 0 })), cols: Math.max(1, count), rows: 1 };
  if (layout === "ten-frame") {
    if (count > 10) throw new RangeError(`a ten-frame holds up to 10 things, not ${count}`);
    return { cells: Array.from({ length: count }, (_, i) => ({ x: i % 5, y: Math.floor(i / 5) })), cols: 5, rows: 2 };
  }
  const spread = layout === "scatter" ? "spread" : "bunched";
  const box = groupBox([count], spread);
  return { cells: groupCells(count, spread, box), cols: box, rows: box };
}

/** Props of `CountObjects`. */
export type CountObjectsProps = {
  /** Names the round: "Count the ducks". */
  label: string;
  /** How many things (0 to 30). */
  count: number;
  /** The picture of the `i`th thing. */
  renderThing: (index: number) => React.ReactNode;
  layout?: CountLayout;
  /** The things, in the order tapped: called after every tap and every undo, and with `[]` when a new `count` starts a round. */
  onCount?: (order: readonly number[]) => void;
  /** A number should be said as a thing is counted: "three". */
  onSay?: (word: string) => void;
  /** The totals to choose from. Leave out to count with no total. */
  answers?: readonly number[];
  chosen?: number | null;
  onAnswer?: (n: number) => void;
  /** The things are shown for this long, then hidden: counting from memory. */
  hideAfterMs?: number;
  /** The things are hidden now (the app's own). */
  hidden?: boolean;
  /** Words for Undo. */
  undoLabel: string;
  /** Nothing can be tapped. */
  locked?: boolean;
  className?: string;
};

/** A set of pictures counted by tapping each (a ring and its number, said), then the total chosen; the order of the taps is reported. */
export function CountObjects({
  label,
  count,
  renderThing,
  layout = "group",
  onCount,
  onSay,
  answers,
  chosen = null,
  onAnswer,
  hideAfterMs,
  hidden = false,
  undoLabel,
  locked = false,
  className,
}: CountObjectsProps) {
  const [order, setOrder] = React.useState<number[]>([]);
  const [gone, setGone] = React.useState(false);
  // A new set is a new round: nothing counted yet.
  const counted = React.useRef(order);
  counted.current = order;
  React.useEffect(() => {
    if (counted.current.length === 0) return;
    setOrder([]);
    onCount?.([]);
  }, [count]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => {
    setGone(false);
    if (hideAfterMs === undefined) return;
    const t = setTimeout(() => setGone(true), hideAfterMs);
    return () => clearTimeout(t);
  }, [hideAfterMs, count]);
  const { cells, cols, rows } = cellsFor(layout, count);
  const away = hidden || gone;
  const update = (next: number[]) => {
    setOrder(next);
    onCount?.(next);
  };

  return (
    <section aria-label={label} className={cn("grid min-w-0 justify-items-center gap-4", className)}>
      <div className="@container relative w-full max-w-md" style={{ aspectRatio: `${cols} / ${rows}` }}>
        {cells.map((c, i) => {
          const n = order.indexOf(i) + 1;
          const style: React.CSSProperties = {
            left: `${(c.x / cols) * 100}%`,
            top: `${(c.y / rows) * 100}%`,
            width: `${100 / cols}%`,
            height: `${100 / rows}%`,
            fontSize: `${(100 / Math.max(cols, rows)) * 0.8}cqmin`,
          };
          if (away)
            return (
              <span key={i} aria-hidden style={style} className="absolute grid place-items-center p-1">
                <span className="size-full rounded-overlay border-2 border-dashed border-muted-foreground" />
              </span>
            );
          return (
            <AriaButton
              key={i}
              aria-label={n > 0 ? `Thing ${i + 1}, counted ${numberWord(n) ?? n}` : `Thing ${i + 1}`}
              isDisabled={locked}
              data-counted={n > 0 || undefined}
              onPress={() => {
                if (n > 0) return;
                onSay?.(numberWord(order.length + 1) ?? String(order.length + 1));
                update([...order, i]);
              }}
              style={style}
              className="absolute grid cursor-pointer place-items-center rounded-overlay p-1 leading-none outline-offset-2 transition-state press focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-default data-[counted]:ring-4 data-[counted]:ring-primary"
            >
              <span
                aria-hidden
                className="grid size-full place-items-center [&>img]:size-full [&>img]:object-contain [&>svg]:size-full"
              >
                {renderThing(i)}
              </span>
              {n > 0 && (
                <span
                  data-number
                  aria-hidden
                  className="type-label absolute -top-1 -right-1 grid size-6 place-items-center rounded-pill bg-primary text-primary-foreground tabular-nums"
                >
                  {n}
                </span>
              )}
            </AriaButton>
          );
        })}
      </div>
      <Button variant="outline" onClick={() => update(order.slice(0, -1))} disabled={order.length === 0 || locked}>
        <Undo2 aria-hidden />
        {undoLabel}
      </Button>
      {answers && <NumberAnswers label={label} answers={answers} chosen={chosen} onAnswer={onAnswer} locked={locked} />}
    </section>
  );
}

/** The totals to choose from, each named by its number word; the app judges. Shared by the rounds that end in a count. */
export function NumberAnswers({
  label,
  answers,
  chosen,
  onAnswer,
  locked = false,
}: {
  label: string;
  answers: readonly number[];
  chosen: number | null;
  onAnswer?: (n: number) => void;
  locked?: boolean;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap justify-center gap-3">
      {answers.map((a) => (
        <AriaButton
          key={a}
          aria-label={numberWord(a) ?? String(a)}
          aria-pressed={chosen === a}
          isDisabled={locked}
          onPress={() => onAnswer?.(a)}
          className={cn(
            "type-figure grid size-16 cursor-pointer place-items-center rounded-overlay border-2 bg-card tabular-nums outline-offset-2 transition-state press focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-default",
            chosen === a ? "border-4 border-primary bg-surface-sunken" : "border-border hover:border-primary",
          )}
        >
          {a}
        </AriaButton>
      ))}
    </div>
  );
}

/** One group in a comparison. */
export type CompareSet = { id: string; count: number; label: string; renderThing: (index: number) => React.ReactNode };

/** Props of `CompareSets`. */
export type CompareSetsProps = {
  /** Names the round: "Which has more?". */
  label: string;
  /** Two or three groups, drawn at one scale. */
  sets: readonly CompareSet[];
  /** `bunched` (default) or `spread`. */
  spread?: "bunched" | "spread";
  /** The child chose a group. */
  onPick: (id: string) => void;
  /** The group chosen, drawn picked. */
  picked?: string | null;
  locked?: boolean;
  className?: string;
};

/** Groups drawn at one scale, each a button to choose ("which has more, which has fewer"); the app judges. */
export function CompareSets({
  label,
  sets,
  spread = "bunched",
  onPick,
  picked = null,
  locked = false,
  className,
}: CompareSetsProps) {
  if (sets.length < 2 || sets.length > 3) throw new RangeError(`a comparison has 2 or 3 groups, not ${sets.length}`);
  const box = groupBox(
    sets.map((s) => s.count),
    spread,
  );
  return (
    <div
      role="group"
      aria-label={label}
      className={cn("grid min-w-0 gap-4", className)}
      style={{ gridTemplateColumns: `repeat(${sets.length}, minmax(0, 1fr))` }}
    >
      {sets.map((s) => {
        const cells = groupCells(s.count, spread, box);
        const size = 100 / box;
        return (
          <AriaButton
            key={s.id}
            aria-label={s.label}
            aria-pressed={picked === s.id}
            isDisabled={locked}
            onPress={() => onPick(s.id)}
            className={cn(
              "@container relative aspect-square w-full cursor-pointer rounded-overlay border-2 bg-card outline-offset-2 transition-state press focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-default",
              picked === s.id ? "border-4 border-primary bg-surface-sunken" : "border-border hover:border-primary",
            )}
          >
            {cells.map((c, i) => (
              <span
                key={i}
                aria-hidden
                className="absolute flex items-center justify-center leading-none [&>img]:size-full [&>img]:object-contain [&>svg]:size-full"
                style={{
                  left: `${c.x * size}%`,
                  top: `${c.y * size}%`,
                  width: `${size}%`,
                  height: `${size}%`,
                  fontSize: `${size * 0.8}cqmin`,
                }}
              >
                {s.renderThing(i)}
              </span>
            ))}
          </AriaButton>
        );
      })}
    </div>
  );
}
