import { Check } from "lucide-react";
import * as React from "react";
import { Button as AriaButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { Button } from "./button";
import type { ExerciseVerdict } from "./exercise-board";
import { SayAgain } from "./say-again";
import { isUnjudged } from "../lib/verdict";
import { useDraft } from "./use-draft";

// Carry on a repeating or growing pattern (`strata.maths.pattern_continue@1`). It draws the shown items and empty
// slots and reports tokens; it never judges and never learns the unit. Shaped that way because:
// - Every slot is a button, so a gap the pattern asks for (every other square) is left empty by choosing the next slot,
//   not by an "empty" tile.
// - A tap on a bank item fills the chosen slot (the first empty one when none is chosen) and moves on: one tap per
//   item. A tap on a filled slot takes it back.
// - An item's colour is a fact of the subject ("red"), so it is drawn with that CSS colour as `ColourMixer` draws paint,
//   and its name is said too, so nothing depends on seeing it.
// - `pen` input is pen-canvas's: pass `renderPenSlot` to draw in a slot; without it the bank is used, which is the
//   same answer by tapping.

/** One item of a pattern, as `strata.maths.pattern_continue@1` sends it. */
export type PatternItem = { token: string; colour?: string; shape?: string; count?: number };

/** `strata.maths.pattern_continue@1` stimulus payload. */
export type PatternContinueStimulus = {
  kind: "pattern_continue";
  mode: "objects" | "strokes" | "cells" | "tokens" | "open";
  input: "choose" | "type" | "colour" | "pen";
  instruction: string;
  rows: readonly { shown: readonly (PatternItem | null)[]; ask: number }[];
  bank: readonly PatternItem[];
};

/** `strata.maths.pattern_continue@1` response. */
export type PatternContinueResponse = { rows: (string | null)[][] };

const SHAPE_PATHS: Record<string, React.ReactNode> = {
  circle: <circle cx="12" cy="12" r="9" />,
  square: <rect x="3" y="3" width="18" height="18" />,
  triangle: <path d="M12 3 22 21H2Z" />,
  star: <path d="m12 2 3 7 7 .6-5.3 4.7 1.6 7.2L12 17.7 5.7 21.5l1.6-7.2L2 9.6 9 9Z" />,
  nut: <path d="M12 3c6 0 8 4 8 8 0 6-4 10-8 10S4 17 4 11c0-4 2-8 8-8Zm-7 4h14" />,
  pebble: <ellipse cx="12" cy="14" rx="10" ry="7" />,
};

const STROKES: Record<string, React.ReactNode> = {
  line: <path d="M12 3v18" />,
  cross: <path d="M5 5l14 14M19 5 5 19" />,
  dot: <circle cx="12" cy="12" r="3" fill="currentColor" />,
  hoop: <circle cx="12" cy="12" r="8" fill="none" />,
  wave: <path d="M3 12c3-6 6 6 9 0s6-6 9 0" />,
};

/** The words for an item: its colour and shape where it has them, else its token. */
export function patternItemName(item: PatternItem | null): string {
  if (item === null) return "empty";
  if (item.shape) return item.colour ? `${item.colour} ${item.shape}` : item.shape;
  const words = item.count === undefined ? item.token : `${item.count} ${item.token}`;
  return item.colour && item.colour !== item.token ? `${item.colour} ${words}` : words;
}

function Face({ item, swatch = false }: { item: PatternItem; swatch?: boolean }) {
  // A colouring round's bank may name a colour alone; its token is not something to read.
  if (swatch && !item.shape && item.colour)
    return <span aria-hidden className="size-9 rounded-pill" style={{ backgroundColor: item.colour }} />;
  const shape = item.shape ? SHAPE_PATHS[item.shape] : undefined;
  const stroke = STROKES[item.token];
  if (shape || stroke) {
    return (
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        className="size-9"
        style={item.colour ? { color: item.colour } : undefined}
        stroke="currentColor"
        strokeWidth={2}
        fill={shape ? "currentColor" : "none"}
        strokeLinecap="round"
      >
        {shape ?? stroke}
      </svg>
    );
  }
  return (
    <span aria-hidden className="type-title tabular-nums" style={item.colour ? { color: item.colour } : undefined}>
      {item.count ?? item.token}
    </span>
  );
}

const CELL = "flex size-14 shrink-0 items-center justify-center rounded-control";

/** Props of `PatternContinueBoard`. */
export type PatternContinueBoardProps = {
  stimulus: PatternContinueStimulus;
  value?: PatternContinueResponse;
  onChange?: (next: PatternContinueResponse) => void;
  onSubmit?: (response: PatternContinueResponse) => void;
  verdict?: ExerciseVerdict | null;
  disabled?: boolean;
  /** Draws a pen-canvas in a slot for `pen` input; report the cell's token (`"?"` if unrecognised). */
  renderPenSlot?: (slot: {
    label: string;
    value: string | null;
    disabled: boolean;
    onValue: (next: string | null) => void;
  }) => React.ReactNode;
  label?: string;
  className?: string;
};

function Question({
  stimulus,
  value,
  onChange,
  onSubmit,
  verdict,
  disabled = false,
  renderPenSlot,
  label = "Carry on the pattern",
  className,
}: PatternContinueBoardProps) {
  const blank = () => ({ rows: stimulus.rows.map((r) => Array<string | null>(r.ask).fill(null)) });
  const [draft, setAnswer] = useDraft<PatternContinueResponse>(value, blank, onChange);
  // A supplied answer may be shorter than the question.
  const answer = {
    rows: stimulus.rows.map((r, i) => Array.from({ length: r.ask }, (_, k) => draft.rows[i]?.[k] ?? null)),
  };
  const off = disabled || !!verdict;
  // A colouring round's token is a placeholder; the colour is the whole name.
  const named = (item: PatternItem | null) =>
    stimulus.input === "colour" && item?.colour && !item.shape ? item.colour : patternItemName(item);
  const [active, setActive] = React.useState<{ row: number; slot: number } | null>(null);
  const typed = stimulus.input === "type";
  const pen = stimulus.input === "pen" && renderPenSlot !== undefined;
  const byToken = new Map(stimulus.bank.map((b) => [stimulus.input === "colour" ? b.colour! : b.token, b]));
  const put = (row: number, slot: number, token: string | null) => {
    const rows = answer.rows.map((r) => [...r]);
    rows[row]![slot] = token;
    setAnswer({ rows });
  };
  const firstEmpty = () => {
    for (let row = 0; row < answer.rows.length; row++) {
      const slot = answer.rows[row]!.indexOf(null);
      if (slot >= 0) return { row, slot };
    }
    return null;
  };
  const choose = (token: string) => {
    const at = active ?? firstEmpty();
    if (!at) return;
    put(at.row, at.slot, token);
    const next = at.slot + 1;
    setActive(next < stimulus.rows[at.row]!.ask ? { row: at.row, slot: next } : null);
  };
  const tone =
    verdict && !isUnjudged(verdict)
      ? verdict.correct
        ? "border-success bg-success-subtle"
        : "border-danger bg-danger-subtle"
      : "border-dashed border-foreground bg-card";

  return (
    <section aria-label={label} className={cn("grid min-w-0 justify-items-center gap-4", className)}>
      <div className="flex items-center gap-2">
        <p className="type-heading">{stimulus.instruction}</p>
        <SayAgain text={stimulus.instruction} />
      </div>
      {stimulus.rows.map((row, r) => (
        <div
          key={r}
          role="group"
          aria-label={`Row ${r + 1}`}
          className="flex max-w-full flex-wrap justify-center gap-2"
        >
          {row.shown.map((item, i) => (
            <span
              key={`s${i}`}
              role="img"
              aria-label={named(item)}
              className={cn(CELL, "border border-border bg-muted")}
            >
              {item && <Face item={item} swatch={stimulus.input === "colour"} />}
            </span>
          ))}
          {Array.from({ length: row.ask }, (_, i) => {
            const token = answer.rows[r]?.[i] ?? null;
            const item = token === null ? null : (byToken.get(token) ?? { token });
            const name = `Row ${r + 1}, space ${i + 1}, ${named(item)}`;
            if (pen)
              return (
                <span key={`a${i}`} className={cn(CELL, "border-2", tone)}>
                  {renderPenSlot({
                    label: name,
                    value: token,
                    disabled: off,
                    onValue: (next) => !off && put(r, i, next),
                  })}
                </span>
              );
            if (typed)
              return (
                <input
                  key={`a${i}`}
                  aria-label={`Row ${r + 1}, space ${i + 1}`}
                  value={token ?? ""}
                  disabled={off}
                  maxLength={12}
                  onChange={(e) => put(r, i, e.target.value === "" ? null : e.target.value)}
                  className={cn(CELL, "w-16 border-2 text-center type-title tabular-nums", tone)}
                />
              );
            const chosen = active?.row === r && active.slot === i;
            return (
              <AriaButton
                key={`a${i}`}
                aria-label={name}
                aria-pressed={chosen}
                isDisabled={off}
                onClick={() => {
                  if (token !== null) put(r, i, null);
                  setActive({ row: r, slot: i });
                }}
                className={cn(CELL, "press cursor-pointer border-2", tone, chosen && "ring-2 ring-primary")}
              >
                {item && <Face item={item} />}
              </AriaButton>
            );
          })}
        </div>
      ))}
      {!typed && !pen && (
        <div role="group" aria-label="Choices" className="flex flex-wrap justify-center gap-2">
          {stimulus.bank.map((b) => {
            const token = stimulus.input === "colour" ? b.colour! : b.token;
            return (
              <AriaButton
                key={token}
                aria-label={stimulus.input === "colour" ? b.colour! : patternItemName(b)}
                isDisabled={off}
                onClick={() => choose(token)}
                className={cn(CELL, "press cursor-pointer border border-border bg-card hover:bg-accent")}
              >
                {stimulus.input === "colour" ? (
                  <span aria-hidden className="size-9 rounded-pill" style={{ backgroundColor: b.colour }} />
                ) : (
                  <Face item={b} />
                )}
              </AriaButton>
            );
          })}
        </div>
      )}
      {onSubmit && (
        <Button variant="default" size="lg" disabled={off} onPress={() => onSubmit(answer)}>
          <Check aria-hidden />
          Check
        </Button>
      )}
    </section>
  );
}

/** A pattern with empty slots to fill from a bank, by typing, or by pen. */
export function PatternContinueBoard(props: PatternContinueBoardProps) {
  // Keyed by the question: the draft and what is picked up must not carry into the next one.
  return <Question key={JSON.stringify(props.stimulus)} {...props} />;
}
