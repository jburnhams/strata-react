import { Button as AriaButton, ToggleButton } from "react-aria-components";
import { cn } from "../lib/utils";

// The answer controls the picture-question boards share: a pressable chip (on or off), a plain action and a row of
// number keys. Numbers are tapped, never typed, so no keyboard is needed on a tablet; every target is 48px.

const CHIP =
  "press min-h-(--control-h-touch) min-w-(--control-h-touch) cursor-pointer rounded-control border border-border bg-card px-3 type-label disabled:cursor-default selected:border-2 selected:border-primary selected:bg-info-subtle";

/** A chip that is on or off. */
export function Chip({
  on = false,
  label,
  onPress,
  disabled = false,
  className,
  gesture,
  children,
}: {
  /** Names the chip for drawn joins (`data-gesture`). */
  gesture?: string;
  on?: boolean;
  label?: string;
  onPress?: () => void;
  disabled?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <ToggleButton
      isSelected={on}
      onChange={() => onPress?.()}
      isDisabled={disabled}
      aria-label={label}
      className={cn(CHIP, className)}
      {...(gesture ? { "data-gesture": gesture } : {})}
    >
      {children}
    </ToggleButton>
  );
}

/** A plain action chip. */
export function Act({
  onPress,
  disabled = false,
  label,
  children,
}: {
  onPress: () => void;
  disabled?: boolean;
  label?: string;
  children: React.ReactNode;
}) {
  return (
    <AriaButton onPress={onPress} isDisabled={disabled} aria-label={label} className={CHIP}>
      {children}
    </AriaButton>
  );
}

/** How far the number keys go when the most that could be counted or asked for is `most`. A few things need few keys:
 * twenty-one under a picture of three was most of the board. Past `most`, so the last key is not the answer, except at
 * twenty, where that would take a third row. */
export function keysFor(most: number): number {
  return most < 5 ? 5 : most < 10 ? 10 : most <= 20 ? 20 : Math.ceil((most + 1) / 10) * 10;
}

/** One number from 0 to `max`, tapped. */
export function NumberKeys({
  label,
  value,
  onValue,
  max = 20,
  min = 0,
  disabled = false,
}: {
  label: string;
  value: number | null | undefined;
  onValue: (n: number) => void;
  max?: number;
  min?: number;
  disabled?: boolean;
}) {
  return (
    <div role="group" aria-label={label} className="grid justify-items-center gap-1">
      <p className="type-label">{label}</p>
      <div className="flex flex-wrap justify-center gap-1">
        {Array.from({ length: max - min + 1 }, (_, i) => min + i).map((n) => (
          <Chip key={n} on={value === n} disabled={disabled} label={`${label} ${n}`} onPress={() => onValue(n)}>
            {n}
          </Chip>
        ))}
      </div>
    </div>
  );
}

/** Adds or takes out a value. */
export const toggled = <T,>(list: readonly T[], value: T): T[] =>
  list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
