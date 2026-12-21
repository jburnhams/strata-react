import { cn } from "../lib/utils";
import { numberWord } from "../lib/number-words";

// A brick number pyramid (for the `number-pyramid` MEP maths family): each brick equals the sum of the two bricks
// directly beneath it. It draws and optionally lets the learner pick a hidden brick; it never marks. The app (and
// `strata_python.maths.number_pyramid`) owns generation, unique solvability and checking. Shaped that way because:
// - Bricks sit in centered rows from apex (row 0) down to base (row height - 1), each half-brick offset from the rows
//   above and below, so the parent-to-two-children geometry is readable at a glance without arrows or lines.
// - Given bricks use `bg-muted` with `text-foreground`; hidden bricks use `bg-card` with a dashed border (`border-foreground`)
//   matching `NumberBond` and `BarModel`. Filled learner answers show `tabular-nums` inside the brick, with tone roles
//   for `correct` (`border-success bg-success-subtle text-foreground`) and `wrong` (`border-danger bg-danger-subtle text-foreground`).
// - Interactive cell selection renders native `<button type="button">` only for hidden bricks (React Aria's `Button`
//   was considered, matching `StampGrid` and `TileGrid` where simple pressable cells use native buttons with visible
//   focus rings from the base layer and explicit `aria-label` + `aria-pressed` state).
// - Colours are theme roles only; no raw palette colours or `dark:` overrides.

const MIN_ROWS = 2;
const MAX_ROWS = 6;

/** State of one brick inside `NumberPyramid`. */
export type NumberPyramidCellState = "given" | "hidden" | "filled" | "correct" | "wrong";

/** Props of `NumberPyramid`. */
export type NumberPyramidProps = {
  /** Pyramid rows top-to-bottom: row `r` must have length `r + 1`. `null` marks a hidden brick. */
  rows: readonly (readonly (number | null)[])[];
  /** Optional learner-entered values keyed by `"row,col"` (e.g. `"0,0"` for the apex). */
  values?: Readonly<Record<string, number | null | undefined>>;
  /** Optional feedback status per `"row,col"` brick. */
  statuses?: Readonly<Record<string, "correct" | "wrong">>;
  /** Currently focused/active hidden brick coordinates `[row, col]`. */
  active?: readonly [number, number] | null;
  /** Called when the learner selects a hidden brick. Omit for a read-only diagram. */
  onSelectCell?: (row: number, col: number) => void;
  /** Accessible name for the pyramid; defaults to `numberPyramidWords(rows, values)`. */
  label?: string;
  /** Layout classes at the call site. */
  className?: string;
};

function cellKey(row: number, col: number): string {
  return `${row},${col}`;
}

function sayNumber(value: number | null | undefined): string {
  if (value === null || value === undefined) return "blank";
  return numberWord(value) ?? String(value);
}

/** Accessible summary of the pyramid: rows top to bottom with blank bricks and optional feedback read aloud. */
export function numberPyramidWords(
  rows: readonly (readonly (number | null)[])[],
  values?: Readonly<Record<string, number | null | undefined>>,
  statuses?: Readonly<Record<string, "correct" | "wrong">>,
): string {
  const rowText = rows.map((row, r) => {
    const bricks = row.map((given, c) => {
      if (given !== null) return sayNumber(given);
      const key = cellKey(r, c);
      const status = statuses?.[key];
      return `${sayNumber(values?.[key])}${status ? `, ${status}` : ""}`;
    });
    return `row ${r + 1}: ${bricks.join(", ")}`;
  });
  return `Number pyramid with ${rows.length} rows, ${rowText.join("; ")}`;
}

/** Brick pyramid where each brick equals the sum of the two bricks below it. */
export function NumberPyramid({
  rows,
  values,
  statuses,
  active = null,
  onSelectCell,
  label,
  className,
}: NumberPyramidProps) {
  if (rows.length < MIN_ROWS || rows.length > MAX_ROWS) {
    throw new RangeError(`a number pyramid needs ${MIN_ROWS} to ${MAX_ROWS} rows, not ${rows.length}`);
  }
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r]!;
    if (row.length !== r + 1) {
      throw new RangeError(`row ${r} must have ${r + 1} bricks, not ${row.length}`);
    }
    for (const brick of row) {
      if (brick !== null && !Number.isInteger(brick)) {
        throw new RangeError(`brick values must be whole numbers or null, not ${brick}`);
      }
    }
  }

  const baseBrick = "flex h-12 w-16 items-center justify-center rounded-control type-title tabular-nums select-none";

  return (
    <div
      role={onSelectCell ? "group" : "img"}
      aria-label={label ?? numberPyramidWords(rows, values, statuses)}
      className={cn("flex w-full flex-col items-center gap-2.5", className)}
    >
      {rows.map((row, r) => (
        <div key={r} data-row={r} className="flex items-center justify-center gap-2.5">
          {row.map((given, c) => {
            const key = cellKey(r, c);
            const entered = given === null ? values?.[key] : undefined;
            const status = given === null ? statuses?.[key] : undefined;
            const isActive = active !== null && active[0] === r && active[1] === c;
            const shown =
              given !== null ? String(given) : entered !== null && entered !== undefined ? String(entered) : "?";
            const state: NumberPyramidCellState =
              given !== null
                ? "given"
                : status === "correct"
                  ? "correct"
                  : status === "wrong"
                    ? "wrong"
                    : entered !== null && entered !== undefined
                      ? "filled"
                      : "hidden";
            const stateClass =
              state === "given"
                ? "border border-border bg-muted text-foreground"
                : state === "correct"
                  ? "border-2 border-success bg-success-subtle text-foreground"
                  : state === "wrong"
                    ? "border-2 border-danger bg-danger-subtle text-foreground"
                    : state === "filled"
                      ? "border-2 border-primary bg-card text-foreground"
                      : "border-2 border-dashed border-foreground bg-card text-muted-foreground";
            const cellClasses = cn(
              baseBrick,
              stateClass,
              isActive && "ring-2 ring-primary ring-offset-2 ring-offset-background",
              onSelectCell && given === null && "press cursor-pointer hover:bg-accent",
            );

            if (onSelectCell && given === null) {
              const desc = `Row ${r + 1}, brick ${c + 1}, ${entered !== null && entered !== undefined ? sayNumber(entered) : "blank"}${status ? `, ${status}` : ""}`;
              return (
                <button
                  key={key}
                  type="button"
                  data-cell={key}
                  data-state={state}
                  aria-label={desc}
                  aria-pressed={isActive}
                  onClick={() => onSelectCell(r, c)}
                  className={cellClasses}
                >
                  {shown}
                </button>
              );
            }

            return (
              <span key={key} aria-hidden data-cell={key} data-state={state} className={cellClasses}>
                {shown}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}
