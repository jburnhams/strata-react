import * as React from "react";
import { cn } from "../lib/utils";

// Equal-area fraction shading board (for the `fraction-shading` MEP maths family / `strata.maths.fraction_shading@1`):
// complements `FractionShape` (1 to 8 parts on geometric outlines) by supporting subdivided grids of 2 to 36 equal-area
// cells and 1 to 3 distinct arrangements. The app owns generation and checking (`strata_python.maths.fraction_shading`).
// Shaped that way because:
// - The header shows the target fraction stacked (numerator over bar over denominator) without ever showing the target
//   cell count, matching the generator's no-leak invariant.
// - `fractionShadingGrid` picks the most balanced row × column factor pair for composite counts (e.g. 12 → 3×4, 9 → 3×3)
//   and a single equal strip for prime counts so every cell has identical area.
// - Interactive cells use native `<button type="button">` with `aria-pressed` and descriptive labels (matching
//   `NumberPyramid`, `StampGrid` and `TileGrid`; React Aria's `Button` was considered and left out for the same reason).
// - Shaded cells use `bg-primary` with an inner subtle border check indicator (not colour alone) and arrangements report
//   `correct`/`wrong` feedback plus optional `messages` ("Duplicate arrangement", "Check the proportion").

const MIN_CELLS = 2;
const MAX_CELLS = 36;
const MIN_DENOMINATOR = 2;
const MAX_DENOMINATOR = 12;
const MIN_ARRANGEMENTS = 1;
const MAX_ARRANGEMENTS = 3;

/** Props of `FractionShading`. */
export type FractionShadingProps = {
  /** Total equal-area cells per grid (2 to 36, divisible by `denominator`). */
  cells: number;
  /** Target fraction numerator (0 to `denominator`). */
  numerator: number;
  /** Target fraction denominator (2 to 12). */
  denominator: number;
  /** Number of distinct shaded arrangements requested (1 to 3; default 1). */
  arrangements?: number;
  /** Selected cell indices per arrangement (`selections[a]` holds sorted 0-based indices for grid `a`). */
  selections?: readonly (readonly number[])[];
  /** Optional feedback status per arrangement grid. */
  statuses?: readonly ("correct" | "wrong" | undefined)[];
  /** Optional feedback message per arrangement grid (e.g. `"Duplicate arrangement"`). */
  messages?: readonly (string | undefined)[];
  /** Called with the updated `selections` matrix whenever the learner toggles a cell. Omit for read-only display. */
  onChange?: (selections: number[][]) => void;
  /** Disable all interactive cell buttons (for locked/review states). */
  disabled?: boolean;
  /** Accessible name for the board; defaults to `fractionShadingWords(...)`. */
  label?: string;
  /** Layout classes at the call site. */
  className?: string;
};

/** Most balanced `[rows, cols]` factor pair for `cells` equal-area grid parts. */
export function fractionShadingGrid(cells: number): [number, number] {
  if (!Number.isInteger(cells) || cells < MIN_CELLS || cells > MAX_CELLS) {
    throw new RangeError(`cells must be an integer from ${MIN_CELLS} to ${MAX_CELLS}, not ${cells}`);
  }
  const root = Math.floor(Math.sqrt(cells));
  for (let r = root; r >= 2; r--) {
    if (cells % r === 0) return [r, cells / r];
  }
  return [1, cells];
}

/** Accessible summary of the fraction shading board and current selections. */
export function fractionShadingWords(
  cells: number,
  numerator: number,
  denominator: number,
  arrangements = 1,
  selections?: readonly (readonly number[])[],
  statuses?: readonly ("correct" | "wrong" | undefined)[],
): string {
  const grids = Array.from({ length: arrangements }, (_, a) => {
    const shaded = new Set(selections?.[a] ?? []).size;
    const status = statuses?.[a];
    const prefix = arrangements > 1 ? `way ${a + 1}: ` : "";
    return `${prefix}${shaded} of ${cells} shaded${status ? `, ${status}` : ""}`;
  });
  return `Shade ${numerator}/${denominator}${arrangements > 1 ? ` in ${arrangements} different ways` : ""}: ${grids.join("; ")}`;
}

