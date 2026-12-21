import * as React from "react";
import { ToggleButton as AriaToggleButton, ToggleButtonGroup } from "react-aria-components";
import { cn } from "../lib/utils";
import { numberWord } from "../lib/number-words";

// Addition/subtraction fact-family board (for the `fact-family` MEP maths family / `strata.maths.fact_family@1`):
// given three related numbers `(a, b, a + b)`, the learner composes the full set of distinct addition and subtraction
// equations (4 when `a !== b`, 2 when `a === b`). The app owns generation, duplicate detection, and checking
// (`strata_python.maths.fact_family`). Shaped that way because:
// - The three family numbers sit in a neutral equal row at the top; when `onPickNumber` is given, they become pressable
//   number chips so the board works directly without a separate keypad.
// - Each equation row keeps `[left] [op] [right] = [result]` aligned and highlights row-level feedback (`correct`,
//   `wrong`) plus optional human-readable `messages` ("Duplicate fact", "False equation") wired via `aria-describedby`.
// - The operator control uses React Aria's `ToggleButtonGroup` (`+` / `−`) when `onOpChange` is given, following the
//   one-filled-button rule (ink border on neutral tint, never `bg-primary`), and falls back to a slot button when only
//   `onSelectSlot` is given. Number slots use native `<button type="button">` matching `NumberPyramid` and
//   `OperationChain`.

/** Operator inside a `FactFamily` equation (matches `strata_python.maths.fact_family`). */
export type FactFamilyOp = "+" | "-";

/** Slot identifier within a `FactFamily` equation row. */
export type FactFamilySlot = "left" | "op" | "right" | "result";

/** One draft equation inside `FactFamily`; `null` denotes an unfilled slot. */
export type FactFamilyEquation = {
  left: number | null;
  op: FactFamilyOp | null;
  right: number | null;
  result: number | null;
};

/** Props of `FactFamily`. */
export type FactFamilyProps = {
  /** The three family numbers (`[a, b, whole]`, matching `stimulus.numbers`). */
  numbers: readonly [number, number, number];
  /** Expected number of distinct equations (defaults to 2 for doubles, 4 otherwise). */
  expectedCount?: number;
  /** Draft equations filled in so far (up to `expectedCount`). Missing trailing rows render blank. */
  equations?: readonly FactFamilyEquation[];
  /** Optional row-level feedback status. */
  statuses?: readonly ("correct" | "wrong" | undefined)[];
  /** Optional per-row feedback text (e.g. `"Duplicate fact"`, `"Check the subtraction"`). */
  messages?: readonly (string | undefined)[];
  /** Currently selected `[row, slot]` coordinate. */
  active?: readonly [number, FactFamilySlot] | null;
  /** Called when the learner selects a slot. Omit for a read-only board. */
  onSelectSlot?: (row: number, slot: FactFamilySlot) => void;
  /** Called when the learner toggles a row's `+` / `−` operator via the inline `ToggleButtonGroup`. */
  onOpChange?: (row: number, op: FactFamilyOp) => void;
  /** Called when the learner clicks one of the three family number chips at the top. */
  onPickNumber?: (value: number) => void;
  /** Disable all interactive controls (for locked/review states). */
  disabled?: boolean;
  /** Accessible name for the board; defaults to `factFamilyWords(...)`. */
  label?: string;
  /** Layout classes at the call site. */
  className?: string;
};

const EMPTY_ROW: FactFamilyEquation = { left: null, op: null, right: null, result: null };

function sayNum(value: number | null | undefined): string {
  if (value === null || value === undefined) return "blank";
  return numberWord(value) ?? String(value);
}

function sayOp(op: FactFamilyOp | null | undefined): string {
  if (op === "+") return "plus";
  if (op === "-") return "minus";
  return "operator blank";
}

function defaultCount(numbers: readonly [number, number, number]): number {
  return numbers[0] === numbers[1] ? 2 : 4;
}

