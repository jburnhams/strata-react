import { cn } from "../lib/utils";
import { numberWord } from "../lib/number-words";

// A bar model for a missing part (issue #509): the whole as one long bar and its parts as pieces of it, the picture
// of "7 + ? = 10" that comes before algebra. Learning-research's `bar_model_missing_part` asks a learner to show a
// missing-part problem as a bar and to read "equals" as "is the same as". Shaped that way because:
// - Part widths are proportional to their values, so a bigger part is a longer piece and the missing one is the rest
//   (the whole minus the parts there). That is the picture: the empty piece is exactly what fills the bar, and a child
//   can see by length alone whether a guess is too big.
// - The whole is a bar above, with its number over it; `null` hides it as `NumberBond` does, for a bar where the parts
//   are known and the whole is the question. Both parts and the whole cannot all be hidden, and one of the parts at
//   most: a bar with two unknowns has no one answer.
// - The relational equals is drawn as a line of its own under the bar ("7 + ? = 10"), with the same box for the hidden
//   number, so "equals" reads as both sides being the same length, not as "the answer comes next".
// - Colours are theme roles: the known parts `primary`, the missing piece the card colour with a dashed border (as a
//   hidden `NumberBond` part), the whole's bar the muted surface.

const MAX = 100;

/** Props of `BarModel`. */
export type BarModelProps = {
  /** The whole, 0 to 100, or `null` to hide it (then every part must be known). */
  whole: number | null;
  /** The parts, left to right, each 0 to 100; `null` hides one (at most one, and not with a hidden whole). */
  parts: readonly (number | null)[];
  /** Draw the line "7 + ? = 10" under the bar (default true). */
  equation?: boolean;
  /** Optional learner-entered value displayed in the hidden slot instead of "?". */
  value?: number | null;
  /** Optional feedback status for the hidden slot. */
  status?: "correct" | "wrong";
  /** Highlights the hidden slot as active (e.g. awaiting keypad input). */
  active?: boolean;
  /** Called when the learner selects the hidden slot. Omit for a read-only diagram. */
  onSelectMissing?: () => void;
  /** Disable the interactive missing-slot button (for locked/review states). */
  disabled?: boolean;
  /** What a screen reader hears; by default the bar in words, a hidden number as "a missing number". */
  label?: string;
  className?: string;
};

function say(n: number | null): string {
  return n === null ? "a missing number" : (numberWord(n) ?? String(n));
}

/** The bar in words: "Ten, made of seven and a missing number". */
export function barModelWords(
  whole: number | null,
  parts: readonly (number | null)[],
  value?: number | null,
  status?: "correct" | "wrong",
): string {
  const describe = (n: number | null) => {
    if (n !== null) return say(n);
    const text = value === null || value === undefined ? "a missing number" : say(value);
    return `${text}${status ? `, ${status}` : ""}`;
  };
  const w = describe(whole);
  return `${w[0]!.toUpperCase()}${w.slice(1)}, made of ${parts.map(describe).join(" and ")}`;
}