/** Equal-area subdivided fraction shading grid(s) supporting up to 36 cells and 3 distinct arrangements. */
export function FractionShading({
  cells,
  numerator,
  denominator,
  arrangements = 1,
  selections = [],
  statuses,
  messages,
  onChange,
  disabled = false,
  label,
  className,
}: FractionShadingProps) {
  if (!Number.isInteger(denominator) || denominator < MIN_DENOMINATOR || denominator > MAX_DENOMINATOR) {
    throw new RangeError(
      `denominator must be an integer from ${MIN_DENOMINATOR} to ${MAX_DENOMINATOR}, not ${denominator}`,
    );
  }
  if (!Number.isInteger(numerator) || numerator < 0 || numerator > denominator) {
    throw new RangeError(`numerator must be an integer from 0 to ${denominator}, not ${numerator}`);
  }
  if (!Number.isInteger(cells) || cells < MIN_CELLS || cells > MAX_CELLS || cells % denominator !== 0) {
    throw new RangeError(
      `cells must be an integer from ${MIN_CELLS} to ${MAX_CELLS} divisible by ${denominator}, not ${cells}`,
    );
  }
  if (!Number.isInteger(arrangements) || arrangements < MIN_ARRANGEMENTS || arrangements > MAX_ARRANGEMENTS) {
    throw new RangeError(
      `arrangements must be an integer from ${MIN_ARRANGEMENTS} to ${MAX_ARRANGEMENTS}, not ${arrangements}`,
    );
  }
  if (selections.length > arrangements) {
    throw new RangeError(`received ${selections.length} selections for ${arrangements} arrangements`);
  }

  const baseId = React.useId();
  const [rows, cols] = fractionShadingGrid(cells);
  const trackSize = cols > 6 ? "2.5rem" : "3rem";
  const current: number[][] = Array.from({ length: arrangements }, (_, a) =>
    [...new Set(selections[a] ?? [])].sort((x, y) => x - y),
  );

  const toggle = (arrangement: number, cell: number) => {
    if (!onChange || disabled) return;
    const next = current.map((sel) => [...sel]);
    const set = new Set(next[arrangement]);
    if (set.has(cell)) set.delete(cell);
    else set.add(cell);
    next[arrangement] = [...set].sort((x, y) => x - y);
    onChange(next);
  };

  return (
    <div
      role={onChange ? "group" : "img"}
      aria-label={label ?? fractionShadingWords(cells, numerator, denominator, arrangements, current, statuses)}
      aria-describedby={
        onChange ? undefined : messages?.flatMap((m, a) => (m ? [`${baseId}-msg-${a}`] : [])).join(" ") || undefined
      }
      className={cn("flex w-full flex-col items-center gap-4", className)}
    >
      <div aria-hidden data-fraction className="inline-flex flex-col items-center leading-none type-title tabular-nums">
        <span>{numerator}</span>
        <span className="my-1 h-0.5 w-8 bg-foreground" />
        <span>{denominator}</span>
      </div>

      <div className="flex w-full flex-wrap items-start justify-center gap-5">
        {Array.from({ length: arrangements }, (_, a) => {
          const lit = new Set(current[a]);
          const status = statuses?.[a];
          const message = messages?.[a];
          const msgId = message ? `${baseId}-msg-${a}` : undefined;

          return (
            <div
              key={a}
              data-arrangement={a}
              data-state={status ?? (lit.size > 0 ? "filled" : "empty")}
              aria-describedby={msgId}
              className="flex flex-col items-center gap-2"
            >
              {arrangements > 1 && <span className="type-caption text-muted-foreground">Way {a + 1}</span>}
              <div
                className={cn(
                  "grid overflow-hidden rounded-control border-2 bg-border gap-0.5 p-0.5",
                  status === "correct"
                    ? "border-success bg-success-subtle"
                    : status === "wrong"
                      ? "border-danger bg-danger-subtle"
                      : "border-foreground bg-border",
                )}
                style={{
                  gridTemplateColumns: `repeat(${cols}, ${trackSize})`,
                  gridTemplateRows: `repeat(${rows}, ${trackSize})`,
                }}
              >
                {Array.from({ length: cells }, (_, c) => {
                  const shaded = lit.has(c);
                  const cellClasses = cn(
                    "flex h-full w-full items-center justify-center rounded-control transition-state",
                    shaded ? "bg-primary text-primary-foreground" : "bg-card text-foreground",
                    onChange && !disabled && "press cursor-pointer hover:opacity-90",
                    onChange && disabled && "cursor-not-allowed opacity-70",
                  );

                  if (onChange) {
                    const desc = `${arrangements > 1 ? `Way ${a + 1}, ` : ""}part ${c + 1} of ${cells}, ${shaded ? "shaded" : "unshaded"}`;
                    return (
                      <button
                        key={c}
                        type="button"
                        disabled={disabled}
                        data-cell={c}
                        data-shaded={shaded || undefined}
                        aria-label={desc}
                        aria-pressed={shaded}
                        onClick={() => toggle(a, c)}
                        className={cellClasses}
                      >
                        {shaded && <span aria-hidden className="size-2 rounded-pill bg-primary-foreground" />}
                      </button>
                    );
                  }
                  return (
                    <span key={c} aria-hidden data-cell={c} data-shaded={shaded || undefined} className={cellClasses}>
                      {shaded && <span aria-hidden className="size-2 rounded-pill bg-primary-foreground" />}
                    </span>
                  );
                })}
              </div>
              {message && (
                <p
                  id={msgId}
                  className={cn(
                    "text-center type-caption",
                    status === "correct"
                      ? "text-success"
                      : status === "wrong"
                        ? "text-danger"
                        : "text-muted-foreground",
                  )}
                >
                  {message}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
