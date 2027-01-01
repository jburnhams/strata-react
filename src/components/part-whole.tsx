import { isFinal } from "../lib/verdict";
import { BoardPrompt } from "./board-prompt";
import * as React from "react";
import { cn } from "../lib/utils";
import { Button } from "./button";
import type { ExerciseVerdict } from "./exercise-board";
import { EquationRows } from "./equation-rows";
import { NumberBond } from "./number-bond";
import { CheckRow, DigitBox, statusClass, useBoardValue } from "./rule-parts";

// Split a whole into parts and write the facts around it (`strata.maths.part_whole@1`). `NumberBond` shows the whole and
// parts of a fact family and `EquationRows` writes its facts; the other modes are boxes, because `BarModel` takes one
// hidden value and these have several answers. A row is drawn as a bar diagram (the whole over its parts; a strip is
// cells joined into one bar; an open column, `whole: null`, is written whole and all), and a checked row's parts grow
// into a two-tone bar.

/** `strata.maths.part_whole@1` stimulus payload. */
export type PartWholeStimulus = {
  kind: "part_whole";
  mode: "facts" | "share" | "triple" | "tens-units" | "equal-strips" | "complement" | "bridge";
  instruction: string;
  allow_impossible: boolean;
  whole?: number;
  parts?: readonly (number | null)[];
  required_facts?: number;
  rows?: readonly {
    /** Null: an open column, where the learner writes the whole too. */
    whole: number | null;
    parts: readonly (number | null)[];
    /** Names on the boxes. */
    names?: readonly string[];
  }[];
  start?: number;
  change?: number;
};

/** The response `check()` reads. */
export type PartWholeResponse = { facts: string[][] } | { rows: (number | null)[][] } | { impossible: true };

/** Props of `PartWholeBoard`. */
export type PartWholeBoardProps = {
  stimulus: PartWholeStimulus;
  value?: PartWholeResponse;
  onChange?: (next: PartWholeResponse) => void;
  onSubmit?: (response: PartWholeResponse) => void;
  verdict?: ExerciseVerdict | null;
  disabled?: boolean;
  label?: string;
  className?: string;
};

/** The empty response of a stimulus. */
export function emptyPartWholeResponse(s: PartWholeStimulus): PartWholeResponse {
  if (s.mode === "facts") return { facts: Array.from({ length: s.required_facts ?? 4 }, () => []) };
  if (s.mode === "bridge") return { rows: [[null, null]] };
  return {
    rows: (s.rows ?? []).map((r) =>
      s.mode === "tens-units" ? [null, null] : r.whole === null ? [...r.parts, null] : [...r.parts],
    ),
  };
}

