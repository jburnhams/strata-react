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
  /** What a screen reader hears; by default the bar in words, a hidden number as "a missing number". */
  label?: string;
  className?: string;
};

function say(n: number | null): string {
  return n === null ? "a missing number" : (numberWord(n) ?? String(n));
}

/** The bar in words: "Ten, made of seven and a missing number". */
export function barModelWords(whole: number | null, parts: readonly (number | null)[]): string {
  const w = say(whole);
  return `${w[0]!.toUpperCase()}${w.slice(1)}, made of ${parts.map(say).join(" and ")}`;
}

/** A whole as one bar over its parts, widths in proportion, with one number hidden and the relational equals under it. */
export function BarModel({ whole, parts, equation = true, label, className }: BarModelProps) {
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
  const box =
    "flex h-12 min-w-12 items-center justify-center rounded-control border-2 border-dashed border-foreground bg-card px-2 type-title";
  return (
    <div
      role="img"
      aria-label={label ?? barModelWords(whole, parts)}
      className={cn("flex w-full flex-col gap-2", className)}
    >
      <div aria-hidden className="flex items-center justify-center">
        {whole === null ? (
          <span data-hidden className={box}>
            ?
          </span>
        ) : (
          <span className="type-title tabular-nums">{whole}</span>
        )}
      </div>
      <div aria-hidden data-whole className="flex h-12 w-full overflow-hidden rounded-control bg-muted">
        {parts.map((p, i) =>
          p === null ? (
            <span
              key={i}
              data-hidden
              style={{ width: `${share(i)}%` }}
              className="flex items-center justify-center border-2 border-dashed border-foreground bg-card type-title"
            >
              ?
            </span>
          ) : (
            <span
              key={i}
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
              {p === null ? <span className={box}>?</span> : <span>{p}</span>}
            </span>
          ))}
          <span>=</span>
          {whole === null ? <span className={box}>?</span> : <span>{whole}</span>}
        </div>
      )}
    </div>
  );
}
