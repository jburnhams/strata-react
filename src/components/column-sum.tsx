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
const MAX_MULTI_TERM = 9999;

type ColumnSumBaseProps = {
  /** The answer's digits, left to right, one per column (a leading zero is blank, not 0): a digit, or `null` for one still to be found. Omit for no answer row yet. */
  answer?: readonly (number | null)[];
  /** The column being asked about now (0 is the leftmost), drawn with a ring. */
  active?: number;
  /** Optional feedback status per answer column (`"correct"` or `"wrong"`). */
  answerStatuses?: readonly ("correct" | "wrong" | undefined)[];
  /** Carried tens (or hundreds), left to right, one per column; `null` or 0 draws nothing in read-only mode. For addition. */
  carries?: readonly (number | null)[];
  /** Optional feedback status per carry column (`"correct"` or `"wrong"`). */
  carryStatuses?: readonly ("correct" | "wrong" | undefined)[];
  /** The carry column being asked about now (0 is the leftmost), drawn with a ring. */
  activeCarry?: number;
  /** Called when the learner selects an answer cell. Omit for a read-only answer row. */
  onSelectAnswer?: (col: number) => void;
  /** Called when the learner selects a carry cell. Omit for read-only carries. */
  onSelectCarry?: (col: number) => void;
  /** Borrowed columns for a take-away, left to right: the top digit crossed out and the new digit written beside it. `null` draws nothing. */
  borrows?: readonly ({ crossed: number; now: number } | null)[];
  /** Draw the TTh, Th, H, T and O headings (default true). */
  headings?: boolean;
  /** Disable interactive answer and carry buttons (for locked/review states). */
  disabled?: boolean;
  /** What a screen reader hears; by default the sum in words, with blank answer digits as "a missing digit". */
  label?: string;
  className?: string;
};

/** Props of `ColumnSum`: either classic two-number `top`/`bottom` (`0..999`) or multi-term addition `terms` (2 to 4 terms, `0..9999`). */
export type ColumnSumProps = ColumnSumBaseProps &
  (
    | {
        /** The top number, 0 to 999. */
        top: number;
        /** The number added or taken away, 0 to 999. */
        bottom: number;
        /** `+` (default) or `-`. */
        op?: "+" | "-";
        terms?: undefined;
      }
    | {
        /** Two to four non-negative integers (0 to 9999) for multi-term column addition. */
        terms: readonly number[];
        top?: undefined;
        bottom?: undefined;
        op?: "+";
      }
  );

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

/** Multi-term addition in words: "34 plus 28 plus 19", optionally followed by answer digits. */
export function columnSumTermsWords(terms: readonly number[], answer?: readonly (number | null)[]): string {
  const sum = terms.map(words).join(" plus ");
  const first = `${sum[0]!.toUpperCase()}${sum.slice(1)}`;
  if (!answer) return first;
  return `${first}, answer ${answer.map((d) => (d === null ? "a missing digit" : String(d))).join(" ")}`;
}

const HEADS = ["TTh", "Th", "H", "T", "O"] as const;