/** Accessible summary of the fact-family numbers, each equation row, and optional feedback status and message. */
export function factFamilyWords(
  numbers: readonly [number, number, number],
  expectedCount?: number,
  equations?: readonly FactFamilyEquation[],
  statuses?: readonly ("correct" | "wrong" | undefined)[],
  messages?: readonly (string | undefined)[],
): string {
  const count = expectedCount ?? defaultCount(numbers);
  const nums = numbers.map((n) => sayNum(n)).join(", ");
  const rows = Array.from({ length: count }, (_, i) => {
    const eq = equations?.[i] ?? EMPTY_ROW;
    const status = statuses?.[i];
    const message = messages?.[i];
    return `fact ${i + 1}: ${sayNum(eq.left)} ${sayOp(eq.op)} ${sayNum(eq.right)} equals ${sayNum(eq.result)}${status ? `, ${status}` : ""}${message ? `, ${message}` : ""}`;
  });
  return `Fact family for ${nums}, ${count} facts: ${rows.join("; ")}`;
}

/** Equation builder board for addition/subtraction fact families over three related numbers. */
export function FactFamily({
  numbers,
  expectedCount,
  equations = [],
  statuses,
  messages,
  active = null,
  onSelectSlot,
  onOpChange,
  onPickNumber,
  disabled = false,
  label,
  className,
}: FactFamilyProps) {
  for (const n of numbers) {
    if (!Number.isInteger(n)) {
      throw new RangeError(`fact family numbers must be whole numbers, not ${n}`);
    }
  }
  const count = expectedCount ?? defaultCount(numbers);
  if (!Number.isInteger(count) || count < 1 || count > 4) {
    throw new RangeError(`expectedCount must be an integer from 1 to 4, not ${count}`);
  }
  if (equations.length > count) {
    throw new RangeError(`received ${equations.length} equations for expectedCount ${count}`);
  }

  const baseId = React.useId();
  const interactive = Boolean(onSelectSlot || onOpChange || onPickNumber);
  const baseSlot =
    "flex h-11 min-w-14 items-center justify-center rounded-control px-2.5 type-title tabular-nums select-none";

  const renderNumberSlot = (row: number, slot: "left" | "right" | "result", val: number | null) => {
    const isActive = active !== null && active[0] === row && active[1] === slot;
    const hasValue = val !== null;
    const classes = cn(
      baseSlot,
      hasValue
        ? "border-2 border-primary bg-card text-foreground"
        : "border-2 border-dashed border-foreground bg-card text-muted-foreground",
      isActive && "ring-2 ring-primary ring-offset-2 ring-offset-background",
      onSelectSlot && !disabled && "press cursor-pointer hover:bg-accent",
      onSelectSlot && disabled && "cursor-not-allowed opacity-70",
    );
    const shown = hasValue ? String(val) : "?";
    if (onSelectSlot) {
      return (
        <button
          type="button"
          disabled={disabled}
          data-slot={`${row},${slot}`}
          data-state={hasValue ? "filled" : "hidden"}
          aria-label={`Fact ${row + 1}, ${slot}, ${hasValue ? sayNum(val) : "blank"}`}
          aria-pressed={isActive}
          onClick={() => onSelectSlot(row, slot)}
          className={classes}
        >
          {shown}
        </button>
      );
    }
    return (
      <span aria-hidden data-slot={`${row},${slot}`} data-state={hasValue ? "filled" : "hidden"} className={classes}>
        {shown}
      </span>
    );
  };

  return (
    <div
      role={interactive ? "group" : "img"}
      aria-label={label ?? factFamilyWords(numbers, count, equations, statuses, interactive ? undefined : messages)}
      className={cn("flex w-full flex-col items-center gap-4", className)}
    >
      <div data-family-numbers className="flex flex-wrap items-center justify-center gap-3">
        {numbers.map((n, i) =>
          onPickNumber ? (
            <button
              key={i}
              type="button"
              disabled={disabled}
              data-number={n}
              aria-label={`Use ${sayNum(n)}`}
              onClick={() => onPickNumber(n)}
              className={cn(
                "flex h-12 min-w-14 items-center justify-center rounded-control border border-border bg-muted px-3 type-title text-foreground tabular-nums select-none transition-state",
                !disabled && "press cursor-pointer hover:bg-accent",
                disabled && "cursor-not-allowed opacity-70",
              )}
            >
              {n}
            </button>
          ) : (
            <span
              key={i}
              aria-hidden
              data-number={n}
              className="flex h-12 min-w-14 items-center justify-center rounded-control border border-border bg-muted px-3 type-title text-foreground tabular-nums select-none"
            >
              {n}
            </span>
          ),
        )}
      </div>

      <div className="flex w-full max-w-md flex-col gap-2.5">
        {Array.from({ length: count }, (_, row) => {
          const eq = equations[row] ?? EMPTY_ROW;
          const status = statuses?.[row];
          const message = messages?.[row];
          const isOpActive = active !== null && active[0] === row && active[1] === "op";
          const rowState = status ?? "open";
          const msgId = message ? `${baseId}-msg-${row}` : undefined;

          return (
            <div
              key={row}
              data-row={row}
              data-state={rowState}
              aria-describedby={msgId}
              className={cn(
                "flex flex-col gap-1.5 rounded-surface border p-2.5",
                status === "correct"
                  ? "border-2 border-success bg-success-subtle"
                  : status === "wrong"
                    ? "border-2 border-danger bg-danger-subtle"
                    : "border-border bg-card",
              )}
            >
              <div className="flex flex-wrap items-center justify-center gap-2">
                {renderNumberSlot(row, "left", eq.left)}
                {onOpChange ? (
                  <ToggleButtonGroup
                    aria-label={`Fact ${row + 1}, operator`}
                    selectionMode="single"
                    disallowEmptySelection
                    isDisabled={disabled}
                    selectedKeys={eq.op ? [eq.op] : []}
                    onSelectionChange={(keys) => {
                      const [picked] = [...keys];
                      if (picked === "+" || picked === "-") onOpChange(row, picked);
                    }}
                    className="flex gap-1"
                  >
                    {(["+", "-"] as const).map((op) => (
                      <AriaToggleButton
                        key={op}
                        id={op}
                        aria-label={op === "+" ? "plus" : "minus"}
                        className={cn(
                          "flex h-11 w-10 cursor-pointer items-center justify-center rounded-control border border-input bg-background type-title text-foreground transition-state press select-none",
                          "hover:bg-muted selected:border-foreground selected:bg-muted selected:text-foreground",
                          "disabled:cursor-not-allowed disabled:opacity-50",
                        )}
                      >
                        <span aria-hidden>{op === "+" ? "+" : "−"}</span>
                      </AriaToggleButton>
                    ))}
                  </ToggleButtonGroup>
                ) : onSelectSlot ? (
                  <button
                    type="button"
                    disabled={disabled}
                    data-slot={`${row},op`}
                    data-state={eq.op ? "filled" : "hidden"}
                    aria-label={`Fact ${row + 1}, ${sayOp(eq.op)}`}
                    aria-pressed={isOpActive}
                    onClick={() => onSelectSlot(row, "op")}
                    className={cn(
                      "flex h-11 w-12 items-center justify-center rounded-control type-title select-none",
                      eq.op
                        ? "border-2 border-primary bg-card text-foreground"
                        : "border-2 border-dashed border-foreground bg-card text-muted-foreground",
                      isOpActive && "ring-2 ring-primary ring-offset-2 ring-offset-background",
                      !disabled && "press cursor-pointer hover:bg-accent",
                      disabled && "cursor-not-allowed opacity-70",
                    )}
                  >
                    {eq.op === "+" ? "+" : eq.op === "-" ? "−" : "?"}
                  </button>
                ) : (
                  <span
                    aria-hidden
                    data-slot={`${row},op`}
                    data-state={eq.op ? "filled" : "hidden"}
                    className={cn(
                      "flex h-11 w-12 items-center justify-center rounded-control type-title select-none",
                      eq.op
                        ? "border-2 border-primary bg-card text-foreground"
                        : "border-2 border-dashed border-foreground bg-card text-muted-foreground",
                    )}
                  >
                    {eq.op === "+" ? "+" : eq.op === "-" ? "−" : "?"}
                  </span>
                )}
                {renderNumberSlot(row, "right", eq.right)}
                <span aria-hidden className="type-title text-muted-foreground select-none">
                  =
                </span>
                {renderNumberSlot(row, "result", eq.result)}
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
