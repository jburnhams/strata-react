import { cn } from "../lib/utils";
import { numberWord } from "../lib/number-words";

// A written sum in columns (issue #509): the layout a child uses for addition and subtraction within 100 and 1000, with
// the carried ten drawn small above the next column and, for a take-away, the borrowed ten crossed and re-written. It
// draws; it does not mark. The app (and strata-python's `exercises`, for a check) owns the answer. Shaped that way
// because:
// - Digits sit in place-value columns headed H, T and O (hundreds, tens, ones), right-aligned, so units line up under
//   units: lining up is what the written method is for, and a layout that lets numbers drift left is the commonest
//   error it is meant to prevent. The headings can be turned off (`headings={false}`) once a learner no longer needs them.
// - The answer is a row of cells, each a digit or `null` for one still to be found, and `active` marks the cell being
//   asked about, so a round fills one cell at a time from the right (ones first, as the method goes), with the app's own
//   digit pad. A cell is never an input here: the app decides how a digit arrives.
// - Carries sit in a row above the top number, right to left, small and in the `info` role; a borrow is `crossed`, the
//   digit it replaces drawn with a line through it, and the ten put beside it. Both are the app's data (`carries`,
//   `borrows`), so a worked example and a blank to fill are the same component.
// - Named in words ("47 plus 25", with the answer's blanks said as "a missing digit"), `label` where
//   the sum is the question.

const MAX = 999;

/** Props of `ColumnSum`. */
export type ColumnSumProps = {
  /** The top number, 0 to 999. */
  top: number;
  /** The number added or taken away, 0 to 999. */
  bottom: number;
  /** `+` (default) or `-`. */
  op?: "+" | "-";
  /** The answer's digits, left to right, one per column (a leading zero is blank, not 0): a digit, or `null` for one still to be found. Omit for no answer row yet. */
  answer?: readonly (number | null)[];
  /** The column being asked about now (0 is the leftmost), drawn with a ring. */
  active?: number;
  /** Carried tens (or hundreds), left to right, one per column; `null` or 0 draws nothing. For addition. */
  carries?: readonly (number | null)[];
  /** Borrowed columns for a take-away, left to right: the top digit crossed out and the new digit written beside it. `null` draws nothing. */
  borrows?: readonly ({ crossed: number; now: number } | null)[];
  /** Draw the H, T and O headings (default true). */
  headings?: boolean;
  /** What a screen reader hears; by default the sum in words, with blank answer digits as "a missing digit". */
  label?: string;
  className?: string;
};

function words(n: number): string {
  return numberWord(n) ?? String(n);
}

/** The sum in words: "47 plus 25". With an answer, "... equals" and its digits, a blank as "a missing digit". */
export function columnSumWords(
  top: number,
  bottom: number,
  op: "+" | "-" = "+",
  answer?: readonly (number | null)[],
): string {
  const sum = `${words(top)} ${op === "+" ? "plus" : "minus"} ${words(bottom)}`;
  const first = `${sum[0]!.toUpperCase()}${sum.slice(1)}`;
  if (!answer) return first;
  return `${first}, answer ${answer.map((d) => (d === null ? "a missing digit" : String(d))).join(" ")}`;
}

const HEADS = ["Th", "H", "T", "O"] as const;

/** A written addition or subtraction in place-value columns, with carries, borrows and an answer row to fill in. */
export function ColumnSum({
  top,
  bottom,
  op = "+",
  answer,
  active,
  carries,
  borrows,
  headings = true,
  label,
  className,
}: ColumnSumProps) {
  for (const [name, n] of [
    ["top", top],
    ["bottom", bottom],
  ] as const)
    if (!Number.isInteger(n) || n < 0 || n > MAX)
      throw new RangeError(`${name} must be a whole number from 0 to ${MAX}, not ${n}`);
  if (op === "-" && bottom > top) throw new RangeError(`a take-away cannot take ${bottom} from ${top}`);
  const cols = Math.max(
    String(top).length,
    String(bottom).length,
    op === "+" && String(top + bottom).length > Math.max(String(top).length, String(bottom).length)
      ? String(top + bottom).length
      : 0,
  );
  if (answer && answer.length !== cols) throw new RangeError(`the answer needs ${cols} columns, not ${answer.length}`);
  if (active !== undefined && (!Number.isInteger(active) || active < 0 || active >= cols))
    throw new RangeError(`active must be one of the ${cols} columns, not ${active}`);
  if (carries && carries.length !== cols) throw new RangeError(`carries needs ${cols} entries, not ${carries.length}`);
  if (borrows && borrows.length !== cols) throw new RangeError(`borrows needs ${cols} entries, not ${borrows.length}`);
  const digits = (n: number) => String(n).padStart(cols, " ").split("");
  const t = digits(top);
  const b = digits(bottom);
  const heads = HEADS.slice(HEADS.length - cols);
  const cell = "flex h-12 w-12 items-center justify-center tabular-nums type-title";
  return (
    <div
      role="img"
      aria-label={label ?? columnSumWords(top, bottom, op, answer)}
      className={cn("inline-grid w-fit gap-x-1", className)}
      style={{ gridTemplateColumns: `2rem repeat(${cols}, 3rem)` }}
    >
      {headings && (
        <>
          <span aria-hidden />
          {heads.map((h) => (
            <span key={h} aria-hidden className="type-caption text-center text-muted-foreground">
              {h}
            </span>
          ))}
        </>
      )}
      {carries && (
        <>
          <span aria-hidden />
          {carries.map((c, i) => (
            <span key={i} aria-hidden data-carry className="type-caption h-5 text-center text-info">
              {c ? c : ""}
            </span>
          ))}
        </>
      )}
      <span aria-hidden className={cn(cell, "justify-end")} />
      {t.map((d, i) => {
        const bw = borrows?.[i];
        return (
          <span key={i} aria-hidden className={cell}>
            {bw ? (
              <span className="relative flex items-center gap-1">
                <span data-crossed className="text-muted-foreground line-through">
                  {bw.crossed}
                </span>
                <span data-borrowed className="type-caption text-info">
                  {bw.now}
                </span>
              </span>
            ) : (
              d
            )}
          </span>
        );
      })}
      <span aria-hidden className={cn(cell, "justify-end text-muted-foreground")}>
        {op === "+" ? "+" : "−"}
      </span>
      {b.map((d, i) => (
        <span key={i} aria-hidden className={cell}>
          {d}
        </span>
      ))}
      <span aria-hidden className="col-span-full h-0.5 bg-foreground" />
      {answer && (
        <>
          <span aria-hidden />
          {answer.map((d, i) => (
            <span
              key={i}
              aria-hidden
              data-answer={i}
              className={cn(
                cell,
                "rounded-control",
                d === null && "border-2 border-dashed border-foreground",
                i === active && "ring-4 ring-primary",
              )}
            >
              {d === null || (i < cols - 1 && answer.slice(0, i + 1).every((x) => x === 0)) ? "" : d}
            </span>
          ))}
        </>
      )}
    </div>
  );
}
