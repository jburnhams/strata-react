import { ToggleButton as AriaToggleButton, ToggleButtonGroup } from "react-aria-components";
import { cn } from "../lib/utils";
import { numberWord } from "../lib/number-words";

// Adjacent-number comparison board (for the `comparison-signs` MEP maths family / `strata.maths.comparison_signs@1`):
// two to five numbers (signed integers supported) separated by gaps where the learner places `<`, `=` or `>`. The app
// owns generation and checking (`strata_python.maths.comparison_signs`). Shaped that way because:
// - Each interactive gap uses React Aria's `ToggleButtonGroup` (`selectionMode="single"`), giving arrow-key movement,
//   `aria-pressed`, disabled states and focus management straight from React Aria. Tapping a selected sign clears it
//   back to `null` so slips are undone where they were made.
// - Chosen toggles follow `Toggle` (one-filled-button rule): ink border on a neutral tint, never `bg-primary`.
// - The three sign buttons stack vertically inside each gap so even a 5-number chain fits comfortably across 1024px
//   and wraps cleanly on narrow screens while keeping clear 36px touch targets.
// - Feedback roles (`success`/`danger` subtle) wrap the entire gap so right/wrong reads immediately by both border and
//   text-level accessible labels.

/** Comparison relation sign (matches `strata_python.maths.comparison_signs`). */
export type ComparisonSign = "<" | "=" | ">";

const SIGN_OPTIONS: readonly ComparisonSign[] = ["<", "=", ">"];

const SIGN_WORD: Record<ComparisonSign, string> = {
  "<": "less than",
  "=": "equal to",
  ">": "greater than",
};

/** Props of `ComparisonSigns`. */
export type ComparisonSignsProps = {
  /** Adjacent integers to compare (2 to 5 values; negative integers supported). */
  values: readonly number[];
  /** Chosen sign for each gap (`values.length - 1` entries); `null` or `undefined` leaves a gap blank. */
  signs?: readonly (ComparisonSign | null | undefined)[];
  /** Optional feedback status for each gap. */
  statuses?: readonly ("correct" | "wrong" | undefined)[];
  /** Highlights a gap as active (e.g. focused step in a guided round). */
  activeGap?: number | null;
  /** Called with the updated `signs` array whenever the learner selects or clears a sign. Omit for read-only display. */
  onChange?: (signs: (ComparisonSign | null)[]) => void;
  /** Disable all interactive sign buttons (for locked/review states). */
  disabled?: boolean;
  /** Accessible name for the board; defaults to `comparisonSignsWords(...)`. */
  label?: string;
  /** Layout classes at the call site. */
  className?: string;
};

function sayNum(value: number): string {
  return numberWord(value) ?? String(value);
}

/** Accessible description of the comparison chain, speaking each sign or blank gap and optional feedback status. */
export function comparisonSignsWords(
  values: readonly number[],
  signs?: readonly (ComparisonSign | null | undefined)[],
  statuses?: readonly ("correct" | "wrong" | undefined)[],
): string {
  const parts: string[] = [];
  for (let i = 0; i < values.length; i++) {
    parts.push(sayNum(values[i]!));
    if (i < values.length - 1) {
      const sign = signs?.[i];
      const status = statuses?.[i];
      parts.push(`${sign ? SIGN_WORD[sign] : "blank"}${status ? `, ${status}` : ""}`);
    }
  }
  return `Comparison: ${parts.join(", ")}`;
}