/** A whole as one bar over its parts, widths in proportion, with one number hidden and the relational equals under it. */
export function BarModel({
  whole,
  parts,
  equation = true,
  value = null,
  status,
  active = false,
  onSelectMissing,
  disabled = false,
  label,
  className,
}: BarModelProps) {
  if (parts.length < 2) throw new RangeError("a bar model needs at least two parts");
  for (const n of [whole, ...parts])
    if (n !== null && (!Number.isInteger(n) || n < 0 || n > MAX))
      throw new RangeError(`a number must be a whole number from 0 to ${MAX}, not ${n}`);
  const hiddenParts = parts.filter((p) => p === null).length;
  if (hiddenParts > 1 || (whole === null && hiddenParts > 0))
    throw new RangeError("a bar model can hide one number only");
  const known = parts.reduce<number>((sum, p) => sum + (p ?? 0), 0);
  const total = whole ?? known;
  if (whole !== null && hiddenParts === 0 && known !== whole)
    throw new RangeError(`the parts must add up to ${whole}, not ${known}`);
  if (whole !== null && known > whole) throw new RangeError(`the parts add up to ${known}, more than ${whole}`);
  const missing = whole !== null && hiddenParts === 1 ? whole - known : 0;
  const share = (i: number) => {
    const v = parts[i] ?? missing;
    return total === 0 ? 100 / parts.length : (v / total) * 100;
  };
  const hasValue = value !== null && value !== undefined;
  const shownMissing = hasValue ? String(value) : "?";
  const missingState = status === "correct" ? "correct" : status === "wrong" ? "wrong" : hasValue ? "filled" : "hidden";
  const missingTone =
    missingState === "correct"
      ? "border-2 border-success bg-success-subtle text-foreground"
      : missingState === "wrong"
        ? "border-2 border-danger bg-danger-subtle text-foreground"
        : missingState === "filled"
          ? "border-2 border-primary bg-card text-foreground"
          : "border-2 border-dashed border-foreground bg-card";
  const hasHidden = whole === null || hiddenParts === 1;
  const box = cn(
    "flex h-12 min-w-12 items-center justify-center rounded-control px-2 type-title tabular-nums",
    missingTone,
  );
  const activeClass = active ? "ring-2 ring-primary ring-offset-2 ring-offset-background" : undefined;
  const interactiveClasses = cn(
    activeClass,
    onSelectMissing && !disabled && "press cursor-pointer hover:bg-accent",
    onSelectMissing && disabled && "cursor-not-allowed opacity-70",
  );
  const missingLabel = `${whole === null ? "Missing whole" : "Missing part"}, ${hasValue ? say(value) : "blank"}${status ? `, ${status}` : ""}`;
  return (
    <div
      role={onSelectMissing && hasHidden ? "group" : "img"}
      aria-label={label ?? barModelWords(whole, parts, value, status)}
      className={cn("flex w-full flex-col gap-2", className)}
    >
      <div aria-hidden={!onSelectMissing || whole !== null} className="flex items-center justify-center">
        {whole === null ? (
          onSelectMissing ? (
            <button
              type="button"
              disabled={disabled}
              data-hidden
              data-state={missingState}
              aria-label={missingLabel}
              aria-pressed={active}
              onClick={onSelectMissing}
              className={cn(box, interactiveClasses)}
            >
              {shownMissing}
            </button>
          ) : (
            <span data-hidden data-state={missingState} className={cn(box, activeClass)}>
              {shownMissing}
            </span>
          )
        ) : (
          <span className="type-title tabular-nums">{whole}</span>
        )}
      </div>
      <div
        aria-hidden={!onSelectMissing || hiddenParts === 0}
        data-whole
        className="flex h-12 w-full overflow-hidden rounded-control bg-muted"
      >
        {parts.map((p, i) =>
          p === null ? (
            onSelectMissing ? (
              <button
                key={i}
                type="button"
                disabled={disabled}
                data-hidden
                data-state={missingState}
                aria-label={missingLabel}
                aria-pressed={active}
                onClick={onSelectMissing}
                style={{ width: `${share(i)}%` }}
                className={cn(
                  "flex items-center justify-center type-title tabular-nums",
                  missingTone,
                  interactiveClasses,
                )}
              >
                {shownMissing}
              </button>
            ) : (
              <span
                key={i}
                data-hidden
                data-state={missingState}
                style={{ width: `${share(i)}%` }}
                className={cn("flex items-center justify-center type-title tabular-nums", missingTone, activeClass)}
              >
                {shownMissing}
              </span>
            )
          ) : (
            <span
              key={i}
              aria-hidden={Boolean(onSelectMissing) || undefined}
              style={{ width: `${share(i)}%` }}
              className="flex items-center justify-center border-r-2 border-background bg-primary type-title text-primary-foreground tabular-nums last:border-r-0"
            >
              {p}
            </span>
          ),
        )}
      </div>
      {equation && (
        <div
          aria-hidden
          data-equation
          className="type-title flex flex-wrap items-center justify-center gap-2 tabular-nums"
        >
          {parts.map((p, i) => (
            <span key={i} className="flex items-center gap-2">
              {i > 0 && <span>+</span>}
              {p === null ? (
                <span data-state={missingState} className={box}>
                  {shownMissing}
                </span>
              ) : (
                <span>{p}</span>
              )}
            </span>
          ))}
          <span>=</span>
          {whole === null ? (
            <span data-state={missingState} className={box}>
              {shownMissing}
            </span>
          ) : (
            <span>{whole}</span>
          )}
        </div>
      )}
    </div>
  );
}
