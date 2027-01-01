import { isFinal } from "../lib/verdict";
import * as React from "react";
import { cn } from "../lib/utils";
import { Button } from "./button";
import { CheckRow, DigitBox, statusClass, useBoardValue } from "./rule-parts";
import { format } from "../lib/format";
import { WriteNumber } from "./write-number";
import { DragGhost } from "./drag-ghost";
import { usePenGuard, useSteps } from "./gesture";
import { usePickPlace } from "./use-pick-place";
import type { ExerciseVerdict } from "./exercise-board";

// A table for a two-variable rule, and the rule written another way from tiles (`strata.maths.rule_rewrite@1`). The
// server reads each row of tiles as an equation. Shaped that way because:
// - Choose a row and tap tiles to fill it, or drag a tile onto any row; "Remove last tile" takes one back. The taps are
//   the keyboard's way (`SentenceBuilder`'s fixed one-use tiles were considered: here a tile may be used many times).
// - A wrong row is answered by putting one of the table's numbers into it: "Try a = 4: does it give b?".
// - The table is a real table, so a screen reader hears which variable and column each box belongs to.
// - `item_statuses` follow the table blanks, then the free columns, then the asked number, then the rows.
// - A table wider than eleven columns is wrapped into blocks of eight, each naming its rows again. Cells and the asked
//   number of such a table, or one with several columns of one's own, may also be written by hand.
// - With the rule's number asked for (`ask_k`) the sign is read from the columns printed whole, since the stimulus does
//   not name the kind of rule; where they cannot tell, only "the rule's number" is asked.

/** `strata.maths.rule_rewrite@1` stimulus payload. */
export type RuleRewriteStimulus = {
  kind: "rule_rewrite";
  vars: readonly string[];
  table: readonly (readonly (number | null)[])[];
  own_column: boolean;
  /** How many columns of the learner's own; `own_column` alone means one. */
  own_columns?: number;
  /** The rule's number is not printed and must be entered. */
  ask_k?: boolean;
  forms: number;
  given: readonly string[] | null;
  tiles: { variables: readonly string[]; numbers: readonly string[]; operators: readonly string[] };
};

/** The response `check()` reads. */
export type RuleRewriteResponse = {
  values: (number | null)[];
  /** One column bare, or a list of columns when more than one is asked for. */
  own?: (number | null)[] | (number | null)[][];
  k?: number | null;
  forms: string[][];
};

/** Props of `RuleRewriteBoard`. */
export type RuleRewriteBoardProps = {
  stimulus: RuleRewriteStimulus;
  value?: RuleRewriteResponse;
  onChange?: (next: RuleRewriteResponse) => void;
  onSubmit?: (response: RuleRewriteResponse) => void;
  verdict?: ExerciseVerdict | null;
  disabled?: boolean;
  label?: string;
  className?: string;
};

const SLOTS = 5;
const TILE_WORD: Record<string, string> = { "+": "plus", "−": "take away", "=": "equals" };

// Tables wider than this are wrapped into blocks, each with its own row names.
const ONE_BLOCK = 11;
const BLOCK = 8;

const owns = (s: RuleRewriteStimulus) => s.own_columns ?? (s.own_column ? 1 : 0);

function ownColumns(s: RuleRewriteStimulus, own: RuleRewriteResponse["own"]): (number | null)[][] {
  const cells = own ?? [];
  const nested = (Array.isArray(cells[0]) ? cells : [cells]) as (number | null)[][];
  return Array.from({ length: owns(s) }, (_, c) => s.vars.map((_, v) => nested[c]?.[v] ?? null));
}

// The sign of a rule whose number is asked for, from the columns printed whole; null when they could be either.
function ruleSign(s: RuleRewriteStimulus): "+" | "\u2212" | null {
  const whole = s.table.filter((c) => c.every((x) => x !== null)) as number[][];
  if (whole.length < 2) return null;
  const same = (f: (c: number[]) => number) => new Set(whole.map(f)).size === 1;
  const sum = same((c) => c[0]! + c[1]!);
  const diff = same((c) => c[1]! - c[0]!);
  return sum === diff ? null : sum ? "+" : "\u2212";
}

/** The empty response of a stimulus. */
export function emptyRuleRewriteResponse(s: RuleRewriteStimulus): RuleRewriteResponse {
  return {
    values: s.table.flatMap((column) => column.filter((x) => x === null).map(() => null)),
    ...(owns(s) === 1 ? { own: s.vars.map(() => null) } : {}),
    ...(owns(s) > 1 ? { own: Array.from({ length: owns(s) }, () => s.vars.map(() => null)) } : {}),
    ...(s.ask_k ? { k: null } : {}),
    forms: Array.from({ length: s.forms }, () => []),
  };
}