/** A written addition or subtraction in place-value columns, with carries, borrows and an answer row to fill in. */
export function ColumnSum(props: ColumnSumProps) {
  const {
    op = "+",
    answer,
    active,
    answerStatuses,
    carries,
    carryStatuses,
    activeCarry,
    onSelectAnswer,
    onSelectCarry,
    borrows,
    headings = true,
    disabled = false,
    label,
    className,
  } = props;

  const isMulti = props.terms !== undefined;
  const termList: readonly number[] = isMulti ? props.terms : [props.top, props.bottom];
  if (isMulti) {
    if (termList.length < 2 || termList.length > 4)
      throw new RangeError(`terms must contain 2 to 4 numbers, not ${termList.length}`);
    for (const n of termList)
      if (!Number.isInteger(n) || n < 0 || n > MAX_MULTI_TERM)
        throw new RangeError(`each term must be a whole number from 0 to ${MAX_MULTI_TERM}, not ${n}`);
    if (borrows) throw new RangeError("borrows apply only to two-number subtraction");
  } else {
    for (const [name, n] of [
      ["top", props.top],
      ["bottom", props.bottom],
    ] as const)
      if (!Number.isInteger(n) || n < 0 || n > MAX)
        throw new RangeError(`${name} must be a whole number from 0 to ${MAX}, not ${n}`);
    if (op === "-" && props.bottom > props.top)
      throw new RangeError(`a take-away cannot take ${props.bottom} from ${props.top}`);
  }

  const total = isMulti ? termList.reduce((sum, t) => sum + t, 0) : op === "+" ? props.top + props.bottom : props.top;
  const maxTermLen = Math.max(...termList.map((t) => String(t).length));
  const cols = Math.max(maxTermLen, op === "+" ? String(total).length : 0);

  if (answer && answer.length !== cols) throw new RangeError(`the answer needs ${cols} columns, not ${answer.length}`);
  if (answerStatuses && answerStatuses.length !== cols)
    throw new RangeError(`answerStatuses needs ${cols} entries, not ${answerStatuses.length}`);
  if (active !== undefined && (!Number.isInteger(active) || active < 0 || active >= cols))
    throw new RangeError(`active must be one of the ${cols} columns, not ${active}`);
  if (carries && carries.length !== cols) throw new RangeError(`carries needs ${cols} entries, not ${carries.length}`);
  if (carryStatuses && carryStatuses.length !== cols)
    throw new RangeError(`carryStatuses needs ${cols} entries, not ${carryStatuses.length}`);
  if (activeCarry !== undefined && (!Number.isInteger(activeCarry) || activeCarry < 0 || activeCarry >= cols))
    throw new RangeError(`activeCarry must be one of the ${cols} columns, not ${activeCarry}`);
  if (borrows && borrows.length !== cols) throw new RangeError(`borrows needs ${cols} entries, not ${borrows.length}`);

  const digits = (n: number) => String(n).padStart(cols, " ").split("");
  const heads = HEADS.slice(HEADS.length - cols);
  const showCarries = carries !== undefined || onSelectCarry !== undefined || activeCarry !== undefined;
  const carryRow = Array.from({ length: cols }, (_, i) => carries?.[i] ?? null);
  const interactive = Boolean((onSelectAnswer && answer) || onSelectCarry);
  const cell = "flex h-12 w-12 items-center justify-center tabular-nums type-title";
  const baseLabel = isMulti
    ? columnSumTermsWords(termList, !onSelectAnswer && answer && answerStatuses?.some(Boolean) ? undefined : answer)
    : columnSumWords(
        props.top,
        props.bottom,
        op,
        !onSelectAnswer && answer && answerStatuses?.some(Boolean) ? undefined : answer,
      );
  const readOnlyAnswerNote =
    !onSelectAnswer && answer && answerStatuses?.some(Boolean)
      ? `, answer ${answer
          .map(
            (d, i) =>
              `${d === null ? "a missing digit" : String(d)}${answerStatuses[i] ? `, ${answerStatuses[i]}` : ""}`,
          )
          .join(" ")}`
      : "";
  const readOnlyCarryNote =
    !onSelectCarry && showCarries && carryStatuses?.some(Boolean)
      ? `, carries ${carryRow
          .map((c, i) => (carryStatuses[i] ? `${heads[i]} ${c ?? "blank"} ${carryStatuses[i]}` : null))
          .filter(Boolean)
          .join(", ")}`
      : "";
  const defaultLabel = `${baseLabel}${readOnlyAnswerNote}${readOnlyCarryNote}`;

  return (
    <div
      role={interactive ? "group" : "img"}
      aria-label={label ?? defaultLabel}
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
      {showCarries && (
        <>
          <span aria-hidden />
          {carryRow.map((c, i) => {
            const cStatus = carryStatuses?.[i];
            const cActive = activeCarry === i;
            if (onSelectCarry) {
              const hasCarry = c !== null && c !== undefined;
              const cState =
                cStatus === "correct" ? "correct" : cStatus === "wrong" ? "wrong" : hasCarry ? "filled" : "hidden";
              return (
                <button
                  key={i}
                  type="button"
                  disabled={disabled}
                  data-carry={i}
                  data-state={cState}
                  aria-label={`Carry ${heads[i]}, ${hasCarry ? String(c) : "blank"}${cStatus ? `, ${cStatus}` : ""}`}
                  aria-pressed={cActive}
                  onClick={() => onSelectCarry(i)}
                  className={cn(
                    "mx-auto mb-1 flex h-(--control-h) w-(--control-h) items-center justify-center rounded-control type-caption tabular-nums",
                    cState === "correct"
                      ? "border border-success bg-success-subtle text-foreground"
                      : cState === "wrong"
                        ? "border border-danger bg-danger-subtle text-foreground"
                        : cState === "filled"
                          ? "border border-primary bg-card text-info"
                          : "border border-dashed border-foreground bg-card text-muted-foreground",
                    cActive && "ring-2 ring-primary ring-offset-1 ring-offset-background",
                    !disabled && "press cursor-pointer hover:bg-accent",
                    disabled && "cursor-not-allowed opacity-70",
                  )}
                >
                  {hasCarry ? c : ""}
                </button>
              );
            }
            return (
              <span
                key={i}
                aria-hidden
                data-carry
                className={cn(
                  "type-caption h-5 text-center",
                  cStatus === "correct"
                    ? "rounded-control bg-success-subtle text-success tabular-nums"
                    : cStatus === "wrong"
                      ? "rounded-control bg-danger-subtle text-danger tabular-nums"
                      : "text-info",
                  cActive && "rounded-control ring-2 ring-primary ring-offset-1 ring-offset-background",
                )}
              >
                {c ? c : ""}
              </span>
            );
          })}
        </>
      )}
      {termList.map((term, rowIdx) => {
        const isLast = rowIdx === termList.length - 1;
        const rowDigits = digits(term);
        return (
          <div key={rowIdx} className="contents">
            <span aria-hidden className={cn(cell, "justify-end text-muted-foreground")}>
              {isLast ? (op === "+" ? "+" : "−") : ""}
            </span>
            {rowDigits.map((d, i) => {
              const bw = rowIdx === 0 ? borrows?.[i] : null;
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
          </div>
        );
      })}
      <span aria-hidden className="col-span-full h-0.5 bg-foreground" />
      {answer && (
        <>
          <span aria-hidden />
          {answer.map((d, i) => {
            const aStatus = answerStatuses?.[i];
            const isLeadingZero = d !== null && i < cols - 1 && answer.slice(0, i + 1).every((x) => x === 0);
            const shown = d === null || (!onSelectAnswer && isLeadingZero) ? "" : d;
            const aState =
              aStatus === "correct" ? "correct" : aStatus === "wrong" ? "wrong" : d !== null ? "filled" : "hidden";
            const cellClasses = cn(
              cell,
              "rounded-control",
              (onSelectAnswer || answerStatuses) && "mt-1.5",
              aState === "correct"
                ? "border-2 border-success bg-success-subtle text-foreground"
                : aState === "wrong"
                  ? "border-2 border-danger bg-danger-subtle text-foreground"
                  : d === null
                    ? "border-2 border-dashed border-foreground"
                    : undefined,
              i === active && "ring-4 ring-primary",
              onSelectAnswer && !disabled && "press cursor-pointer hover:bg-accent",
              onSelectAnswer && disabled && "cursor-not-allowed opacity-70",
            );
            if (onSelectAnswer) {
              return (
                <button
                  key={i}
                  type="button"
                  disabled={disabled}
                  data-answer={i}
                  data-state={aState}
                  aria-label={`Answer ${heads[i]}, ${d === null ? "blank" : String(d)}${aStatus ? `, ${aStatus}` : ""}`}
                  aria-pressed={i === active}
                  onClick={() => onSelectAnswer(i)}
                  className={cellClasses}
                >
                  {shown}
                </button>
              );
            }
            return (
              <span key={i} aria-hidden data-answer={i} data-state={aState} className={cellClasses}>
                {shown}
              </span>
            );
          })}
        </>
      )}
    </div>
  );
}
