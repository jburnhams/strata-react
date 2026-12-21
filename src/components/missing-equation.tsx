import { cn } from "../lib/utils";
import { numberWord } from "../lib/number-words";

// A missing-slot equation board (for the `missing-equation` MEP maths family / `strata.maths.missing_equation@1`):
// integer `+`, `-`, `*`, `/` with exactly one unknown slot (`left`, `right`, or `result`). The app owns generation,
// exact division and checking (`strata_python.maths.missing_equation`). Shaped that way because:
// - Exactly one slot is `null` (matching the Python verifier invariant), so the equation always poses one unambiguous
//   unknown. Worked examples keep the slot `null` and pass `value` + `status="correct"` so the filled slot remains
//   visually distinguished from the givens.
// - ASCII operators (`+`, `-`, `*`, `/`) match the generator payload and render as typographic symbols (`+`, `−`, `×`, `÷`).
// - When `onSelectMissing` is provided, the missing slot renders a native `<button type="button">` matching
//   `NumberPyramid` and `OperationChain` (explicit `aria-label`, `aria-pressed` and base-layer focus ring; React Aria's
//   `Button` was considered and left out for the same reason).

/** Arithmetic operator supported by `MissingEquation` (matches `strata_python.maths.missing_equation`). */
export type MissingEquationOp = "+" | "-" | "*" | "/";

/** Props of `MissingEquation`. */
export type MissingEquationProps = {
  /** Left operand, or `null` if hidden. */
  left: number | null;
  /** Operator between left and right operands. */
  op: MissingEquationOp;
  /** Right operand, or `null` if hidden. */
  right: number | null;
  /** Result on the right-hand side of `=`, or `null` if hidden. */
  result: number | null;
  /** Optional learner-entered value for the missing slot. */
  value?: number | null;
  /** Optional feedback status for the missing slot. */
  status?: "correct" | "wrong";
  /** Highlights the missing slot as active (e.g. awaiting keypad input). */
  active?: boolean;
  /** Called when the learner selects the missing slot. Omit for a read-only display. */
  onSelectMissing?: () => void;
  /** Disable the interactive missing-slot button (for locked/review states). */
  disabled?: boolean;
  /** Accessible name for the equation; defaults to `missingEquationWords(...)`. */
  label?: string;
  /** Layout classes at the call site. */
  className?: string;
};

const OP_SYMBOL: Record<MissingEquationOp, string> = {
  "+": "+",
  "-": "−",
  "*": "×",
  "/": "÷",
};

const OP_WORD: Record<MissingEquationOp, string> = {
  "+": "plus",
  "-": "minus",
  "*": "times",
  "/": "divided by",
};

function sayNum(value: number | null | undefined): string {
  if (value === null || value === undefined) return "blank";
  return numberWord(value) ?? String(value);
}

/** Accessible description of the equation, reading the blank slot or entered value and feedback status. */
export function missingEquationWords(
  left: number | null,
  op: MissingEquationOp,
  right: number | null,
  result: number | null,
  value?: number | null,
  status?: "correct" | "wrong",
): string {
  const formatSlot = (slot: number | null) => {
    if (slot !== null) return sayNum(slot);
    return `${sayNum(value)}${status ? `, ${status}` : ""}`;
  };
  return `Equation: ${formatSlot(left)} ${OP_WORD[op]} ${formatSlot(right)} equals ${formatSlot(result)}`;
}

/** Single-unknown integer equation board with given operands, typographic operator, and interactive missing slot. */
export function MissingEquation({
  left,
  op,
  right,
  result,
  value = null,
  status,
  active = false,
  onSelectMissing,
  disabled = false,
  label,
  className,
}: MissingEquationProps) {
  if (!(op in OP_SYMBOL)) {
    throw new RangeError(`unsupported operation: ${String(op)}`);
  }
  const slots = [
    { key: "left", val: left },
    { key: "right", val: right },
    { key: "result", val: result },
  ] as const;
  const hiddenCount = slots.filter((s) => s.val === null).length;
  if (hiddenCount !== 1) {
    throw new RangeError(`a missing equation must hide exactly 1 slot, not ${hiddenCount}`);
  }
  for (const s of slots) {
    if (s.val !== null && !Number.isInteger(s.val)) {
      throw new RangeError(`${s.key} must be a whole number or null, not ${s.val}`);
    }
  }

  const baseBox =
    "flex h-14 min-w-16 items-center justify-center rounded-control px-3 type-figure tabular-nums select-none";
  const hasValue = value !== null && value !== undefined;
  const missingState = status === "correct" ? "correct" : status === "wrong" ? "wrong" : hasValue ? "filled" : "hidden";
  const missingClass =
    missingState === "correct"
      ? "border-2 border-success bg-success-subtle text-foreground"
      : missingState === "wrong"
        ? "border-2 border-danger bg-danger-subtle text-foreground"
        : missingState === "filled"
          ? "border-2 border-primary bg-card text-foreground"
          : "border-2 border-dashed border-foreground bg-card text-muted-foreground";

  const renderSlot = (slotKey: "left" | "right" | "result", given: number | null) => {
    if (given !== null) {
      return (
        <span
          aria-hidden
          data-slot={slotKey}
          data-state="given"
          className={cn(baseBox, "border border-border bg-muted text-foreground")}
        >
          {given}
        </span>
      );
    }
    const classes = cn(
      baseBox,
      missingClass,
      active && "ring-2 ring-primary ring-offset-2 ring-offset-background",
      onSelectMissing && !disabled && "press cursor-pointer hover:bg-accent",
      onSelectMissing && disabled && "cursor-not-allowed opacity-70",
    );
    const shown = hasValue ? String(value) : "?";
    if (onSelectMissing) {
      return (
        <button
          type="button"
          disabled={disabled}
          data-slot={slotKey}
          data-state={missingState}
          aria-label={`Missing ${slotKey}, ${hasValue ? sayNum(value) : "blank"}${status ? `, ${status}` : ""}`}
          aria-pressed={active}
          onClick={onSelectMissing}
          className={classes}
        >
          {shown}
        </button>
      );
    }
    return (
      <span aria-hidden data-slot={slotKey} data-state={missingState} className={classes}>
        {shown}
      </span>
    );
  };

  return (
    <div
      role={onSelectMissing ? "group" : "img"}
      aria-label={label ?? missingEquationWords(left, op, right, result, value, status)}
      className={cn("flex w-full flex-wrap items-center justify-center gap-3", className)}
    >
      {renderSlot("left", left)}
      <span aria-hidden data-operator className="type-figure text-muted-foreground select-none">
        {OP_SYMBOL[op]}
      </span>
      {renderSlot("right", right)}
      <span aria-hidden className="type-figure text-muted-foreground select-none">
        =
      </span>
      {renderSlot("result", result)}
    </div>
  );
}
