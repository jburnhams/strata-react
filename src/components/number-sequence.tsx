import { cn } from "../lib/utils";
import { numberWord } from "../lib/number-words";

// A counting sequence board (for the `number-sequence` MEP maths family / `strata.maths.number_sequence@1`): an
// ordered row of whole numbers or tenths strings with one or more missing terms (`null`). The app owns generation,
// constant-step uniqueness and checking (`strata_python.maths.number_sequence`). Shaped that way because:
// - Commas separate terms so the board reads like a textbook sequence ("2, 4, ?, 8, ?") and stays visually distinct
//   from `OperationChain`'s directed arrow operations.
// - Terms accept both `number` and `string` so exact tenths strings emitted by `strata_python.maths.number_sequence`
//   (`"1.5"`, `"-0.3"`, `"2.0"`) render without floating-point drift.
// - At least two visible terms are required so the step is uniquely determined, matching the Python generator check.
// - Interactive hidden slots use native `<button type="button">` matching `NumberPyramid` and `OperationChain` (with
//   explicit `aria-label`, `aria-pressed` and base-layer focus rings; React Aria's `Button` was considered and left out
//   for the same reason).

/** Props of `NumberSequence`. */
export type NumberSequenceProps = {
  /** Sequence terms left to right; `null` marks a missing term. Whole numbers or tenths strings (`"1.5"`). */
  terms: readonly (number | string | null)[];
  /** Optional learner-entered values keyed by term index. */
  values?: Readonly<Record<number, number | string | null | undefined>>;
  /** Optional feedback status keyed by term index. */
  statuses?: Readonly<Record<number, "correct" | "wrong">>;
  /** Currently selected hidden term index. */
  active?: number | null;
  /** Marks the sequence as using exact tenths (matches `stimulus.use_tenths`). */
  useTenths?: boolean;
  /** Called when the learner selects a hidden term. Omit for a read-only sequence. */
  onSelectTerm?: (index: number) => void;
  /** Disable interactive hidden-term buttons (for locked/review states). */
  disabled?: boolean;
  /** Accessible name for the sequence; defaults to `numberSequenceWords(...)`. */
  label?: string;
  /** Layout classes at the call site. */
  className?: string;
};

function sayTerm(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === "") return "blank";
  if (typeof value === "number") return numberWord(value) ?? String(value);
  return value;
}

/** Accessible description of the sequence, reading each term, blank slot and feedback status in order. */
export function numberSequenceWords(
  terms: readonly (number | string | null)[],
  values?: Readonly<Record<number, number | string | null | undefined>>,
  statuses?: Readonly<Record<number, "correct" | "wrong">>,
): string {
  const spoken = terms.map((given, i) => {
    if (given !== null) return sayTerm(given);
    const status = statuses?.[i];
    return `${sayTerm(values?.[i])}${status ? `, ${status}` : ""}`;
  });
  return `Number sequence: ${spoken.join(", ")}`;
}

/** Row of arithmetic sequence terms with commas and interactive slots for missing whole numbers or tenths. */
export function NumberSequence({
  terms,
  values,
  statuses,
  active = null,
  useTenths = false,
  onSelectTerm,
  disabled = false,
  label,
  className,
}: NumberSequenceProps) {
  if (terms.length < 2) {
    throw new RangeError(`a number sequence needs at least 2 terms, not ${terms.length}`);
  }
  for (const term of terms) {
    if (typeof term === "number" && !Number.isFinite(term)) {
      throw new RangeError(`sequence terms must be finite numbers, strings, or null, not ${term}`);
    }
    if (typeof term === "string" && term.trim() === "") {
      throw new RangeError("sequence terms must not be empty strings");
    }
  }
  const visibleCount = terms.filter((t) => t !== null).length;
  if (visibleCount < 2) {
    throw new RangeError("a number sequence needs at least 2 visible terms to determine the step");
  }

  const baseTile =
    "flex h-12 min-w-16 items-center justify-center rounded-control px-3 type-title tabular-nums select-none";

  return (
    <div
      role={onSelectTerm ? "group" : "img"}
      data-tenths={useTenths || undefined}
      aria-label={label ?? numberSequenceWords(terms, values, statuses)}
      className={cn("flex w-full flex-wrap items-center justify-center gap-x-1.5 gap-y-3", className)}
    >
      {terms.map((given, i) => {
        const entered = given === null ? values?.[i] : undefined;
        const status = given === null ? statuses?.[i] : undefined;
        const isActive = active === i && given === null;
        const hasValue = entered !== null && entered !== undefined && entered !== "";
        const shown = given !== null ? String(given) : hasValue ? String(entered) : "?";
        const state =
          given !== null
            ? "given"
            : status === "correct"
              ? "correct"
              : status === "wrong"
                ? "wrong"
                : hasValue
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
        const tileClasses = cn(
          baseTile,
          stateClass,
          isActive && "ring-2 ring-primary ring-offset-2 ring-offset-background",
          onSelectTerm && given === null && !disabled && "press cursor-pointer hover:bg-accent",
          onSelectTerm && given === null && disabled && "cursor-not-allowed opacity-70",
        );

        return (
          <div key={i} className="flex items-end gap-1.5">
            {onSelectTerm && given === null ? (
              <button
                type="button"
                disabled={disabled}
                data-term={i}
                data-state={state}
                aria-label={`Term ${i + 1}, ${hasValue ? sayTerm(entered) : "blank"}${status ? `, ${status}` : ""}`}
                aria-pressed={isActive}
                onClick={() => onSelectTerm(i)}
                className={tileClasses}
              >
                {shown}
              </button>
            ) : (
              <span aria-hidden data-term={i} data-state={state} className={tileClasses}>
                {shown}
              </span>
            )}
            {i < terms.length - 1 && (
              <span aria-hidden className="pb-1.5 type-title text-muted-foreground select-none">
                ,
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
