import { BalancedRow } from "./balanced-row";
import { BoardPrompt, useHeaded } from "./board-prompt";
import { Check } from "lucide-react";
import * as React from "react";
import { Button as AriaButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { Button } from "./button";
import type { ExerciseVerdict } from "./exercise-board";
import { sceneNodeArt, scenePatterns } from "./picture-scene-art";
import { useCountAlong } from "../lib/count-along";
import { cellMark, type CellStroke } from "../lib/stroke-shapes";
import { isFinal, isUnjudged } from "../lib/verdict";
import { useSayOnShow } from "../query/clips";
import { useDraft } from "./use-draft";

// Carry on a repeating or growing pattern (`strata.maths.pattern_continue@1`). It draws the shown items and empty
// slots and reports tokens; it never judges and never learns the unit. Shaped that way because:
// - Every slot is a button, so a gap the pattern asks for (every other square) is left empty by choosing the next slot,
//   not by an "empty" tile.
// - A tap on a bank item fills the chosen slot (the first empty one when none is chosen) and moves on: one tap per
//   item. A tap on a filled slot takes it back.
// - With one slot to fill from the bank the tap is the whole answer, so it is sent at once and there is no Check. Squares
//   and strokes keep it, as a slot left empty can be their answer.
// - An item's colour is a fact of the subject ("red"), so it is drawn with that CSS colour as `ColourMixer` draws paint,
//   and its name is said too, so nothing depends on seeing it.
// - `pen` input draws in the slot: a stroke pattern's marks are recognised (`cellMark`, "?" when unsure, which the
//   server passes in the right cell). `PenCanvas` was not used: it wants a whole scene and its own toolbar per cell. The
//   bank stays, so a mark can be tapped instead; `renderPenSlot` replaces the drawing. Handwritten digits and words are
//   not read, so a pen pattern of those is tapped or typed.
// - The instruction is read aloud when it appears. After a wrong check an arrow points at the first wrong slot, the
//   shown unit lights up one item at a time and is said again; an open pattern is asked for its rule.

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

const OBJECTS = new Set(["apple", "ball", "duck", "egg", "fish", "flower", "leaf", "star"]);
const MARKS = new Set(Object.keys(STROKES));

function ObjectArt({ kind, colour, className }: { kind: string; colour?: string; className: string }) {
  const prefix = React.useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const node = { id: "n", type: "object" as const, at: [0, 0] as const, size: 90, props: { kind, colour } };
  return (
    <svg aria-hidden viewBox="-50 -50 100 100" className={className} data-object={kind}>
      {scenePatterns(prefix)}
      {sceneNodeArt({ nodes: [node] }, node, prefix)}
    </svg>
  );
}

function Face({ item, swatch = false, small = false }: { item: PatternItem; swatch?: boolean; small?: boolean }) {
  const size = small ? "size-4" : "size-9";
  // A colouring round's bank may name a colour alone; its token is not something to read.
  if (swatch && !item.shape && item.colour)
    return <span aria-hidden className="size-9 rounded-pill" style={{ backgroundColor: item.colour }} />;
  const object = !item.shape && OBJECTS.has(item.token);
  const drawable = object || item.shape !== undefined || MARKS.has(item.token);
  if (drawable && item.count !== undefined) {
    return (
      <span aria-hidden data-count={item.count} className="grid grid-cols-3 justify-items-center">
        {Array.from({ length: item.count }, (_, i) => (
          <Face key={i} item={{ ...item, count: undefined }} small />
        ))}
      </span>
    );
  }
  if (object) return <ObjectArt kind={item.token} colour={item.colour} className={size} />;
  const shape = item.shape ? SHAPE_PATHS[item.shape] : undefined;
  const stroke = STROKES[item.token];
  if (shape || stroke) {
    return (
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        className={size}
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

// The smallest repeat of what is shown: the unit, as far as the learner can see it.
function shownUnit(shown: readonly (PatternItem | null)[]): number {
  const words = shown.map((i) => (i ? patternItemName(i) : ""));
  for (let n = 1; n < words.length; n++) if (words.every((w, i) => w === words[i % n])) return n;
  return words.length;
}

/** A slot to draw a mark in; a tap (no line) is the slot's own press. */
export function DrawSlot({
  label,
  value,
  disabled,
  chosen,
  tone,
  face,
  onValue,
  onTap,
}: {
  label: string;
  value: string | null;
  disabled: boolean;
  chosen: boolean;
  tone: string;
  face: React.ReactNode;
  onValue: (next: string | null) => void;
  onTap: () => void;
}) {
  const [strokes, setStrokes] = React.useState<CellStroke[]>([]);
  const [live, setLive] = React.useState<CellStroke>([]);
  const drawing = React.useRef<{ id: number; points: [number, number][]; moved: boolean } | null>(null);
  const pen = React.useRef(false);
  const swallow = React.useRef(false);
  // A slot that locks mid-line takes nothing from it.
  React.useEffect(() => {
    if (!disabled) return;
    drawing.current = null;
    setLive([]);
  }, [disabled]);
  // A value taken back or tapped in from the bank is no longer what was drawn.
  const size = React.useRef(56);
  const kept = value !== null && strokes.length > 0 && value === cellMark(strokes, size.current);
  const at = (e: React.PointerEvent): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect();
    if (r.width) size.current = r.width;
    return [e.clientX - r.left, e.clientY - r.top];
  };
  return (
    <div
      className="touch-none"
      data-draw-slot
      onPointerDownCapture={(e) => {
        swallow.current = false;
        if (disabled || e.button > 0) return;
        if (e.pointerType === "pen") pen.current = true;
        else if (e.pointerType === "touch" && pen.current) return;
        drawing.current = { id: e.pointerId, points: [at(e)], moved: false };
      }}
      onPointerMove={(e) => {
        const d = drawing.current;
        if (!d || d.id !== e.pointerId) return;
        d.points.push(at(e));
        const [x0, y0] = d.points[0]!;
        if (!d.moved && d.points.some(([x, y]) => Math.hypot(x - x0, y - y0) > 6)) {
          d.moved = true;
          // Only now: captured at the press, a tap's click would go to this wrapper, past the slot's button.
          e.currentTarget.setPointerCapture?.(e.pointerId);
        }
        if (d.moved) setLive([...d.points]);
      }}
      onPointerUp={(e) => {
        if (e.pointerType === "pen") pen.current = false;
        const d = drawing.current;
        if (!d || d.id !== e.pointerId) return;
        drawing.current = null;
        setLive([]);
        if (!d.moved) return;
        swallow.current = true;
        if (disabled) return;
        const next = [...(kept ? strokes : []), d.points];
        setStrokes(next);
        onValue(cellMark(next, size.current));
      }}
      onPointerCancel={(e) => {
        if (e.pointerType === "pen") pen.current = false;
        drawing.current = null;
        setLive([]);
      }}
      onClickCapture={(e) => {
        if (!swallow.current) return;
        swallow.current = false;
        e.stopPropagation();
        e.preventDefault();
      }}
    >
      <AriaButton
        aria-label={label}
        aria-pressed={chosen}
        isDisabled={disabled}
        onClick={() => {
          setStrokes([]);
          onTap();
        }}
        className={cn(CELL, "relative cursor-pointer border-2", tone, chosen && "ring-2 ring-primary")}
      >
        {!kept && !live.length && face}
        {(kept || live.length > 0) && (
          <svg aria-hidden data-ink className="pointer-events-none absolute inset-0 size-full">
            {[...(kept ? strokes : []), live].map((s, i) => (
              <polyline
                key={i}
                points={s.join(" ")}
                fill="none"
                strokeWidth={3}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="stroke-foreground"
              />
            ))}
          </svg>
        )}
      </AriaButton>
    </div>
  );
}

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
  const off = disabled || isFinal(verdict);
  // A colouring round's token is a placeholder; the colour is the whole name.
  const named = (item: PatternItem | null) =>
    stimulus.input === "colour" && item?.colour && !item.shape ? item.colour : patternItemName(item);
  const [active, setActive] = React.useState<{ row: number; slot: number } | null>(null);
  const custom = stimulus.input === "pen" && renderPenSlot !== undefined;
  const marks = stimulus.bank.length > 0 && stimulus.bank.every((b) => MARKS.has(b.token) && !b.shape);
  const draw = stimulus.input === "pen" && !custom && marks;
  // With nothing to draw or tap, a pen answer is typed rather than impossible.
  const typed = stimulus.input === "type" || (stimulus.input === "pen" && !custom && !stimulus.bank.length);
  const grid = stimulus.mode === "strokes" || stimulus.mode === "cells";
  const atOnce =
    onSubmit !== undefined &&
    stimulus.rows.length === 1 &&
    stimulus.rows[0]!.ask === 1 &&
    !typed &&
    !custom &&
    !draw &&
    !grid;
  const headed = useHeaded(stimulus.instruction);
  useSayOnShow(headed ? null : stimulus.instruction);
  const wrong = !!verdict && !verdict.correct && !isUnjudged(verdict);
  const flat = verdict?.item_statuses?.indexOf("wrong") ?? -1;
  let point: { row: number; slot: number } | null = null;
  for (let r = 0, before = 0; flat >= 0 && r < stimulus.rows.length; before += stimulus.rows[r]!.ask, r++)
    if (flat < before + stimulus.rows[r]!.ask) {
      point = { row: r, slot: flat - before };
      break;
    }
  const replayRow = wrong && stimulus.mode !== "open" ? (point?.row ?? 0) : -1;
  const unit = replayRow >= 0 ? shownUnit(stimulus.rows[replayRow]!.shown) : 0;
  const counted = useCountAlong(unit, replayRow >= 0 ? `${replayRow}:${flat}` : null, 800);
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
    if (atOnce) {
      // After a miss the slot is full: another tap is another answer in the same slot.
      const sent = { rows: [[token]] };
      setAnswer(sent);
      onSubmit(sent);
      return;
    }
    const at = active ?? firstEmpty();
    if (!at) return;
    put(at.row, at.slot, token);
    const next = at.slot + 1;
    setActive(next < stimulus.rows[at.row]!.ask ? { row: at.row, slot: next } : null);
  };
  // An open pattern has no right answer to replay: the question is the rule, whatever the verdict.
  const said =
    verdict?.item_messages?.[0] ??
    (stimulus.mode === "open" && verdict && !verdict.correct
      ? "What is your rule?"
      : unit
        ? `Say it with me: ${stimulus.rows[replayRow]!.shown.slice(0, unit).map(named).join(", ")}\u2026`
        : undefined);
  useSayOnShow(said);
  const tone =
    verdict && !isUnjudged(verdict)
      ? verdict.correct
        ? "border-success bg-success-subtle"
        : "border-danger bg-danger-subtle"
      : "border-dashed border-foreground bg-card";

  return (
    <section aria-label={label} className={cn("grid min-w-0 justify-items-center gap-4", className)}>
      <BoardPrompt text={stimulus.instruction} />
      {stimulus.rows.map((row, r) => (
        <BalancedRow key={r} label={`Row ${r + 1}`} unit={shownUnit(row.shown)} gap={grid ? "gap-0.5" : "gap-2"}>
          {row.shown.map((item, i) => (
            <span
              key={`s${i}`}
              role="img"
              aria-label={named(item)}
              data-saying={(r === replayRow && i === counted - 1) || undefined}
              className={cn(
                CELL,
                "border border-border bg-muted",
                grid && "rounded-none border-foreground",
                r === replayRow && i === counted - 1 && "beckon border-2 border-primary bg-info-subtle",
              )}
            >
              {item && <Face item={item} swatch={stimulus.input === "colour"} />}
            </span>
          ))}
          {Array.from({ length: row.ask }, (_, i) => {
            const token = answer.rows[r]?.[i] ?? null;
            const item = token === null ? null : (byToken.get(token) ?? { token });
            const name = `Row ${r + 1}, space ${i + 1}, ${named(item)}`;
            const pointed = point?.row === r && point.slot === i;
            const arrow = pointed && (
              <span aria-hidden data-pointer className="beckon text-center type-title text-danger">
                ↑
              </span>
            );
            if (custom)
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
                  inputMode={row.shown.every((t) => t === null || /^\d+$/.test(t.token)) ? "numeric" : undefined}
                  onChange={(e) => put(r, i, e.target.value === "" ? null : e.target.value)}
                  className={cn(CELL, "w-16 border-2 text-center type-title tabular-nums", tone)}
                />
              );
            const chosen = active?.row === r && active.slot === i;
            const tap = () => {
              if (token !== null) put(r, i, null);
              setActive({ row: r, slot: i });
            };
            const face = item && <Face item={item} swatch={stimulus.input === "colour"} />;
            if (draw)
              return (
                <span key={`a${i}`} className="grid">
                  <DrawSlot
                    label={token === "?" ? `Row ${r + 1}, space ${i + 1}, a mark` : name}
                    value={token}
                    disabled={off}
                    chosen={chosen}
                    tone={cn(tone, grid && "rounded-none")}
                    face={face}
                    onValue={(next) => put(r, i, next)}
                    onTap={tap}
                  />
                  {arrow}
                </span>
              );
            return (
              <span key={`a${i}`} className="grid">
                <AriaButton
                  aria-label={pointed ? `${name}, look here` : name}
                  aria-pressed={chosen}
                  isDisabled={off}
                  onClick={tap}
                  className={cn(
                    CELL,
                    "press cursor-pointer border-2",
                    tone,
                    grid && "rounded-none",
                    chosen && "ring-2 ring-primary",
                  )}
                >
                  {face}
                </AriaButton>
                {arrow}
              </span>
            );
          })}
        </BalancedRow>
      ))}
      {said && <p className="type-body text-center">{said}</p>}
      {!typed && !custom && (
        <BalancedRow label="Choices">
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
        </BalancedRow>
      )}
      {onSubmit && !atOnce && (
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
