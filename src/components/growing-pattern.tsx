import * as React from "react";
import { Button as AriaButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { isUnjudged } from "../lib/verdict";
import { useSayOnShow } from "../query/clips";
import { DragGhost } from "./drag-ghost";
import type { ExerciseVerdict } from "./exercise-board";
import { usePenGuard } from "./gesture";
import { GrowingPieceArt, growingPieceName, growingPieceShape, type GrowingPiece } from "./growing-pieces";
import { RuleChips, RuleWalk, type RuleStep } from "./growing-rule";
import { DrawSlot } from "./pattern-continue";
import { CheckRow, useBoardValue } from "./rule-parts";
import { SayAgain } from "./say-again";
import { usePickPlace } from "./use-pick-place";
import { WriteNumber } from "./write-number";

// Patterns that grow, change one thing at a time, follow a rule or are the learner's own
// (`strata.maths.growing_pattern@1`, learning-research spec `growing-patterns`). Shaped that way because:
// - Runs and units are never marked or spaced apart: a row is one strip.
// - A bank thing fills the chosen slot (or the first empty one), or is dragged into any slot; a tap on a filled slot
//   takes it back. Sticks and circles may instead be drawn in a slot, read as `PatternContinue` reads them.
// - Differences are written in boxes under the gaps; numbers may be written by hand too.
// - Shading is a tap on a shape already drawn, and again to clear it.
// - After a wrong check the learner's own row is pointed at (the first pair that does not change exactly one thing) or
//   their rule is run step by step. The board never learns a run, a difference or what changes.

/** `strata.maths.growing_pattern@1` stimulus payload. */
export type GrowingPatternStimulus = {
  kind: "growing_pattern";
  mode: "runs" | "differences" | "attributes" | "one_change" | "rule" | "free" | "explicit" | "shade";
  prompt: string;
  instruction?: string;
  rows?: readonly { shown: readonly string[]; ask: number }[];
  bank?: readonly (string | GrowingPiece)[];
  ask_diffs?: boolean;
  length?: number;
  rule_entry?: "none" | "steps";
  count_of?: string;
  cells?: number;
  shaded?: readonly number[];
};

/** The response `check()` reads; which fields depends on the mode. */
export type GrowingPatternResponse = {
  rows?: (string | null)[][];
  diffs?: (string | null)[][];
  rules?: RuleStep[][];
  count?: number | null;
  shaded?: number[];
};

/** Props of `GrowingPatternBoard`. */
export type GrowingPatternBoardProps = {
  stimulus: GrowingPatternStimulus;
  value?: GrowingPatternResponse;
  onChange?: (next: GrowingPatternResponse) => void;
  onSubmit?: (response: GrowingPatternResponse) => void;
  verdict?: ExerciseVerdict | null;
  disabled?: boolean;
  label?: string;
  className?: string;
};

const CELL = "flex size-12 shrink-0 items-center justify-center rounded-control";
const SLOT = "border-2 border-dashed border-foreground bg-card";
// The mark a drawing is read as, for the two things that can be drawn.
const DRAWN: Record<string, readonly string[]> = { line: ["|", "line"], hoop: ["0", "o", "hoop"] };

const numeric = (s: GrowingPatternStimulus) => s.mode === "differences" || s.mode === "rule";
// `one_change` sends the piece already laid back in its row; the others send only what was asked for.
const offset = (s: GrowingPatternStimulus, r: number) =>
  s.mode === "one_change" ? (s.rows?.[r]?.shown.length ?? 0) : 0;

function emptyResponse(s: GrowingPatternStimulus): GrowingPatternResponse {
  if (s.mode === "shade") return { shaded: [] };
  const rows = (s.rows ?? []).map((row, r) => [
    ...row.shown.slice(0, offset(s, r)),
    ...Array<string | null>(row.ask).fill(null),
  ]);
  const first = s.rows?.[0];
  return {
    rows,
    ...(s.ask_diffs && first ? { diffs: [Array<string | null>(first.shown.length + first.ask - 1).fill(null)] } : {}),
    ...(s.mode === "rule" && s.rule_entry === "steps" ? { rules: rows.map((): RuleStep[] => []) } : {}),
  };
}

/** The first pair of a `one_change` row that does not change exactly one of shape, colour and size. */
function firstFailing(row: readonly (string | null)[], bank: readonly GrowingPiece[]) {
  for (let i = 0; i + 1 < row.length; i++) {
    const [a, b] = [bank.find((p) => p.id === row[i]), bank.find((p) => p.id === row[i + 1])];
    if (!a || !b) continue;
    const changes = [growingPieceShape(a) !== growingPieceShape(b), a.colour !== b.colour, a.size !== b.size].filter(
      Boolean,
    ).length;
    if (changes !== 1) return { at: i, changes };
  }
  return null;
}

const plural = (mark: string) => `How many ${mark}s did you write?`;

function Question({
  stimulus: s,
  value,
  onChange,
  onSubmit,
  verdict = null,
  disabled = false,
  label,
  className,
}: GrowingPatternBoardProps) {
  const [response, setResponse] = useBoardValue<GrowingPatternResponse>(value, () => emptyResponse(s), onChange);
  const off = disabled || !!verdict;
  const wrong = !!verdict && !verdict.correct && !isUnjudged(verdict);
  const said = s.instruction ?? s.prompt;
  useSayOnShow(said);
  const guard = usePenGuard();
  const pieces = (s.bank ?? []).filter((b): b is GrowingPiece => typeof b !== "string");
  const bank = (s.bank ?? []).map((b) => (typeof b === "string" ? b : b.id));
  const nameOf = (token: string) => {
    const piece = pieces.find((p) => p.id === token);
    return piece ? growingPieceName(piece) : token;
  };
  const face = (token: string) => {
    const piece = pieces.find((p) => p.id === token);
    return piece ? (
      <GrowingPieceArt piece={piece} />
    ) : (
      <span aria-hidden className="type-title tabular-nums">
        {token}
      </span>
    );
  };
  const rows = (s.rows ?? []).map((row, r) =>
    Array.from({ length: row.ask + offset(s, r) }, (_, i) => response.rows?.[r]?.[i] ?? null),
  );
  const put = (r: number, i: number, token: string | null) =>
    setResponse({
      ...response,
      rows: rows.map((row, j) => (j === r ? row.map((x, k) => (k === i ? token : x)) : row)),
    });
  const [active, setActive] = React.useState<{ r: number; i: number } | null>(null);
  const [writing, setWriting] = React.useState<{ diff: boolean; r: number; i: number } | null>(null);
  const pp = usePickPlace({
    locked: off,
    onDrop: (token, target) => {
      const [r, i] = target.split(",").map(Number) as [number, number];
      put(r, i, token);
    },
  });
  const choose = (token: string) => {
    const at = active ?? rows.flatMap((row, r) => row.flatMap((x, i) => (x === null ? [{ r, i }] : []))).at(0) ?? null;
    if (!at) return;
    put(at.r, at.i, token);
    setActive(at.i + 1 < rows[at.r]!.length ? { r: at.r, i: at.i + 1 } : null);
  };
  const diffs = response.diffs?.[0] ?? [];
  const writeAt = (diff: boolean, r: number, i: number, text: string | null) => {
    if (!diff) return put(r, i, text);
    const length = (s.rows?.[0]?.shown.length ?? 0) + (s.rows?.[0]?.ask ?? 0) - 1;
    setResponse({ ...response, diffs: [Array.from({ length }, (_, k) => (k === i ? text : (diffs[k] ?? null)))] });
  };
  const field = (diff: boolean, r: number, i: number, value: string | null, name: string) => (
    <input
      aria-label={name}
      inputMode={numeric(s) || diff ? "numeric" : undefined}
      autoComplete="off"
      value={value ?? ""}
      disabled={off}
      maxLength={numeric(s) || diff ? 7 : 24}
      onFocus={() => setWriting({ diff, r, i })}
      onChange={(e) => {
        const text = numeric(s) || diff ? e.target.value.replace(/[^\d\-\u2212]/g, "") : e.target.value;
        writeAt(diff, r, i, text === "" ? null : text);
      }}
      className={cn(
        "h-(--control-h-touch) rounded-control text-center type-title tabular-nums",
        numeric(s) || diff ? "w-16" : "w-40",
        SLOT,
      )}
    />
  );
  const marks = bank.length > 0 && bank.every((b) => Object.values(DRAWN).some((t) => t.includes(b)));
  const failing = wrong && s.mode === "one_change" ? firstFailing(rows[0] ?? [], pieces) : null;

  const slot = (r: number, i: number, at: number) => {
    const token = rows[r]![at]!;
    const name = `Row ${r + 1}, space ${i + 1}, ${token === null ? "empty" : token === "?" ? "a mark" : nameOf(token)}`;
    const chosen = active?.r === r && active.i === at;
    const tap = () => {
      if (token !== null) put(r, at, null);
      setActive({ r, i: at });
    };
    const target = pp.target(`${r},${at}`);
    return (
      <span
        key={`a${i}`}
        ref={target.ref}
        data-over={target["data-over"]}
        className="rounded-control data-[over]:ring-4 data-[over]:ring-primary"
      >
        {marks ? (
          <DrawSlot
            label={name}
            // The mark as the reader names it, or the slot would not know its own drawing and would print the token.
            value={Object.keys(DRAWN).find((m) => DRAWN[m]!.includes(token ?? "")) ?? token}
            disabled={off}
            chosen={chosen}
            tone={cn(CELL, SLOT)}
            face={token !== null && face(token)}
            onValue={(mark) => {
              const drawn = mark === null ? undefined : bank.find((b) => DRAWN[mark]?.includes(b));
              put(r, at, mark === null ? null : (drawn ?? "?"));
            }}
            onTap={tap}
          />
        ) : (
          <AriaButton
            aria-label={name}
            aria-pressed={chosen}
            isDisabled={off}
            onClick={tap}
            className={cn(CELL, SLOT, "press cursor-pointer", chosen && "ring-2 ring-primary")}
          >
            {token !== null && <span className="enter-moment">{face(token)}</span>}
          </AriaButton>
        )}
      </span>
    );
  };

  const printed = (token: string, key: string, marked = false) => (
    <span
      key={key}
      role="img"
      aria-label={marked ? `${nameOf(token)}, look here` : nameOf(token)}
      className={cn(CELL, "border border-border bg-muted", marked && "beckon border-2 border-danger")}
    >
      {face(token)}
    </span>
  );

  let body: React.ReactNode;
  if (s.mode === "shade") {
    const given = new Set(s.shaded ?? []);
    const mine = new Set(response.shaded ?? []);
    body = (
      <div role="group" aria-label="Shapes" className="flex max-w-full flex-wrap justify-center gap-1">
        {Array.from({ length: s.cells ?? 0 }, (_, c) => {
          const shaded = given.has(c) || mine.has(c);
          return (
            <AriaButton
              key={c}
              aria-label={`Shape ${c + 1}, ${given.has(c) ? "already shaded" : shaded ? "shaded" : "not shaded"}`}
              aria-pressed={shaded}
              isDisabled={off || given.has(c)}
              onClick={() =>
                setResponse({
                  shaded: (mine.has(c) ? [...mine].filter((x) => x !== c) : [...mine, c]).sort((a, b) => a - b),
                })
              }
              className={cn(
                CELL,
                "press cursor-pointer rounded-none border-2 border-foreground transition-state",
                shaded ? "bg-foreground" : "bg-card",
              )}
            />
          );
        })}
      </div>
    );
  } else if (s.mode === "differences") {
    const row = s.rows![0]!;
    const count = row.shown.length + row.ask;
    body = (
      <div role="group" aria-label="Numbers" className="flex max-w-full flex-wrap justify-center gap-y-3">
        {Array.from({ length: count }, (_, i) => (
          <span key={i} className="grid w-32 grid-cols-2 items-start justify-items-center gap-y-1">
            {i < row.shown.length ? (
              <span className="flex h-(--control-h-touch) items-center type-title tabular-nums">{row.shown[i]}</span>
            ) : (
              field(false, 0, i - row.shown.length, rows[0]![i - row.shown.length]!, `Number ${i + 1}`)
            )}
            <span />
            {s.ask_diffs && i + 1 < count && (
              // Under the gap between this number and the next.
              <span className="col-start-2">
                {field(true, 0, i, diffs[i] ?? null, `Difference from number ${i + 1} to number ${i + 2}`)}
              </span>
            )}
          </span>
        ))}
      </div>
    );
  } else {
    body = (
      <>
        {(s.rows ?? []).map((row, r) => (
          <div key={r} className="grid max-w-full justify-items-center gap-2">
            <div role="group" aria-label={`Row ${r + 1}`} className="flex max-w-full flex-wrap justify-center gap-1">
              {row.shown.map((token, i) =>
                numeric(s) || s.mode === "explicit" ? (
                  <span
                    key={`s${i}`}
                    className="flex min-h-(--control-h-touch) items-center px-2 type-title tabular-nums"
                  >
                    {token}
                  </span>
                ) : (
                  printed(token, `s${i}`, failing !== null && (failing.at === i || failing.at + 1 === i))
                ),
              )}
              {Array.from({ length: row.ask }, (_, i) => {
                const at = i + offset(s, r);
                const token = rows[r]![at]!;
                if (numeric(s) || s.mode === "explicit")
                  return (
                    <React.Fragment key={`a${i}`}>
                      {field(false, r, at, token, `Row ${r + 1}, space ${i + 1}`)}
                    </React.Fragment>
                  );
                return failing && (failing.at === at || failing.at + 1 === at) ? (
                  <span key={`a${i}`} data-failing className="beckon rounded-control ring-4 ring-danger">
                    {slot(r, i, at)}
                  </span>
                ) : (
                  slot(r, i, at)
                );
              })}
            </div>
            {s.mode === "rule" && s.rule_entry === "steps" && (
              <>
                <RuleChips
                  name={`row ${r + 1}`}
                  steps={response.rules?.[r] ?? []}
                  disabled={off}
                  onSteps={(next) =>
                    setResponse({
                      ...response,
                      rules: rows.map((_, j) => (j === r ? next : (response.rules?.[j] ?? []))),
                    })
                  }
                />
                {wrong && (
                  <RuleWalk line={[...row.shown, ...rows[r]!.map((x) => x ?? "")]} steps={response.rules?.[r] ?? []} />
                )}
              </>
            )}
          </div>
        ))}
        {failing && (
          <p role="status" className="type-body">
            {failing.changes === 0
              ? "These two are the same. Change one thing."
              : "These two change more than one thing."}
          </p>
        )}
      </>
    );
  }

  const byHand = numeric(s);
  return (
    <div
      role="group"
      aria-label={label ?? "Carry on the pattern"}
      className={cn("grid min-w-0 justify-items-center gap-4", className)}
      {...guard}
    >
      <div className="flex items-center gap-2">
        <p className="type-heading">{said}</p>
        <SayAgain text={said} />
      </div>
      {body}
      {bank.length > 0 && (
        <div role="group" aria-label="Choices" className="flex flex-wrap justify-center gap-2">
          {bank.map((token) => (
            <span key={token} onPointerDownCapture={pp.source(token).onPointerDown} className="flex touch-none">
              <AriaButton
                aria-label={nameOf(token)}
                isDisabled={off}
                onClick={() => !pp.dragged() && choose(token)}
                className={cn(CELL, "press cursor-grab border border-border bg-card hover:bg-accent")}
              >
                {face(token)}
              </AriaButton>
            </span>
          ))}
        </div>
      )}
      <DragGhost drag={pp.drag}>
        {(token) => <span className={cn(CELL, "border-2 border-primary bg-card")}>{face(token)}</span>}
      </DragGhost>
      {s.count_of !== undefined && (
        <label className="flex items-center gap-2 type-body">
          {plural(s.count_of)}
          <input
            inputMode="numeric"
            autoComplete="off"
            value={response.count ?? ""}
            disabled={off}
            maxLength={2}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, "");
              setResponse({ ...response, count: digits === "" ? null : Number(digits) });
            }}
            className={cn("h-(--control-h-touch) w-16 rounded-control text-center type-title", SLOT)}
          />
        </label>
      )}
      {byHand && (
        <WriteNumber
          into={
            writing
              ? writing.diff
                ? `difference ${writing.i + 1}`
                : `row ${writing.r + 1}, number ${writing.i + 1}`
              : null
          }
          disabled={off}
          onUse={(digits) => writing && writeAt(writing.diff, writing.r, writing.i, digits)}
        />
      )}
      <CheckRow value={response} onSubmit={onSubmit} disabled={off} />
    </div>
  );
}

/** Patterns that grow, change one thing, follow a rule or are one's own; reports a response and never judges it. */
export function GrowingPatternBoard(props: GrowingPatternBoardProps) {
  // Keyed by the question: the chosen slot and what is picked up must not carry into the next one.
  return <Question key={JSON.stringify(props.stimulus)} {...props} />;
}
