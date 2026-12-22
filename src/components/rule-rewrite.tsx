import * as React from "react";
import { cn } from "../lib/utils";
import { Button } from "./button";
import { CheckRow, DigitBox, statusClass, useBoardValue } from "./rule-parts";
import type { ExerciseVerdict } from "./exercise-board";

// A table for a two-variable rule, and the rule written another way from tiles (`strata.maths.rule_rewrite@1`). The
// server reads each row of tiles as an equation. Shaped that way because:
// - Two taps and no drag: choose a row, tap tiles to fill it, "Remove last tile" to take one back. It works by
//   keyboard with no drag model, which a five-tile row does not need (`SentenceBuilder`'s fixed one-use tiles were
//   considered: here a tile may be used many times).
// - The table is a real table, so a screen reader hears which variable and column each box belongs to.
// - `item_statuses` follow the table blanks, then the free column if there is one, then the rows.

/** `strata.maths.rule_rewrite@1` stimulus payload. */
export type RuleRewriteStimulus = {
  kind: "rule_rewrite";
  vars: readonly string[];
  table: readonly (readonly (number | null)[])[];
  own_column: boolean;
  forms: number;
  given: readonly string[] | null;
  tiles: { variables: readonly string[]; numbers: readonly string[]; operators: readonly string[] };
};

/** The response `check()` reads. */
export type RuleRewriteResponse = {
  values: (number | null)[];
  own?: (number | null)[];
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

/** The empty response of a stimulus. */
export function emptyRuleRewriteResponse(s: RuleRewriteStimulus): RuleRewriteResponse {
  return {
    values: s.table.flatMap((column) => column.filter((x) => x === null).map(() => null)),
    ...(s.own_column ? { own: s.vars.map(() => null) } : {}),
    forms: Array.from({ length: s.forms }, () => []),
  };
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
  const off = disabled || !!verdict;
  const statuses = verdict?.item_statuses;
  const blanks = s.table.flatMap((column, c) => column.flatMap((x, v) => (x === null ? [`${c},${v}`] : [])));
  const own = response.own ?? [];
  const formStart = blanks.length + (s.own_column ? 1 : 0);
  const tiles = [...s.tiles.variables, ...s.tiles.numbers, ...s.tiles.operators];
  const setForm = (i: number, next: string[]) =>
    setResponse({ ...response, forms: response.forms.map((f, j) => (j === i ? next : f)) });
  const current = response.forms[row] ?? [];

  return (
    <div
      role="group"
      aria-label={label ?? "Rewrite the rule"}
      className={cn("grid justify-items-center gap-4", className)}
    >
      {s.given && <p className="type-title tabular-nums">{s.given.join(" ")}</p>}
      <div className="max-w-full overflow-x-auto">
        <table className="border-collapse">
          <tbody>
            {s.vars.map((name, v) => (
              <tr key={name}>
                <th scope="row" className="border border-border px-3 type-title">
                  {name}
                </th>
                {s.table.map((column, c) => {
                  const slot = blanks.indexOf(`${c},${v}`);
                  return (
                    <td key={c} className="border border-border p-1 text-center type-title tabular-nums">
                      {slot < 0 ? (
                        column[v]
                      ) : (
                        <DigitBox
                          label={`${name} in column ${c + 1}`}
                          value={response.values[slot]}
                          status={statuses?.[slot]}
                          disabled={off}
                          onValue={(n) =>
                            setResponse({ ...response, values: response.values.map((x, j) => (j === slot ? n : x)) })
                          }
                        />
                      )}
                    </td>
                  );
                })}
                {s.own_column && (
                  <td className={cn("border border-border p-1", statusClass(statuses?.[blanks.length]))}>
                    <DigitBox
                      label={`Your own ${name}`}
                      value={own[v]}
                      disabled={off}
                      onValue={(n) =>
                        setResponse({ ...response, own: s.vars.map((_, j) => (j === v ? n : (own[j] ?? null))) })
                      }
                    />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ol aria-label="Ways to write the rule" className="grid gap-2">
        {response.forms.map((form, i) => {
          const status = statuses?.[formStart + i];
          return (
            <li key={i}>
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
          <Button
            key={tile}
            variant="outline"
            size="lg"
            aria-label={`Tile ${TILE_WORD[tile] ?? tile}`}
            disabled={off || current.length >= SLOTS}
            onPress={() => setForm(row, [...current, tile])}
          >
            {tile}
          </Button>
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
      <CheckRow value={response} onSubmit={onSubmit} disabled={off} />
    </div>
  );
}

/** A rule's table and tile rows to rewrite it; reports a response and never judges it. */
export function RuleRewriteBoard(props: RuleRewriteBoardProps) {
  // Keyed by the question: the draft and what is picked up must not carry into the next one.
  return <Question key={JSON.stringify(props.stimulus)} {...props} />;
}