function Bar({ whole, parts }: { whole: number; parts: readonly (number | null)[] }) {
  // The parts grow from nothing, so the eye follows them into the whole; reduced motion shows them at once.
  const [grown, setGrown] = React.useState(false);
  React.useEffect(() => {
    const frame = requestAnimationFrame(() => setGrown(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  if (!whole || parts.some((p) => p === null)) return null;
  return (
    <div aria-hidden className="flex h-4 w-full max-w-sm overflow-hidden rounded-pill border border-border">
      {parts.map((p, i) => (
        <span
          key={i}
          data-bar-part
          className={i % 2 ? "bg-info-subtle" : "bg-primary"}
          style={{
            width: grown ? `${(Math.min(p ?? 0, whole) / whole) * 100}%` : "0%",
            transition: "width var(--motion-moment) var(--ease-effects)",
          }}
        />
      ))}
    </div>
  );
}

/** The whole as dots with the known part filled, so how many more can be counted rather than only recalled. */
function Dots({ whole, filled }: { whole: number; filled: number }) {
  return (
    <div role="img" aria-label={`${whole} dots, ${filled} filled`} className="flex justify-center gap-1 py-1">
      {Array.from({ length: whole }, (_, i) => (
        <span key={i} className={cn("size-3 rounded-pill border-2 border-foreground", i < filled && "bg-foreground")} />
      ))}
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
}: PartWholeBoardProps) {
  const [response, setResponse] = useBoardValue(value, () => emptyPartWholeResponse(s), onChange);
  const off = disabled || isFinal(verdict);
  const statuses = verdict?.item_statuses;
  const messages = verdict?.item_messages;
  const impossible = "impossible" in response;
  const rows = "rows" in response ? response.rows : [];
  const setCell = (row: number, col: number, n: number | null) => {
    const base = "rows" in response ? response.rows : (emptyPartWholeResponse(s) as { rows: (number | null)[][] }).rows;
    setResponse({ rows: base.map((r, i) => (i === row ? r.map((x, j) => (j === col ? n : x)) : r)) });
  };

  let body: React.ReactNode;
  if (s.mode === "facts") {
    const [a, b] = s.parts ?? [];
    const whole = s.whole ?? 0;
    const facts = "facts" in response ? response.facts : [];
    body = (
      <>
        <div className="mx-auto w-full max-w-48">
          <NumberBond whole={whole} parts={[a ?? null, b ?? null]} />
        </div>
        {verdict && a !== null && b !== null ? (
          <div className="flex justify-center">
            <Bar whole={whole} parts={[a ?? null, b ?? null]} />
          </div>
        ) : null}
        <EquationRows
          writing
          templates={facts.map(() => ["_", "_", "_", "_", "_"])}
          values={facts}
          tiles={[...new Set([String(a), String(b), String(whole)]), "+", "−", "="]}
          maxTiles={5}
          statuses={statuses}
          messages={messages}
          disabled={off}
          onChange={(next) => setResponse({ facts: next })}
        />
      </>
    );
  } else if (s.mode === "bridge") {
    const change = s.change ?? 0;
    const cells = rows[0] ?? [null, null];
    body = (
      <div className={cn("flex flex-col items-center gap-2 rounded-surface p-2", statusClass(statuses?.[0]))}>
        <p className="type-title tabular-nums">
          {s.start} {change < 0 ? "−" : "+"} {Math.abs(change)}
        </p>
        <div className="flex items-center gap-2">
          {["First jump", "Then"].map((name, j) => (
            <DigitBox key={name} label={name} value={cells[j]} disabled={off} onValue={(n) => setCell(0, j, n)} />
          ))}
        </div>
        {messages?.[0] ? <p className="type-body-sm">{messages[0]}</p> : null}
      </div>
    );
  } else {
    const names = s.mode === "tens-units" ? ["Tens", "Units"] : null;
    body = (
      <ol aria-label="Splits" className="flex flex-col gap-3">
        {(s.rows ?? []).map((row, i) => {
          const open = row.whole === null;
          const cells = rows[i] ?? (names ? [null, null] : open ? [...row.parts, null] : [...row.parts]);
          const strip = s.mode === "equal-strips";
          const heads = names ?? row.names;
          const part = (cell: number | null, j: number) => (
            <div key={j} className="grid justify-items-center gap-1">
              {!names && row.parts[j] !== null && row.parts[j] !== undefined ? (
                <span className="rounded-control bg-muted px-3 type-title tabular-nums">{row.parts[j]}</span>
              ) : (
                <DigitBox
                  label={`Split ${i + 1}, ${heads?.[j] ?? `part ${j + 1}`}`}
                  value={cell}
                  disabled={off}
                  onValue={(n) => setCell(i, j, n)}
                  className={strip ? "w-12" : undefined}
                />
              )}
              {heads?.[j] ? (
                <span aria-hidden className="type-caption">
                  {heads[j]}
                </span>
              ) : null}
            </div>
          );
          return (
            <li
              key={i}
              className={cn("flex flex-col items-center gap-2 rounded-surface p-2", statusClass(statuses?.[i]))}
            >
              {open ? (
                <div data-open-column className="flex flex-wrap items-center justify-center gap-2">
                  {row.parts.map((_, j) => (
                    <React.Fragment key={j}>
                      {j > 0 && <span className="type-title">+</span>}
                      {part(cells[j] ?? null, j)}
                    </React.Fragment>
                  ))}
                  <span className="type-title">=</span>
                  <DigitBox
                    label={`Split ${i + 1}, whole`}
                    value={cells[row.parts.length]}
                    disabled={off}
                    onValue={(n) => setCell(i, row.parts.length, n)}
                  />
                </div>
              ) : (
                <div data-diagram={strip ? "strip" : "bar"} className="grid max-w-full gap-0.5">
                  <span className="rounded-control border-2 border-foreground bg-muted text-center type-title tabular-nums">
                    {row.whole}
                  </span>
                  {s.mode === "complement" && row.whole !== null && row.whole <= 10 ? (
                    <Dots whole={row.whole} filled={row.parts.reduce<number>((sum, p) => sum + (p ?? 0), 0)} />
                  ) : null}
                  <div
                    className={cn(
                      "flex flex-wrap justify-center rounded-control border-2 border-foreground p-1",
                      strip ? "gap-0.5" : "gap-4",
                      // Longer strips go five to a row, so the cells can be counted.
                      strip && cells.length > 5 && "grid grid-cols-5",
                    )}
                  >
                    {cells.map(part)}
                  </div>
                </div>
              )}
              {verdict ? (
                <Bar
                  whole={open ? (cells[row.parts.length] ?? 0) : (row.whole ?? 0)}
                  parts={open ? cells.slice(0, row.parts.length) : cells}
                />
              ) : null}
              {messages?.[i] ? <p className="type-body-sm">{messages[i]}</p> : null}
            </li>
          );
        })}
      </ol>
    );
  }

  return (
    <div role="group" aria-label={label ?? s.instruction} className={cn("flex w-full flex-col gap-4", className)}>
      <BoardPrompt text={s.instruction} speaker="none" small />
      {body}
      {s.allow_impossible ? (
        <div className="flex justify-center">
          <Button
            variant="outline"
            className={cn("h-(--control-h-touch)", impossible && "border-2 border-primary bg-info-subtle")}
            aria-pressed={impossible}
            disabled={off}
            onPress={() => setResponse(impossible ? emptyPartWholeResponse(s) : { impossible: true })}
          >
            It cannot be done
          </Button>
        </div>
      ) : null}
      <CheckRow value={response} onSubmit={onSubmit} disabled={off} />
    </div>
  );
}

/** Boxes, bonds and fact rows for splitting a whole; reports a response and never judges it. */
export function PartWholeBoard(props: PartWholeBoardProps) {
  // Keyed by the question: the draft and what is picked up must not carry into the next one.
  return <Question key={JSON.stringify(props.stimulus)} {...props} />;
}
