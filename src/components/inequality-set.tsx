import * as React from "react";
import { Button as AriaButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { Balance, type BalanceSide } from "./balance";
import { Button } from "./button";
import { CheckRow, DigitBox, statusClass, useBoardValue } from "./rule-parts";
import { TAP_STROKE } from "./order-slots";
import { usePickPlace } from "./use-pick-place";
import { isFinal, isUnjudged } from "../lib/verdict";
import type { ExerciseVerdict } from "./exercise-board";
import { MathText } from "./math-text";

// Comparison statements to satisfy (`strata.maths.inequality_set@1`): choose, type or build numbers. The server checks;
// this draws and reports. Shaped that way because:
// - Statements are always read left to right, even where a book turns the sign, so one reading rule holds.
// - A blank slot is not zero: an empty box or an untouched counter is `null`, and zero is chosen on purpose ("None").
// - The tilted pan reuses `Balance` (the lower pan is the heavier side of the first statement); it shows the
//   statement's own words with the typed number put in, so a wrong number visibly disagrees with the tilt.
// - A counter is dragged from the supply into its box (or added with +), and a stroke across counters colours them.
// - Once judged wrong, each false statement is asked back with the numbers in it ("Is 5 less than 4?"), the pans swing
//   to what the numbers weigh, and a whole solution set only says whether some are missing or one does not fit; the set
//   is shown after the third wrong try.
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
  scene?: "statements" | "balance" | "ovals" | "pots";
  vars?: readonly InequalityVar[];
  constraints?: readonly { left: InequalityExpr; op: InequalitySign; right: InequalityExpr; by?: number }[];
  domain?: { min: number; max: number };
  accept?: number;
  stacks?: readonly { left: number; right: number; boxes: number; signs?: readonly InequalitySign[] }[];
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

/** An expression's number, or null while a name in it has none. */
function valueOf(expr: InequalityExpr, of: (v: string) => number | null): number | null {
  if (typeof expr === "number") return expr;
  if (typeof expr === "string") return of(expr);
  const [op, [x, y]] = "add" in expr ? (["add", expr.add] as const) : (["sub", expr.sub] as const);
  const a = valueOf(x, of);
  const b = valueOf(y, of);
  return a === null || b === null ? null : op === "add" ? a + b : a - b;
}

type Statement = NonNullable<InequalitySetStimulus["constraints"]>[number];

/** Whether two numbers make a statement true. */
function holds(c: Statement, a: number, b: number): boolean {
  if (c.by !== undefined && Math.abs(a - b) !== c.by) return false;
  return { "<": a < b, ">": a > b, "=": a === b, "<=": a <= b, ">=": a >= b, "!=": a !== b }[c.op];
}

/** The statement asked back with numbers in it, or null while one is blank. */
function asked(c: Statement, of: (v: string) => number | null): string | null {
  const a = valueOf(c.left, of);
  const b = valueOf(c.right, of);
  if (a === null || b === null) return null;
  const by = c.by === undefined ? "" : ` and differ by ${c.by}`;
  return `Is ${a} ${WORD[c.op].replace(/^(is|equals)\s?/, (m) => (m.startsWith("is") ? "" : "equal to "))} ${b}${by}?`;
}

/** The numbers of a domain that make every statement about `name` true. */
function solutions(s: InequalitySetStimulus, name: string): number[] {
  const v = s.vars?.find((x) => x.name === name);
  // Without a domain the variable's own bounds are all there is: what the controls offer must be what is revealed.
  const min = s.domain ? Math.max(s.domain.min, v?.min ?? s.domain.min) : (v?.min ?? 0);
  const max = s.domain ? Math.min(s.domain.max, v?.max ?? s.domain.max) : (v?.max ?? 100);
  const mine = (s.constraints ?? []).filter((c) => JSON.stringify([c.left, c.right]).includes(JSON.stringify(name)));
  return Array.from({ length: Math.max(max - min + 1, 0) }, (_, i) => min + i).filter(
    (n) =>
      (!v?.parity || (n % 2 === 0) === (v.parity === "even")) &&
      mine.every((c) =>
        holds(
          c,
          valueOf(c.left, () => n)!,
          valueOf(c.right, () => n)!,
        ),
      ),
  );
}

/** How many wrong verdicts this question has had. */
function useWrongTries(wrong: boolean): number {
  const [tries, setTries] = React.useState(0);
  React.useEffect(() => {
    if (wrong) setTries((t) => t + 1);
  }, [wrong]);
  return tries;
}

/** Drag a counter in from the supply or out of the box; stroke across coloured ones to colour them. */
function Counters({
  name,
  count,
  coloured,
  colouring,
  shape,
  disabled,
  max,
  more,
  onCount,
  onColoured,
}: {
  name: string;
  count: number;
  coloured: number;
  colouring: boolean;
  shape: "ovals" | "pots" | null;
  disabled: boolean;
  max: number;
  /** The count after one more: the variable's least from blank, as the + button gives. */
  more: number;
  onCount: (n: number) => void;
  onColoured: (n: number) => void;
}) {
  const pp = usePickPlace({
    locked: disabled,
    start: TAP_STROKE,
    accepts: (source, target) => (source === "supply") === (target === "box"),
    onDrop: (_, target) => onCount(target === "box" ? more : count - 1),
  });
  const box = pp.target("box");
  const tray = pp.target("tray");
  // A stroke: colouring from the first counter touched, or rubbing out if it was already coloured.
  const stroke = React.useRef<{ rub: boolean; touched: boolean; level: number } | null>(null);
  const reach = (i: number) => {
    // A stroke still open when the board locks colours nothing more.
    if (disabled) return;
    const k = stroke.current!;
    k.level = k.rub ? Math.min(k.level, i) : Math.max(k.level, i + 1);
    onColoured(k.level);
  };
  React.useEffect(() => {
    const end = () => setTimeout(() => (stroke.current = null), 0);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    return () => {
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
    };
  }, []);
  const under = (e: React.PointerEvent) => {
    if (!stroke.current) return;
    const at = document.elementFromPoint?.(e.clientX, e.clientY)?.closest<HTMLElement>("[data-colour-at]");
    if (!at || !e.currentTarget.contains(at)) return;
    stroke.current.touched = true;
    reach(Number(at.dataset.colourAt));
  };
  return (
    <div className="grid justify-items-center gap-2">
      <div
        ref={tray.ref}
        data-over={tray["data-over"]}
        className="rounded-surface border border-border p-1 data-[over]:ring-4 data-[over]:ring-primary"
      >
        <AriaButton
          {...pp.source("supply")}
          // The + button is the tap and key way; this one is for dragging.
          onClick={() => !pp.dragged() && more <= max && onCount(more)}
          isDisabled={disabled || more > max}
          aria-label={`Drag a counter to ${name}`}
          className="press grid size-12 cursor-grab touch-none place-items-center rounded-control"
        >
          <span aria-hidden className="size-6 rounded-pill bg-primary" />
        </AriaButton>
      </div>
      <div
        ref={box.ref}
        data-over={box["data-over"]}
        data-shape={shape ?? undefined}
        onPointerMove={under}
        className={cn(
          "flex min-h-16 max-w-xs min-w-32 touch-none flex-wrap content-center justify-center gap-1 p-3 data-[over]:ring-4 data-[over]:ring-primary",
          shape === "ovals" && "rounded-pill border-2 border-foreground px-8",
          shape === "pots" && "rounded-b-overlay border-2 border-t-4 border-foreground",
          !shape && "rounded-surface border border-dashed border-border",
        )}
      >
        {Array.from({ length: colouring ? count : Math.min(count, 40) }, (_, i) =>
          colouring ? (
            <AriaButton
              key={i}
              isDisabled={disabled}
              aria-label={`Colour counter ${i + 1} of ${name}`}
              aria-pressed={i < coloured}
              data-colour-at={i}
              onPointerDown={(e) => {
                (e.target as Element).releasePointerCapture?.(e.pointerId);
                const rub = i < coloured;
                stroke.current = { rub, touched: false, level: rub ? i : i + 1 };
              }}
              onClick={() => {
                // A stroke has already coloured; the click after it is not a second tap.
                if (stroke.current?.touched) return;
                onColoured(i < coloured ? i : i + 1);
              }}
              className={cn("size-12 rounded-pill border-2 border-foreground", i < coloured ? "bg-primary" : "bg-card")}
            />
          ) : (
            <AriaButton
              key={i}
              {...pp.source(`in-${i}`)}
              onClick={() => undefined}
              isDisabled={disabled}
              aria-label={`Counter ${i + 1} of ${name}: drag out to take away`}
              excludeFromTabOrder
              className="grid size-6 cursor-grab touch-none place-items-center rounded-pill"
            >
              <span aria-hidden data-counter className="size-4 rounded-pill bg-primary" />
            </AriaButton>
          ),
        )}
      </div>
    </div>
  );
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
  const off = disabled || isFinal(verdict);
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
          <Counters
            name={name}
            count={count}
            coloured={coloured}
            colouring={!!v.coloured}
            shape={s.scene === "ovals" || s.scene === "pots" ? s.scene : null}
            disabled={off}
            max={v.max}
            more={more}
            onCount={(n) => n >= v.min && n <= v.max && step(n)}
            onColoured={(n) => setColoured(v.name, n)}
          />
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

  const wrong = !!verdict && !verdict.correct && !isUnjudged(verdict);
  const tries = useWrongTries(wrong);
  const number = (name: string) => single(name) ?? null;
  const statements = (s.constraints ?? []).map((c, i) => {
    const by = c.by === undefined ? "" : ` (differ by ${c.by})`;
    const text = `${inequalityText(c.left, written)} ${SHOWN[c.op]} ${inequalityText(c.right, written)}${by}`;
    const spoken = `${inequalityText(c.left, written)} ${WORD[c.op]} ${inequalityText(c.right, written)}${by}`;
    const question = wrong && s.mode === "any" && !(s.accept && s.accept > 1) ? asked(c, number) : null;
    const a = valueOf(c.left, number);
    const b = valueOf(c.right, number);
    const status =
      statuses?.[i] ?? (question && a !== null && b !== null ? (holds(c, a, b) ? "correct" : "wrong") : undefined);
    return (
      <li key={i} className={cn("rounded-control px-3 py-2 text-center type-title tabular-nums", statusClass(status))}>
        <span aria-hidden>
          <MathText>{text}</MathText>
        </span>
        <span className="sr-only">{`${spoken.replaceAll("▢", "blank")}${status ? `, ${status}` : ""}`}</span>
        {question && status === "wrong" && <span className="enter-moment block type-body">{question}</span>}
      </li>
    );
  });

  const first = s.constraints?.[0];
  // Until both sides have numbers the pans show the statement; then they weigh what was put in.
  const weighed = first && [valueOf(first.left, number), valueOf(first.right, number)];
  const tilt: BalanceSide =
    weighed && weighed[0] !== null && weighed[1] !== null
      ? weighed[0]! > weighed[1]!
        ? "left"
        : weighed[0]! < weighed[1]!
          ? "right"
          : "level"
      : first === undefined || first.op === "="
        ? "level"
        : first.op.startsWith(">")
          ? "left"
          : "right";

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
          const right = wrong ? solutions(s, v.name) : [];
          const missing = right.some((n) => !chosen.includes(n));
          const extra = chosen.some((n) => !right.includes(n));
          return (
            <div key={v.name} className="grid justify-items-center gap-2">
              {wrong && extra && <p className="type-body">One of these does not fit.</p>}
              {wrong && !extra && missing && <p className="type-body">Some are missing.</p>}
              {wrong && tries >= 3 && <p className="type-body">They are: {right.join(", ")}.</p>}
              <div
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
              {wrong &&
                chosen
                  .filter((sign) => !holds({ left: stack.left, op: sign, right: stack.right }, stack.left, stack.right))
                  .map((sign) => (
                    <p key={sign} className="enter-moment type-body">
                      {asked({ left: stack.left, op: sign, right: stack.right }, number)}
                    </p>
                  ))}
              <div className="flex flex-wrap justify-center gap-1">
                {(stack.signs ?? SIGNS).map((sign) => (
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
