import * as React from "react";
import { ArrowRight, Check, RotateCcw, RotateCw } from "lucide-react";
import { Button as AriaButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { isUnjudged } from "../lib/verdict";
import { Button } from "./button";
import type { ListBoardProps } from "./list-parts";
import { DigitBox, useBoardValue } from "./rule-parts";

// The boards of five `strata_python.maths` kinds that had none, so an app could only show their heading and a text box:
// branching_arrows, number_grid, classification, prime_list and fold_lines. The server marks; these draw what the
// stimulus carries and send what its `check()` reads.
//
// - A missing number is a blank box, never 0, and Check is off until every box is filled.
// - A number is put in a group by pressing the group's name beside it, so nothing has to be dragged.
// - A fold line is set by pressing the shape where the line should go, or turned with two buttons for a keyboard. It
//   snaps to one list of directions for every shape, so the snapping does not give the answer away.
// - A wrong verdict does not lock the board: there may be another try.

/** `strata.maths.branching_arrows@1`. */
export type BranchingArrowsStimulus = {
  kind: "branching_arrows";
  start: number;
  branches: readonly { op: "+" | "-" | "*" | "/"; operand: number; result: number | null }[];
  hidden_indices: readonly number[];
};
/** `strata.maths.number_grid@1`: rows of a counting grid, null where a number is missing. */
export type NumberGridStimulus = {
  kind: "number_grid";
  rows: readonly (readonly (number | null)[])[];
  hidden: readonly number[];
  step: number;
};
/** The missing numbers, in reading order. */
export type MissingNumbersResponse = { values: (number | null)[] };

/** `strata.maths.classification@1`. */
export type ClassificationStimulus = {
  kind: "classification";
  values: readonly number[];
  matching_label: string;
  complement_label: string;
};
export type ClassificationResponse = { matching: number[]; complement: number[] };

/** `strata.maths.prime_list@1`. */
export type PrimeListStimulus = { kind: "prime_list"; first: number; last: number };
export type PrimeListResponse = { values: number[] };

/** `strata.maths.factor_list@1`. */
export type FactorListStimulus = { kind: "factor_list"; number: number };
export type FactorListResponse = { values: number[] };

/** `strata.maths.missing_digit@1`: a column addition, null where a digit is missing. */
export type MissingDigitStimulus = {
  kind: "missing_digit";
  addends: readonly (readonly (number | null)[])[];
  total: readonly (number | null)[];
  use_all_digits?: boolean;
};
/** The missing digits in reading order: the addends' rows, then the total. */
export type MissingDigitResponse = { values: (number | null)[] };

/** `strata.maths.fold_lines@1`. */
export type FoldLinesStimulus = {
  kind: "fold_lines";
  shape: "square" | "equilateral-triangle" | "five-petal-flower" | "non-square-rectangle";
  copies: number;
  require_halves_colours: boolean;
};
/** One line for each copy, in degrees clockwise from vertical; null is a copy with no line yet. */
export type FoldLinesResponse = { folds: ({ angle: number; colours: ["red", "blue"] } | null)[] };

const off = (p: { disabled?: boolean; verdict?: ListBoardProps<unknown, unknown>["verdict"] }) =>
  Boolean(p.disabled || p.verdict?.correct || isUnjudged(p.verdict ?? null));

function Frame(p: {
  label: string;
  className?: string;
  ready: boolean;
  onCheck?: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      role="group"
      aria-label={p.label}
      className={cn("mx-auto flex w-full max-w-2xl flex-col items-center gap-4", p.className)}
    >
      {p.children}
      {p.onCheck && (
        <Button variant="default" size="lg" disabled={!p.ready} onPress={p.onCheck}>
          <Check aria-hidden />
          Check
        </Button>
      )}
    </div>
  );
}

const SIGN = { "+": "+", "-": "−", "*": "×", "/": "÷" } as const;
const WORDS = { "+": "add", "-": "take away", "*": "times", "/": "divided by" } as const;
const NUMBER = "grid min-h-(--control-h-touch) min-w-16 place-items-center type-title tabular-nums";

/** One start number with an arrow for each operation; fill in where the hidden arrows end. */
export function BranchingArrowsBoard(props: ListBoardProps<BranchingArrowsStimulus, MissingNumbersResponse>) {
  const { stimulus: s, onSubmit, label, className } = props;
  const [response, set] = useBoardValue<MissingNumbersResponse>(
    props.value,
    () => ({ values: s.hidden_indices.map(() => null) }),
    props.onChange,
  );
  const locked = off(props);
  return (
    <Frame
      label={label ?? `Arrows from ${s.start}`}
      className={className}
      ready={!locked && response.values.every((v) => v !== null)}
      onCheck={onSubmit && (() => onSubmit(response))}
    >
      <div className="flex items-center gap-4">
        <span className={cn(NUMBER, "rounded-pill border-2 border-primary px-4")}>{s.start}</span>
        <ul className="grid gap-2">
          {s.branches.map((b, i) => {
            const at = s.hidden_indices.indexOf(i);
            return (
              <li key={i} className="flex items-center gap-2">
                <span className="min-w-20 text-center type-heading tabular-nums">
                  {SIGN[b.op]} {b.operand}
                </span>
                <ArrowRight aria-hidden className="size-5" />
                {at < 0 ? (
                  <span className={NUMBER}>{b.result}</span>
                ) : (
                  <DigitBox
                    label={`${s.start} ${WORDS[b.op]} ${b.operand}`}
                    value={response.values[at]}
                    disabled={locked}
                    onValue={(v) => set({ values: response.values.map((old, k) => (k === at ? v : old)) })}
                  />
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </Frame>
  );
}

/** A counting grid with gaps to fill. */
export function NumberGridBoard(props: ListBoardProps<NumberGridStimulus, MissingNumbersResponse>) {
  const { stimulus: s, onSubmit, label, className } = props;
  const cells = s.rows.flat();
  const gaps = cells.flatMap((v, i) => (v === null ? [i] : []));
  const [response, set] = useBoardValue<MissingNumbersResponse>(
    props.value,
    () => ({ values: gaps.map(() => null) }),
    props.onChange,
  );
  const locked = off(props);
  const columns = s.rows[0]?.length ?? 0;
  return (
    <Frame
      label={label ?? "Number grid"}
      className={className}
      ready={!locked && response.values.every((v) => v !== null)}
      onCheck={onSubmit && (() => onSubmit(response))}
    >
      <table className="border-collapse">
        <tbody>
          {s.rows.map((row, r) => (
            <tr key={r}>
              {row.map((v, c) => {
                const at = gaps.indexOf(r * columns + c);
                return (
                  <td key={c} className="border border-border p-1 text-center">
                    {at < 0 ? (
                      <span className={NUMBER}>{v}</span>
                    ) : (
                      <DigitBox
                        label={`Row ${r + 1}, column ${c + 1}`}
                        value={response.values[at]}
                        disabled={locked}
                        onValue={(next) => set({ values: response.values.map((old, k) => (k === at ? next : old)) })}
                      />
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </Frame>
  );
}

const PICK =
  "press min-h-(--control-h-touch) min-w-(--control-h-touch) cursor-pointer rounded-control border border-border bg-card px-3 type-label disabled:cursor-default";
const PICKED = "border-2 border-primary bg-info-subtle";

/** Numbers to sort into two named groups. */
export function ClassificationBoard(props: ListBoardProps<ClassificationStimulus, ClassificationResponse>) {
  const { stimulus: s, onSubmit, label, className } = props;
  const [response, set] = useBoardValue<ClassificationResponse>(
    props.value,
    () => ({ matching: [], complement: [] }),
    props.onChange,
  );
  const locked = off(props);
  const groups = [
    ["matching", s.matching_label],
    ["complement", s.complement_label],
  ] as const;
  const put = (v: number, into: "matching" | "complement") => {
    const without = (list: readonly number[]) => list.filter((n) => n !== v);
    set({
      matching: into === "matching" ? [...without(response.matching), v] : without(response.matching),
      complement: into === "complement" ? [...without(response.complement), v] : without(response.complement),
    });
  };
  return (
    <Frame
      label={label ?? `Sort into ${s.matching_label} and ${s.complement_label}`}
      className={className}
      ready={!locked && response.matching.length + response.complement.length === s.values.length}
      onCheck={onSubmit && (() => onSubmit(response))}
    >
      {s.values.map((v) => (
        <div key={v} role="group" aria-label={String(v)} className="flex flex-wrap items-center justify-center gap-2">
          <span className={NUMBER}>{v}</span>
          {groups.map(([key, name]) => (
            <AriaButton
              key={key}
              aria-pressed={response[key].includes(v)}
              isDisabled={locked}
              onPress={() => put(v, key)}
              className={cn(PICK, response[key].includes(v) && PICKED)}
            >
              {name}
            </AriaButton>
          ))}
        </div>
      ))}
    </Frame>
  );
}

/** Every number of a range; press the prime ones. */
export function PrimeListBoard(props: ListBoardProps<PrimeListStimulus, PrimeListResponse>) {
  const { stimulus: s, onSubmit, label, className } = props;
  const [response, set] = useBoardValue<PrimeListResponse>(props.value, () => ({ values: [] }), props.onChange);
  const locked = off(props);
  const all = Array.from({ length: s.last - s.first + 1 }, (_, i) => s.first + i);
  return (
    <Frame
      label={label ?? `Primes from ${s.first} to ${s.last}`}
      className={className}
      ready={!locked && response.values.length > 0}
      onCheck={onSubmit && (() => onSubmit(response))}
    >
      <div className="flex flex-wrap justify-center gap-2">
        {all.map((n) => {
          const on = response.values.includes(n);
          return (
            <AriaButton
              key={n}
              aria-pressed={on}
              isDisabled={locked}
              onPress={() =>
                set({
                  values: on ? response.values.filter((v) => v !== n) : [...response.values, n].sort((a, b) => a - b),
                })
              }
              className={cn(PICK, "min-w-16 tabular-nums", on && PICKED)}
            >
              {n}
            </AriaButton>
          );
        })}
      </div>
    </Frame>
  );
}

/** Every factor of a number, typed one at a time; pressing one in the list takes it out. */
export function FactorListBoard(props: ListBoardProps<FactorListStimulus, FactorListResponse>) {
  const { stimulus: s, onSubmit, label, className } = props;
  const [response, set] = useBoardValue<FactorListResponse>(props.value, () => ({ values: [] }), props.onChange);
  const [typed, type] = React.useState<number | null>(null);
  const locked = off(props);
  // A number still in the box counts too: Check must not drop it.
  const all =
    typed === null || response.values.includes(typed)
      ? response.values
      : [...response.values, typed].sort((a, b) => a - b);
  const add = () => {
    if (typed === null || locked) return;
    set({ values: all });
    type(null);
  };
  return (
    <Frame
      label={label ?? `Factors of ${s.number}`}
      className={className}
      ready={!locked && all.length > 0}
      onCheck={
        onSubmit &&
        (() => {
          add();
          onSubmit({ values: all });
        })
      }
    >
      <p className="type-title tabular-nums">Factors of {s.number}</p>
      <ul className="flex flex-wrap justify-center gap-2" aria-label="Your factors">
        {response.values.map((n) => (
          <li key={n}>
            <AriaButton
              aria-label={`Take out ${n}`}
              isDisabled={locked}
              onPress={() => set({ values: response.values.filter((v) => v !== n) })}
              className={cn(PICK, PICKED, "min-w-16 tabular-nums")}
            >
              {n}
            </AriaButton>
          </li>
        ))}
      </ul>
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <DigitBox label="A factor" value={typed} disabled={locked} onValue={type} className="w-24" />
        <Button type="submit" variant="outline" disabled={locked || typed === null}>
          Add
        </Button>
      </form>
    </Frame>
  );
}

/** A column addition with a box for each hidden digit. */
export function MissingDigitBoard(props: ListBoardProps<MissingDigitStimulus, MissingDigitResponse>) {
  // Another puzzle starts again, with its own number of boxes.
  return <MissingDigits key={JSON.stringify(props.stimulus)} {...props} />;
}

function MissingDigits(props: ListBoardProps<MissingDigitStimulus, MissingDigitResponse>) {
  const { stimulus: s, onSubmit, label, className } = props;
  const rows = [...s.addends, s.total];
  const holes = rows.flatMap((row, r) => row.flatMap((d, c) => (d === null ? [`${r}:${c}`] : [])));
  const [response, set] = useBoardValue<MissingDigitResponse>(
    props.value,
    () => ({ values: holes.map(() => null) }),
    props.onChange,
  );
  const locked = off(props);
  // A draft with too few or too many digits is read against this puzzle's boxes.
  const values = holes.map((_, i) => response.values[i] ?? null);
  const places = ["ones", "tens", "hundreds", "thousands", "ten thousands"];
  return (
    <Frame
      label={label ?? "Column addition with missing digits"}
      className={className}
      ready={!locked && values.every((v) => v !== null)}
      onCheck={onSubmit && (() => onSubmit({ values }))}
    >
      <div className="grid gap-2">
        {rows.map((row, r) => (
          <div
            key={r}
            className={cn("flex items-center gap-2", r === rows.length - 1 && "border-t-2 border-foreground pt-2")}
          >
            <span aria-hidden className="w-8 text-center type-title">
              {r === rows.length - 2 ? "+" : ""}
            </span>
            {row.map((d, c) => {
              const at = holes.indexOf(`${r}:${c}`);
              const line = r === rows.length - 1 ? "total" : `number ${r + 1}`;
              // The all-digits puzzle pads each addend with a 0, which is not one of its digits.
              if (s.use_all_digits && c === 0 && d === 0) return <span key={c} aria-hidden className="w-14" />;
              return d === null ? (
                <DigitBox
                  key={c}
                  single
                  label={`${places[row.length - 1 - c]} of ${line}`}
                  value={values[at]}
                  disabled={locked}
                  onValue={(v) => set({ values: values.map((old, k) => (k === at ? v : old)) })}
                  className="w-14 text-center"
                />
              ) : (
                <span key={c} className="grid w-14 place-items-center type-title tabular-nums">
                  {d}
                </span>
              );
            })}
          </div>
        ))}
      </div>
    </Frame>
  );
}

// The directions a fold line can take, degrees clockwise from vertical: every shape's axes and some that are none.
const ANGLES = [0, 18, 30, 36, 45, 60, 72, 90, 108, 120, 135, 144, 150, 162] as const;

/** The nearest direction a line can take to the point (dx, dy) from the centre, y growing downwards. */
export function foldAngleAt(dx: number, dy: number): number {
  const at = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 180;
  const gap = (a: number) => Math.min(Math.abs(a - at), 180 - Math.abs(a - at));
  return ANGLES.reduce<number>((best, a) => (gap(a) < gap(best) ? a : best), ANGLES[0]);
}

const polar = (degrees: number, r: number) =>
  `${(r * Math.sin((degrees * Math.PI) / 180)).toFixed(1)},${(-r * Math.cos((degrees * Math.PI) / 180)).toFixed(1)}`;

const OUTLINES: Record<FoldLinesStimulus["shape"], string> = {
  square: "M-32,-32H32V32H-32Z",
  "non-square-rectangle": "M-42,-24H42V24H-42Z",
  "equilateral-triangle": `M${polar(0, 42)}L${polar(120, 42)}L${polar(240, 42)}Z`,
  "five-petal-flower": `M${polar(-36, 16)}${[0, 72, 144, 216, 288]
    .map((a) => `C${polar(a - 30, 52)} ${polar(a + 30, 52)} ${polar(a + 36, 16)}`)
    .join("")}Z`,
};

/** A copy of one shape for each line of symmetry; give every copy a different line. */
export function FoldLinesBoard(props: ListBoardProps<FoldLinesStimulus, FoldLinesResponse>) {
  const { stimulus: s, onSubmit, label, className } = props;
  const [response, set] = useBoardValue<FoldLinesResponse>(
    props.value,
    () => ({ folds: Array.from({ length: s.copies }, () => null) }),
    props.onChange,
  );
  const locked = off(props);
  const id = React.useId();
  const name = s.shape.replaceAll("-", " ");
  const draw = (i: number, angle: number) =>
    set({ folds: response.folds.map((f, k) => (k === i ? { angle, colours: ["red", "blue"] } : f)) });
  const turn = (i: number, by: 1 | -1) => {
    const now = response.folds[i]?.angle;
    const at = now === undefined ? (by > 0 ? -1 : 0) : ANGLES.indexOf(now as (typeof ANGLES)[number]);
    draw(i, ANGLES[(at + by + ANGLES.length) % ANGLES.length]!);
  };
  return (
    <Frame
      label={label ?? `Lines of symmetry of the ${name}`}
      className={className}
      ready={!locked && response.folds.every((f) => f !== null)}
      onCheck={onSubmit && (() => onSubmit(response))}
    >
      {!locked && (
        <p className="mb-2 text-center text-sm text-muted-foreground">
          Press a shape to draw a line on it.
          {s.require_halves_colours && " Its two halves are then coloured."}
        </p>
      )}
      <div className="flex flex-wrap justify-center gap-3">
        {response.folds.map((fold, i) => (
          <div key={i} className="grid justify-items-center gap-2 rounded-control border border-border p-2">
            <svg
              viewBox="-50 -50 100 100"
              role="img"
              aria-label={
                fold ? `Copy ${i + 1}, ${name}, line at ${fold.angle} degrees` : `Copy ${i + 1}, ${name}, no line`
              }
              className={cn("size-40 touch-manipulation", !locked && "cursor-pointer")}
              onClick={(e) => {
                if (locked) return;
                const box = e.currentTarget.getBoundingClientRect();
                draw(i, foldAngleAt(e.clientX - box.left - box.width / 2, e.clientY - box.top - box.height / 2));
              }}
            >
              <clipPath id={`${id}-${i}`}>
                <path d={OUTLINES[s.shape]} />
              </clipPath>
              <path d={OUTLINES[s.shape]} className="fill-card" />
              {fold && (
                <g clipPath={`url(#${id}-${i})`}>
                  {s.require_halves_colours && (
                    <g transform={`rotate(${fold.angle})`}>
                      <rect x={-60} y={-60} width={60} height={120} className="fill-danger-subtle" />
                      <rect x={0} y={-60} width={60} height={120} className="fill-info-subtle" />
                    </g>
                  )}
                </g>
              )}
              <path d={OUTLINES[s.shape]} className="fill-none stroke-foreground" strokeWidth={1.5} />
              {fold && (
                <line
                  x1={0}
                  y1={-48}
                  x2={0}
                  y2={48}
                  transform={`rotate(${fold.angle})`}
                  className="stroke-primary"
                  strokeWidth={2.5}
                />
              )}
            </svg>
            <div className="flex gap-2">
              <AriaButton
                aria-label={`Turn the line on copy ${i + 1} left`}
                isDisabled={locked}
                onPress={() => turn(i, -1)}
                className={PICK}
              >
                <RotateCcw aria-hidden className="size-5" />
              </AriaButton>
              <AriaButton
                aria-label={`Turn the line on copy ${i + 1} right`}
                isDisabled={locked}
                onPress={() => turn(i, 1)}
                className={PICK}
              >
                <RotateCw aria-hidden className="size-5" />
              </AriaButton>
            </div>
          </div>
        ))}
      </div>
    </Frame>
  );
}
