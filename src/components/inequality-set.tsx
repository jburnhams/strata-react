import * as React from "react";
import { Button as AriaButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { Balance, type BalanceSide } from "./balance";
import { Button } from "./button";
import { CheckRow, DigitBox, statusClass, useBoardValue } from "./rule-parts";
import type { ExerciseVerdict } from "./exercise-board";
import { MathText } from "./math-text";

// Comparison statements to satisfy (`strata.maths.inequality_set@1`): choose, type or build numbers. The server checks;
// this draws and reports. Shaped that way because:
// - Statements are always read left to right, even where a book turns the sign, so one reading rule holds.
// - A blank slot is not zero: an empty box or an untouched counter is `null`, and zero is chosen on purpose ("None").
// - The tilted pan reuses `Balance` (the lower pan is the heavier side of the first statement); it shows the
//   statement's own words with the typed number put in, so a wrong number visibly disagrees with the tilt.
// - Verdict marks: `item_statuses` follow the statements (`constraints`), or the stacks in `signs` mode. An `all` or
//   `pairs` answer is only "some are missing" or "one does not fit", never which.

/** A number, a name, or a sum or difference of two. */
export type InequalityExpr =
  | number
  | string
  | { add: [InequalityExpr, InequalityExpr] }
  | { sub: [InequalityExpr, InequalityExpr] };

/** A comparison sign. */
export type InequalitySign = "<" | ">" | "=" | "<=" | ">=" | "!=";

/** One unknown of an `inequality_set` stimulus. */
export type InequalityVar = {
  name: string;
  input: "type" | "count" | "choose";
  min: number;
  max: number;
  parity?: "even" | "odd";
  coloured?: boolean;
};

/** `strata.maths.inequality_set@1` stimulus payload. */
export type InequalitySetStimulus = {
  kind: "inequality_set";
  mode: "any" | "all" | "signs" | "pairs";
  scene?: "statements" | "balance";
  vars?: readonly InequalityVar[];
  constraints?: readonly { left: InequalityExpr; op: InequalitySign; right: InequalityExpr; by?: number }[];
  domain?: { min: number; max: number };
  accept?: number;
  stacks?: readonly { left: number; right: number; boxes: number }[];
  sum_to?: number;
  rows?: number;
};

/** The response `check()` reads. */
export type InequalitySetResponse = {
  values?: Record<string, number | null | (number | null)[]>;
  coloured?: Record<string, number>;
  set?: Record<string, number[]>;
  signs?: (InequalitySign | null)[][];
  pairs?: [number | null, number | null][];
};

/** Props of `InequalitySetBoard`. */
export type InequalitySetBoardProps = {
  stimulus: InequalitySetStimulus;
  value?: InequalitySetResponse;
  onChange?: (next: InequalitySetResponse) => void;
  onSubmit?: (response: InequalitySetResponse) => void;
  verdict?: ExerciseVerdict | null;
  disabled?: boolean;
  label?: string;
  className?: string;
};

const SIGNS: readonly InequalitySign[] = ["<", ">", "=", "<=", ">=", "!="];
const SHOWN: Record<InequalitySign, string> = { "<": "<", ">": ">", "=": "=", "<=": "≤", ">=": "≥", "!=": "≠" };
const WORD: Record<InequalitySign, string> = {
  "<": "is less than",
  ">": "is greater than",
  "=": "equals",
  "<=": "is at most",
  ">=": "is at least",
  "!=": "is not equal to",
};

/** The empty response of a stimulus. */
export function emptyInequalityResponse(s: InequalitySetStimulus): InequalitySetResponse {
  if (s.mode === "signs") return { signs: (s.stacks ?? []).map((x) => Array.from({ length: x.boxes }, () => null)) };
  if (s.mode === "pairs") return { pairs: Array.from({ length: s.rows ?? (s.sum_to ?? 0) + 1 }, () => [null, null]) };
  if (s.mode === "all") return { set: {} };
  return {
    values: Object.fromEntries(
      (s.vars ?? []).map((v) => [
        v.name,
        s.accept && s.accept > 1 ? Array.from({ length: s.accept }, () => null) : null,
      ]),
    ),
  };
}

/** An expression as text, with each unknown written by `name` (a number once typed). */
export function inequalityText(expr: InequalityExpr, name: (v: string) => string): string {
  if (typeof expr === "number") return String(expr);
  if (typeof expr === "string") return name(expr);
  if ("add" in expr) return `${inequalityText(expr.add[0], name)} + ${inequalityText(expr.add[1], name)}`;
  const right = inequalityText(expr.sub[1], name);
  return `${inequalityText(expr.sub[0], name)} − ${typeof expr.sub[1] === "object" ? `(${right})` : right}`;
}

function Question({
  stimulus: s,
  value,
  onChange,
  onSubmit,
  verdict = null,
  disabled = false,
  label,
  className,
}: InequalitySetBoardProps) {
  const [response, setResponse] = useBoardValue(value, () => emptyInequalityResponse(s), onChange);
  const vars = s.vars ?? [];
  const off = disabled || !!verdict;
  const statuses = verdict?.item_statuses;
  const set = (patch: InequalitySetResponse) => setResponse({ ...response, ...patch });
  const single = (name: string) => {
    const v = response.values?.[name];
    return Array.isArray(v) ? v[0] : v;
  };
  const written = (name: string) => String(single(name) ?? "▢");
  const setColoured = (name: string, n: number) => set({ coloured: { ...response.coloured, [name]: n } });

  const slot = (v: InequalityVar, index = 0) => {
    const many = s.accept && s.accept > 1;
    const list = many ? ((response.values?.[v.name] as (number | null)[] | undefined) ?? []) : [];
    const current = many ? (list[index] ?? null) : (single(v.name) ?? null);
    const valuesWith = (n: number | null) => ({
      ...response.values,
      [v.name]: many ? Array.from({ length: s.accept! }, (_, i) => (i === index ? n : (list[i] ?? null))) : n,
    });
    const change = (n: number | null) => set({ values: valuesWith(n) });
    const name = many ? `${v.name}, answer ${index + 1}` : v.name;
    if (v.input === "count") {
      const count = current ?? 0;
      const coloured = response.coloured?.[v.name] ?? 0;
      const more = current === null ? Math.max(1, v.min) : count + 1;
      // One write: two in a row would each start from the same response and the second would drop the first.
      const step = (n: number) => {
        const values = valuesWith(n);
        set(v.coloured && coloured > n ? { values, coloured: { ...response.coloured, [v.name]: n } } : { values });
      };
      return (
        <div key={index} role="group" aria-label={`Counters for ${name}`} className="grid justify-items-center gap-2">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button
              variant="outline"
              size="lg"
              aria-label={`Take one from ${name}`}
              disabled={off || current === null || count <= v.min}
              onPress={() => step(count - 1)}
            >
              −
            </Button>
            <output aria-label={`Count for ${name}`} className="min-w-10 text-center type-title tabular-nums">
              {current ?? "?"}
            </output>
            <Button
              variant="outline"
              size="lg"
              aria-label={`Add one to ${name}`}
              disabled={off || more > v.max}
              onPress={() => step(more)}
            >
              +
            </Button>
            {v.min === 0 && (
              <Button
                variant="outline"
                size="lg"
                aria-label={`None for ${name}`}
                disabled={off}
                onPress={() => step(0)}
              >
                None
              </Button>
            )}
          </div>
          <div className="flex max-w-xs flex-wrap justify-center gap-1">
            {Array.from({ length: v.coloured ? count : Math.min(count, 40) }, (_, i) =>
              v.coloured ? (
                <AriaButton
                  key={i}
                  isDisabled={off}
                  aria-label={`Colour counter ${i + 1} of ${name}`}
                  aria-pressed={i < coloured}
                  onClick={() => setColoured(v.name, i < coloured ? i : i + 1)}
                  className={cn(
                    "size-12 rounded-pill border-2 border-foreground",
                    i < coloured ? "bg-primary" : "bg-card",
                  )}
                />
              ) : (
                <span key={i} aria-hidden data-counter className="size-4 rounded-pill bg-primary" />
              ),
            )}
          </div>
        </div>
      );
    }
    if (v.input === "choose" && v.max - v.min <= 20) {
      return (
        <div key={index} role="group" aria-label={`Choose ${name}`} className="flex flex-wrap justify-center gap-1">
          {Array.from({ length: v.max - v.min + 1 }, (_, i) => v.min + i).map((n) => (
            <Button
              key={n}
              variant={current === n ? "secondary" : "outline"}
              size="lg"
              aria-pressed={current === n}
              disabled={off}
              onPress={() => change(current === n ? null : n)}
            >
              {n}
            </Button>
          ))}
        </div>
      );
    }
    return <DigitBox key={index} label={`Number for ${name}`} value={current} disabled={off} onValue={change} />;
  };

  const statements = (s.constraints ?? []).map((c, i) => {
    const by = c.by === undefined ? "" : ` (differ by ${c.by})`;
    const text = `${inequalityText(c.left, written)} ${SHOWN[c.op]} ${inequalityText(c.right, written)}${by}`;
    const spoken = `${inequalityText(c.left, written)} ${WORD[c.op]} ${inequalityText(c.right, written)}${by}`;
    const status = statuses?.[i];
    return (
      <li key={i} className={cn("rounded-control px-3 py-2 text-center type-title tabular-nums", statusClass(status))}>
        <span aria-hidden>
          <MathText>{text}</MathText>
        </span>
        <span className="sr-only">{`${spoken.replaceAll("▢", "blank")}${status ? `, ${status}` : ""}`}</span>
      </li>
    );
  });

  const first = s.constraints?.[0];
  const tilt: BalanceSide =
    first === undefined ? "level" : first.op === "=" ? "level" : first.op.startsWith(">") ? "left" : "right";

  return (
    <div
      role="group"
      aria-label={label ?? "Comparison statements"}
      className={cn("grid justify-items-center gap-4", className)}
    >
      {s.scene === "balance" && first && (
        <Balance
          left={inequalityText(first.left, written).replaceAll("▢", "?")}
          right={inequalityText(first.right, written).replaceAll("▢", "?")}
          down={tilt}
          className="max-w-xs"
        />
      )}
      {statements.length > 0 && <ul className="grid gap-1">{statements}</ul>}
      {s.mode === "any" &&
        vars.map((v) => (
          <div key={v.name} className="grid justify-items-center gap-1">
            {vars.length > 1 && <span className="type-label">{v.name}</span>}
            <div className="flex flex-wrap justify-center gap-3">
              {Array.from({ length: s.accept && s.accept > 1 ? s.accept : 1 }, (_, i) => slot(v, i))}
            </div>
          </div>
        ))}
      {s.mode === "all" &&
        vars.map((v) => {
          const chosen = response.set?.[v.name] ?? [];
          const min = s.domain?.min ?? v.min;
          const max = s.domain?.max ?? v.max;
          return (
            <div
              key={v.name}
              role="group"
              aria-label={`Every number ${v.name} can be`}
              className="flex flex-wrap justify-center gap-1"
            >
              {Array.from({ length: max - min + 1 }, (_, i) => min + i).map((n) => (
                <Button
                  key={n}
                  variant={chosen.includes(n) ? "secondary" : "outline"}
                  size="lg"
                  aria-label={`${v.name} can be ${n}`}
                  aria-pressed={chosen.includes(n)}
                  disabled={off}
                  onPress={() =>
                    set({
                      set: {
                        ...response.set,
                        [v.name]: chosen.includes(n)
                          ? chosen.filter((x) => x !== n)
                          : [...chosen, n].sort((a, b) => a - b),
                      },
                    })
                  }
                >
                  {n}
                </Button>
              ))}
            </div>
          );
        })}
      {s.mode === "signs" &&
        (s.stacks ?? []).map((stack, i) => {
          const chosen = (response.signs?.[i] ?? []).filter((x): x is InequalitySign => x !== null);
          const status = statuses?.[i];
          const toggle = (sign: InequalitySign) => {
            const next = chosen.includes(sign)
              ? chosen.filter((x) => x !== sign)
              : [...chosen, sign].slice(-stack.boxes);
            set({
              signs: (s.stacks ?? []).map((x, j) =>
                j === i ? Array.from({ length: x.boxes }, (_, k) => next[k] ?? null) : (response.signs?.[j] ?? []),
              ),
            });
          };
          return (
            <div
              key={i}
              role="group"
              aria-label={`Signs between ${stack.left} and ${stack.right}${status ? `, ${status}` : ""}`}
              className={cn("grid justify-items-center gap-2 rounded-surface p-2", statusClass(status))}
            >
              <p aria-hidden className="type-title tabular-nums">
                <MathText>{`${stack.left} ${Array.from({ length: stack.boxes }, (_, k) => (chosen[k] ? SHOWN[chosen[k]] : "▢")).join(" ")} ${stack.right}`}</MathText>
              </p>
              <div className="flex flex-wrap justify-center gap-1">
                {SIGNS.map((sign) => (
                  <Button
                    key={sign}
                    variant={chosen.includes(sign) ? "secondary" : "outline"}
                    size="lg"
                    aria-label={WORD[sign]}
                    aria-pressed={chosen.includes(sign)}
                    disabled={off}
                    onPress={() => toggle(sign)}
                  >
                    <MathText>{SHOWN[sign]}</MathText>
                  </Button>
                ))}
              </div>
            </div>
          );
        })}
      {s.mode === "pairs" && (
        <ol aria-label={`Pairs that make ${s.sum_to}`} className="flex flex-wrap justify-center gap-3">
          {(response.pairs ?? []).map((pair, i) => (
            <li key={i} className="flex items-center gap-1 rounded-control border border-border p-2">
              {([0, 1] as const).map((side) => (
                <React.Fragment key={side}>
                  {side === 1 && <span aria-hidden>+</span>}
                  <DigitBox
                    label={`Pair ${i + 1}, ${side === 0 ? "first" : "second"} number`}
                    value={pair[side]}
                    disabled={off}
                    onValue={(n) =>
                      set({
                        pairs: (response.pairs ?? []).map((p, j) =>
                          j === i ? [side === 0 ? n : p[0], side === 1 ? n : p[1]] : p,
                        ),
                      })
                    }
                  />
                </React.Fragment>
              ))}
            </li>
          ))}
        </ol>
      )}
      <CheckRow value={response} onSubmit={onSubmit} disabled={off} />
    </div>
  );
}

/** Numbers, signs or pairs that make comparison statements true; reports a response and never judges it. */
export function InequalitySetBoard(props: InequalitySetBoardProps) {
  // Keyed by the question: the draft and what is picked up must not carry into the next one.
  return <Question key={JSON.stringify(props.stimulus)} {...props} />;
}