/** Numbers separated by `<`, `=` or `>` sign pickers (or read-only sign boxes) for inequality chains. */
export function ComparisonSigns({
  values,
  signs,
  statuses,
  activeGap = null,
  onChange,
  disabled = false,
  label,
  className,
}: ComparisonSignsProps) {
  if (values.length < 2 || values.length > 5) {
    throw new RangeError(`comparison signs needs 2 to 5 values, not ${values.length}`);
  }
  for (const v of values) {
    if (!Number.isInteger(v)) {
      throw new RangeError(`comparison values must be whole numbers, not ${v}`);
    }
  }
  const gapCount = values.length - 1;
  if (signs && signs.length !== gapCount) {
    throw new RangeError(`expected ${gapCount} signs for ${values.length} values, not ${signs.length}`);
  }
  if (statuses && statuses.length !== gapCount) {
    throw new RangeError(`expected ${gapCount} statuses for ${values.length} values, not ${statuses.length}`);
  }

  const currentSigns: (ComparisonSign | null)[] = Array.from({ length: gapCount }, (_, i) => signs?.[i] ?? null);

  return (
    <div
      role={onChange ? "group" : "img"}
      aria-label={label ?? comparisonSignsWords(values, signs, statuses)}
      className={cn("flex w-full flex-wrap items-center justify-center gap-x-3 gap-y-4", className)}
    >
      {values.map((val, i) => {
        const gapSign = i < gapCount ? currentSigns[i]! : null;
        const gapStatus = i < gapCount ? statuses?.[i] : undefined;
        const isActive = activeGap === i;
        const gapState =
          gapStatus === "correct" ? "correct" : gapStatus === "wrong" ? "wrong" : gapSign ? "filled" : "hidden";

        return (
          <div key={i} className="flex items-center gap-3">
            <span
              aria-hidden={!onChange}
              data-value={i}
              className="flex h-14 min-w-16 items-center justify-center rounded-control border border-border bg-muted px-3 type-title text-foreground tabular-nums select-none"
            >
              {val}
            </span>
            {i < gapCount &&
              (onChange ? (
                <div
                  data-gap={i}
                  data-state={gapState}
                  className={cn(
                    "rounded-control p-1",
                    gapState === "correct"
                      ? "border-2 border-success bg-success-subtle"
                      : gapState === "wrong"
                        ? "border-2 border-danger bg-danger-subtle"
                        : gapState === "filled"
                          ? "border-2 border-primary bg-card"
                          : "border-2 border-dashed border-foreground bg-card",
                    isActive && "ring-2 ring-primary ring-offset-2 ring-offset-background",
                  )}
                >
                  <ToggleButtonGroup
                    aria-label={`Sign between ${values[i]} and ${values[i + 1]}${gapStatus ? `, ${gapStatus}` : ""}`}
                    orientation="vertical"
                    selectionMode="single"
                    isDisabled={disabled}
                    selectedKeys={gapSign ? [gapSign] : []}
                    onSelectionChange={(keys) => {
                      const [picked] = [...keys];
                      const next = [...currentSigns];
                      next[i] = picked ? (String(picked) as ComparisonSign) : null;
                      onChange(next);
                    }}
                    className="flex flex-col gap-1"
                  >
                    {SIGN_OPTIONS.map((opt) => (
                      <AriaToggleButton
                        key={opt}
                        id={opt}
                        aria-label={SIGN_WORD[opt]}
                        className={cn(
                          "flex h-9 w-10 cursor-pointer items-center justify-center rounded-control border border-input bg-background type-title text-foreground transition-state press select-none",
                          "hover:bg-muted selected:border-foreground selected:bg-muted selected:text-foreground",
                          "disabled:cursor-not-allowed disabled:opacity-50",
                        )}
                      >
                        <span aria-hidden>{opt}</span>
                      </AriaToggleButton>
                    ))}
                  </ToggleButtonGroup>
                </div>
              ) : (
                <span
                  aria-hidden
                  data-gap={i}
                  data-state={gapState}
                  className={cn(
                    "flex h-12 w-12 items-center justify-center rounded-control type-title select-none",
                    gapState === "correct"
                      ? "border-2 border-success bg-success-subtle text-foreground"
                      : gapState === "wrong"
                        ? "border-2 border-danger bg-danger-subtle text-foreground"
                        : gapState === "filled"
                          ? "border-2 border-primary bg-card text-foreground"
                          : "border-2 border-dashed border-foreground bg-card text-muted-foreground",
                    isActive && "ring-2 ring-primary ring-offset-2 ring-offset-background",
                  )}
                >
                  {gapSign ?? "?"}
                </span>
              ))}
          </div>
        );
      })}
    </div>
  );
}
