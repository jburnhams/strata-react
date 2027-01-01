import * as React from "react";
import { cn } from "../lib/utils";
import { Button } from "./button";
import { Input } from "./field";

// Small parts shared by the number-rule boards (number line marking, inequality set, sequence rule, arrow diagram,
// rule rewrite): one digit box, one controlled-or-not value, one status border. Kept in one file so the five boards
// cannot drift apart. The digit box is the native `Input` (React Aria's NumberField was not used: it formats and clamps
// on blur, and these boards must keep "blank" distinct from 0 and report every keystroke to the server unchanged).

/** Right or wrong, as a verdict reports it. */
export type ItemStatus = "correct" | "wrong" | undefined;

/** The border and tint of a slot with a checked status. */
export function statusClass(status: ItemStatus): string {
  return status === "correct"
    ? "border-2 border-success bg-success-subtle"
    : status === "wrong"
      ? "border-2 border-danger bg-danger-subtle"
      : "";
}

/** Controlled when `value` is given, else held here; `onChange` hears every change either way. */
export function useBoardValue<T>(
  value: T | undefined,
  initial: () => T,
  onChange: ((next: T) => void) | undefined,
): [T, (next: T) => void] {
  const [own, setOwn] = React.useState<T>(initial);
  const current = value ?? own;
  return [
    current,
    (next: T) => {
      // A cleared answer is held here as well: an app hands `null` back as no value, which would show the last one.
      if (value === undefined || next === null) setOwn(next);
      onChange?.(next);
    },
  ];
}

/** A whole-number box: digits only, empty is `null` (never 0). */
export function DigitBox({
  label,
  value,
  onValue,
  disabled,
  status,
  className,
  single = false,
  digits: most = 4,
}: {
  label: string;
  value: number | null | undefined;
  /** One digit, and the one just typed replaces it wherever the caret is. */
  single?: boolean;
  /** The most digits it takes. */
  digits?: number;
  onValue: (next: number | null) => void;
  disabled?: boolean;
  status?: ItemStatus;
  className?: string;
}) {
  return (
    <Input
      type="text"
      inputMode="numeric"
      autoComplete="off"
      aria-label={status ? `${label}, ${status}` : label}
      size="default"
      disabled={disabled}
      value={value ?? ""}
      onChange={(e) => {
        let digits = e.target.value.replace(/\D/g, "").slice(0, most);
        if (single && digits.length > 1) {
          const typed = (e.nativeEvent as InputEvent).data?.match(/\d$/)?.[0];
          digits = typed ?? digits.replace(String(value ?? ""), "").slice(-1);
        }
        onValue(digits === "" ? null : Number(digits));
      }}
      className={cn("h-(--control-h-touch) w-16 text-center type-title tabular-nums", statusClass(status), className)}
    />
  );
}

/** The board's Check button, drawn only when the board owns submitting. */
export function CheckRow<T>({
  value,
  onSubmit,
  disabled,
}: {
  value: T;
  onSubmit: ((response: T) => void) | undefined;
  disabled: boolean;
}) {
  if (!onSubmit) return null;
  return (
    <div className="flex justify-center">
      <Button variant="default" size="lg" disabled={disabled} onPress={() => onSubmit(value)}>
        Check
      </Button>
    </div>
  );
}