/** The table column to try in a wrong row: one that shows a value for the first variable. */
function TryIt({ stimulus: s, form }: { stimulus: RuleRewriteStimulus; form: readonly string[] }) {
  const name = s.vars[0]!;
  const column = s.table.find((c) => c.every((x) => x !== null)) ?? s.table.find((c) => c[0] !== null);
  const tried = column?.[0];
  const step = useSteps(form.length, 350, form.join(" "));
  if (tried === undefined || tried === null) return null;
  const rest = s.vars
    .slice(1)
    .flatMap((v, i) => (column![i + 1] === null ? [v] : [`${v} = ${format.integer(column![i + 1]!)}`]));
  return (
    <div role="status" data-try className="grid justify-items-center gap-1">
      <p className="type-body">{`Try ${name} = ${format.integer(tried)}: does it give ${rest.join(" and ")}?`}</p>
      <p aria-hidden className="flex gap-2 type-title tabular-nums">
        {form.map((tile, i) => (
          <span key={i} className={cn(i < step && tile === name && "enter-moment rounded-control bg-info-subtle px-2")}>
            {i < step && tile === name ? tried : tile}
          </span>
        ))}
      </p>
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
}: RuleRewriteBoardProps) {
  const [response, setResponse] = useBoardValue(value, () => emptyRuleRewriteResponse(s), onChange);
  const [row, setRow] = React.useState(0);
  const off = disabled || isFinal(verdict);
  const statuses = verdict?.item_statuses;
  const blanks = s.table.flatMap((column, c) => column.flatMap((x, v) => (x === null ? [`${c},${v}`] : [])));
  const own = ownColumns(s, response.own);
  const formStart = blanks.length + owns(s) + (s.ask_k ? 1 : 0);
  // The number box last used, which handwriting writes into.
  const [chosen, setChosen] = React.useState<{
    label: string;
    put: "value" | "own" | "k";
    a: number;
    b: number;
  } | null>(null);
  const setValue = (slot: number, n: number | null) =>
    setResponse({ ...response, values: response.values.map((x, j) => (j === slot ? n : x)) });
  const setOwn = (c: number, v: number, n: number | null) => {
    const next = own.map((col, i) => (i === c ? col.map((x, j) => (j === v ? n : x)) : col));
    setResponse({ ...response, own: owns(s) === 1 ? next[0]! : next });
  };
  const write = (digits: string) => {
    if (!chosen) return;
    const n = Number(digits);
    if (chosen.put === "k") setResponse({ ...response, k: n });
    else if (chosen.put === "own") setOwn(chosen.a, chosen.b, n);
    else setValue(chosen.a, n);
  };
  const columns = [...s.table.map((_, c) => ({ own: false, c })), ...own.map((_, c) => ({ own: true, c }))];
  const size = columns.length > ONE_BLOCK ? BLOCK : columns.length;
  const blocks = Array.from({ length: Math.ceil(columns.length / size) }, (_, i) =>
    columns.slice(i * size, (i + 1) * size),
  );
  // The spec's pen is for its long, asked-number and own-column tables; a short table keeps to typing.
  const pen = !!s.ask_k || owns(s) > 1 || size < columns.length;
  const sign = s.ask_k ? ruleSign(s) : null;
  const kBox = (
    <span onFocusCapture={() => setChosen({ label: "the rule's number", put: "k", a: 0, b: 0 })}>
      <DigitBox
        label="The number in the rule"
        value={response.k}
        status={statuses?.[blanks.length + owns(s)]}
        disabled={off}
        onValue={(n) => setResponse({ ...response, k: n })}
      />
    </span>
  );
  const ownName = (name: string, c: number) => `Your own ${name}${owns(s) > 1 ? ` ${c + 1}` : ""}`;
  const tiles = [...s.tiles.variables, ...s.tiles.numbers, ...s.tiles.operators];
  const setForm = (i: number, next: string[]) =>
    setResponse({ ...response, forms: response.forms.map((f, j) => (j === i ? next : f)) });
  const current = response.forms[row] ?? [];
  const guard = usePenGuard();
  const pp = usePickPlace({
    locked: off,
    onDrop: (tile, target) => {
      const i = Number(target);
      const form = response.forms[i] ?? [];
      setRow(i);
      if (form.length < SLOTS) setForm(i, [...form, tile]);
    },
  });
  const wrong = response.forms.findIndex((form, i) => form.length > 0 && statuses?.[formStart + i] === "wrong");

  return (
    <div
      role="group"
      aria-label={label ?? "Rewrite the rule"}
      className={cn("grid justify-items-center gap-4", className)}
      {...guard}
    >
      {s.given && <p className="type-title tabular-nums">{s.given.join(" ")}</p>}
      {s.ask_k && (
        <div className="flex items-center gap-2 type-title tabular-nums">
          <span>
            {sign ? `${s.vars[sign === "+" ? 0 : 1]} ${sign} ${s.vars[sign === "+" ? 1 : 0]} =` : "The rule's number:"}
          </span>
          {kBox}
        </div>
      )}
      {blocks.map((block, b) => (
        <div key={b} className="max-w-full overflow-x-auto">
          <table className="border-collapse">
            <tbody>
              {s.vars.map((name, v) => (
                <tr key={name}>
                  <th scope="row" className="border border-border px-3 type-title">
                    {name}
                  </th>
                  {block.map(({ own: mine, c }) => {
                    if (mine) {
                      const label = ownName(name, c);
                      return (
                        <td
                          key={`own${c}`}
                          className={cn("border border-border p-1", statusClass(statuses?.[blanks.length + c]))}
                        >
                          <span onFocusCapture={() => setChosen({ label, put: "own", a: c, b: v })}>
                            <DigitBox
                              label={label}
                              value={own[c]![v]}
                              disabled={off}
                              onValue={(n) => setOwn(c, v, n)}
                            />
                          </span>
                        </td>
                      );
                    }
                    const slot = blanks.indexOf(`${c},${v}`);
                    const label = `${name} in column ${c + 1}`;
                    return (
                      <td key={c} className="border border-border p-1 text-center type-title tabular-nums">
                        {slot < 0 ? (
                          s.table[c]![v]
                        ) : (
                          <span onFocusCapture={() => setChosen({ label, put: "value", a: slot, b: v })}>
                            <DigitBox
                              label={label}
                              value={response.values[slot]}
                              status={statuses?.[slot]}
                              disabled={off}
                              onValue={(n) => setValue(slot, n)}
                            />
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
      {pen && <WriteNumber into={chosen?.label ?? null} disabled={off} onUse={write} />}
      <ol aria-label="Ways to write the rule" className="grid gap-2">
        {response.forms.map((form, i) => {
          const status = statuses?.[formStart + i];
          const target = pp.target(String(i));
          return (
            <li key={i} ref={target.ref} data-row={i} className={cn(target["data-over"] && "ring-4 ring-primary")}>
              <button
                type="button"
                disabled={off}
                aria-pressed={row === i}
                aria-label={`Way ${i + 1}: ${form.map((t) => TILE_WORD[t] ?? t).join(" ") || "empty"}${status ? `, ${status}` : ""}`}
                onClick={() => setRow(i)}
                className={cn(
                  "flex gap-1 rounded-surface border border-border p-2",
                  row === i && "ring-2 ring-primary",
                  statusClass(status),
                )}
              >
                {Array.from({ length: SLOTS }, (_, k) => (
                  <span
                    key={k}
                    aria-hidden
                    className="flex size-12 items-center justify-center rounded-control border-2 border-dashed border-foreground type-title"
                  >
                    {form[k] ?? ""}
                  </span>
                ))}
              </button>
            </li>
          );
        })}
      </ol>
      <div role="group" aria-label="Tiles" className="flex flex-wrap justify-center gap-2">
        {tiles.map((tile) => (
          <span key={tile} onPointerDownCapture={pp.source(tile).onPointerDown} className="touch-none">
            <Button
              variant="outline"
              size="lg"
              aria-label={`Tile ${TILE_WORD[tile] ?? tile}`}
              disabled={off || current.length >= SLOTS}
              onPress={() => !pp.dragged() && setForm(row, [...current, tile])}
            >
              {tile}
            </Button>
          </span>
        ))}
        <Button
          variant="outline"
          size="lg"
          disabled={off || current.length === 0}
          onPress={() => setForm(row, current.slice(0, -1))}
        >
          Remove last tile
        </Button>
      </div>
      <DragGhost drag={pp.drag}>
        {(id) => (
          <span className="flex size-12 items-center justify-center rounded-control border-2 border-primary bg-card type-title">
            {id}
          </span>
        )}
      </DragGhost>
      {verdict && !verdict.correct && wrong >= 0 && <TryIt stimulus={s} form={response.forms[wrong]!} />}
      <CheckRow value={response} onSubmit={onSubmit} disabled={off} />
    </div>
  );
}

/** A rule's table and tile rows to rewrite it; reports a response and never judges it. */
export function RuleRewriteBoard(props: RuleRewriteBoardProps) {
  // Keyed by the question: the draft and what is picked up must not carry into the next one.
  return <Question key={JSON.stringify(props.stimulus)} {...props} />;
}
