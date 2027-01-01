import { ArrowLeft, ArrowRight } from "lucide-react";
import * as React from "react";
import { Button as AriaButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { useClips } from "../query/clips";
import { useSpeech } from "../lib/speech";
import { isFinal, isUnjudged } from "../lib/verdict";
import { Chip, NumberKeys, toggled } from "./answer-chips";
import { OrderSlots } from "./order-slots";
import { StepMark } from "./step-mark";
import { useWalk } from "./use-walk";
import { PictureScene } from "./picture-scene";
import { QuestionFrame, type QuestionBoardProps } from "./question-frame";
import { useDraft } from "./use-draft";

// Where things are and in what order (`strata.maths.position_ordinal@1`): a line, rows, a picture, a table or cards. It
// draws the frame the question uses and reports a tap, a number, a side or an order with the events that led there.
// Ordering is a drag to a place or tap a card then a place (a full place swaps), so it works by key, finger and pen
// alike. A figure says its name when tapped. In a question about someone's own side their hands are marked. Once
// judged, the counting is walked from the end the question names, one thing at a time. It never judges.

/** One thing in a position picture. */
export type PositionOrdinalItem = {
  id: string;
  name: string;
  kind: string;
  row: number;
  col: number;
  region: string | null;
  facing: "left" | "right" | "front" | null;
  tags?: readonly string[];
};

/** `strata.maths.position_ordinal@1` stimulus. */
export type PositionOrdinalStimulus = {
  kind: "position_ordinal";
  op: string;
  layout: "line" | "rows" | "grid" | "scene" | "seats" | "cards";
  items: readonly PositionOrdinalItem[];
  prompt: string;
  instruction: string;
  answer: "ids" | "n" | "side" | "order" | "colours";
  /** `side` is one of nine regions, not left or right. */
  regions: boolean;
  multiple: boolean;
  front: "left" | "right" | null;
  frame: "viewer" | "subject";
  colours: readonly string[];
  hide_after_s: number | null;
  /** What the question states, for the feedback's counting. */
  ask?: {
    from: string | null;
    ref: readonly string[];
    direction: string | null;
    filter: string | null;
    picks: readonly { colour: string; from: string }[];
  };
};

/** One interaction with a position board. */
export type PositionOrdinalEvent = {
  t: number;
  input: "touch" | "pen";
  type: "select" | "deselect" | "place" | "swap" | "undo" | "reveal_end" | "submit";
  item?: string;
  slot?: number;
};

/** `strata.maths.position_ordinal@1` response. */
export type PositionOrdinalResponse = {
  answer: {
    ids?: string[];
    n?: number;
    side?: string;
    order?: string[];
    colours?: Record<string, string[]>;
  };
  events: PositionOrdinalEvent[];
};

/** Props of `PositionOrdinalBoard`. */
export type PositionOrdinalBoardProps = QuestionBoardProps<PositionOrdinalStimulus, PositionOrdinalResponse>;

const REGIONS = ["top", "middle", "bottom"].flatMap((v) => ["left", "centre", "right"].map((h) => `${v}-${h}`));
const PAINT: Readonly<Record<string, string>> = {
  red: "bg-danger-subtle",
  blue: "bg-info-subtle",
  green: "bg-success-subtle",
  yellow: "bg-warning-subtle",
};

function Art({ item, hidden }: { item: PositionOrdinalItem; hidden: boolean }) {
  if (hidden) return <span className="grid aspect-square w-full place-items-center type-title">?</span>;
  return (
    <span className="grid w-full justify-items-center">
      <PictureScene
        alt={item.kind}
        className="w-full max-w-20"
        scene={{
          viewBox: [100, 100],
          nodes: [{ id: "thing", type: "object", at: [50, 50], size: 84, props: { kind: item.kind } }],
        }}
      />
      {item.facing === "left" && <ArrowLeft aria-label="looking left" className="size-5" />}
      {item.facing === "right" && <ArrowRight aria-label="looking right" className="size-5" />}
    </span>
  );
}

// Where each thing sits: a column and row of a CSS grid, a ninth of the picture, or a point round a table.
function place(layout: string, item: PositionOrdinalItem, index: number, count: number): React.CSSProperties {
  if (layout === "scene" && item.region) {
    const k = REGIONS.indexOf(item.region);
    return { gridColumn: (k % 3) + 1, gridRow: Math.floor(k / 3) + 1 };
  }
  if (layout === "seats") {
    const a = (index / count) * 2 * Math.PI - Math.PI / 2;
    return { left: `${50 + 36 * Math.cos(a)}%`, top: `${50 + 36 * Math.sin(a)}%` };
  }
  return { gridColumn: item.col + 1, gridRow: item.row + 1 };
}

const OTHER: Readonly<Record<string, string>> = { left: "right", right: "left" };

/** Ids in the order the feedback counts them, from what the question states. */
export function countingOrder(s: PositionOrdinalStimulus): string[] {
  const { items, op, layout } = s;
  const ask = s.ask;
  if (!ask) return [];
  const front = s.front ?? "left";
  const pool = items.filter((i) => !ask.filter || i.tags?.includes(ask.filter));
  const countFrom = (end: string, list: readonly PositionOrdinalItem[] = pool) => {
    const side = end === "front" ? front : end === "back" ? OTHER[front]! : end;
    const vertical = side === "top" || side === "bottom";
    const sorted = [...list].sort((a, b) =>
      vertical ? a.row - b.row || a.col - b.col : a.col - b.col || a.row - b.row,
    );
    return (side === "right" || side === "bottom" ? sorted.reverse() : sorted).map((i) => i.id);
  };
  const ref = items.find((i) => i.id === ask.ref[0]);
  const ids = (list: readonly PositionOrdinalItem[]) => list.map((i) => i.id);
  if (ask.picks.length) return ask.picks.flatMap((p) => countFrom(p.from));
  if (op === "nth" || op === "ordinal_of" || op === "pick_by_position") return ask.from ? countFrom(ask.from) : [];
  if (op === "facing") return ids(pool.filter((i) => i.facing === ask.direction).sort((a, b) => a.col - b.col));
  if (op === "region")
    return ids(pool.filter((i) => i.region === (REGIONS.includes(ask.ref[0]!) ? ask.ref[0] : ref?.region)));
  if (!ref) return [];
  if (op === "between") {
    const other = items.find((i) => i.id === ask.ref[1])!;
    const row = ref.row === other.row;
    const at = (i: PositionOrdinalItem) => (row ? i.col : i.row);
    const [low, high] = [at(ref), at(other)].sort((a, b) => a - b);
    return ids(
      pool
        .filter((i) => (row ? i.row === ref.row : i.col === ref.col) && at(i) > low! && at(i) < high!)
        .sort((a, b) => at(a) - at(b)),
    );
  }
  const seat = (step: number) => items[(items.indexOf(ref) + step + items.length) % items.length]!.id;
  const counted = (id: string) => pool.some((i) => i.id === id);
  if (op === "beside") {
    if (layout === "seats") return [...new Set([seat(1), seat(-1)])].filter((i) => i !== ref.id && counted(i));
    return ids(pool.filter((i) => i.row === ref.row && Math.abs(i.col - ref.col) === 1).sort((a, b) => a.col - b.col));
  }
  if (op === "ahead" || op === "behind") {
    const order = countFrom("front", items);
    const at = order.indexOf(ref.id);
    const beyond = op === "ahead" ? order.slice(0, at).reverse() : order.slice(at + 1);
    return beyond.filter(counted);
  }
  if (op === "relative") {
    const direction = ask.direction;
    if (!direction) return ids(ref ? [items.find((i) => i.id === ask.ref[1])!, ref] : []);
    if (layout === "seats") return [seat(direction === "left" ? 1 : -1)].filter(counted);
    const vertical = direction === "above" || direction === "below";
    let sign = direction === "left" || direction === "above" ? -1 : 1;
    if (!vertical && s.frame === "subject" && ref.facing === "front") sign = -sign;
    const gap = (i: PositionOrdinalItem) => (vertical ? i.row - ref.row : i.col - ref.col) * sign;
    return ids(
      pool
        .filter((i) => (vertical ? i.col === ref.col : i.row === ref.row) && gap(i) > 0)
        .sort((a, b) => gap(a) - gap(b)),
    );
  }
  return [];
}

type Side = "left" | "right" | "top" | "bottom";
const OPPOSITE: Readonly<Record<Side, Side>> = { left: "right", right: "left", top: "bottom", bottom: "top" };

/** Where a figure's own left is on screen: mirrored when it faces the learner; round a table, toward the next seat
 * clockwise (someone facing the middle has their left there). */
function hands(s: PositionOrdinalStimulus, item: PositionOrdinalItem): Side | null {
  if (s.layout === "seats") {
    // The way round the table clockwise at this seat.
    const angle = (s.items.indexOf(item) / s.items.length) * 2 * Math.PI;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    return Math.abs(dx) >= Math.abs(dy) - 1e-9 ? (dx > 0 ? "right" : "left") : dy > 0 ? "bottom" : "top";
  }
  if (s.frame !== "subject") return null;
  return item.facing === "front" ? "right" : "left";
}

/** "L" and "R" on the edges of a figure's card where its own hands are. */
function Hands({ left }: { left: Side }) {
  const EDGE: Readonly<Record<Side, string>> = {
    left: "bottom-0 left-1",
    right: "right-1 bottom-0",
    top: "inset-x-0 top-0 text-center",
    bottom: "inset-x-0 bottom-0 text-center",
  };
  return (
    <span role="img" aria-label={`own left hand on the ${left} of the picture`}>
      <span aria-hidden data-hand="L" className={cn("absolute", EDGE[left])}>
        L
      </span>
      <span aria-hidden data-hand="R" className={cn("absolute", EDGE[OPPOSITE[left]])}>
        R
      </span>
    </span>
  );
}

function Question({
  stimulus,
  value,
  onChange,
  onSubmit,
  verdict,
  disabled = false,
  label = "Position question",
  className,
}: PositionOrdinalBoardProps) {
  const [response, setResponse] = useDraft<PositionOrdinalResponse>(
    value,
    () => ({ answer: {}, events: [] }),
    onChange,
  );
  const [paint, setPaint] = React.useState(stimulus.colours[0] ?? "");
  const [hidden, setHidden] = React.useState(false);
  const started = React.useRef<number | null>(null);
  const pointer = React.useRef<"touch" | "pen">("touch");
  const off = disabled || isFinal(verdict);
  const { items, layout, op, hide_after_s } = stimulus;
  const answer = response.answer;
  const clips = useClips();
  const speech = useSpeech({ lang: clips.lang });
  const speakName = (item: PositionOrdinalItem) => {
    if (!item.name) return;
    const parts = clips.parts(item.name);
    speech.say(parts.length ? parts : item.name);
  };

  // Feedback, once judged: the counting, one thing at a time.
  const judged = !!verdict && !isUnjudged(verdict);
  const order = judged ? countingOrder(stimulus) : [];
  const perPick = stimulus.ask?.picks.length ? order.length / stimulus.ask.picks.length : 0;
  const stepWords = order.map((_, i) => String(perPick ? (i % perPick) + 1 : i + 1));
  const shown = useWalk(order.length > 0, stepWords);
  const stepOf = (id: string) => {
    const at = order.slice(0, shown).lastIndexOf(id);
    return at < 0 ? null : { n: Number(stepWords[at]), current: at === shown - 1 };
  };

  const event = (type: PositionOrdinalEvent["type"], more: Partial<PositionOrdinalEvent> = {}) => {
    const now = Date.now();
    started.current ??= now;
    return { t: now - started.current, input: pointer.current, type, ...more };
  };
  const report = (next: PositionOrdinalResponse["answer"], e: PositionOrdinalEvent) =>
    setResponse({ answer: next, events: [...(response.events ?? []), e].slice(-500) });

  // A memory task: the pictures go after the time, and that is recorded.
  const latest = React.useRef({ report, event, answer });
  latest.current = { report, event, answer };
  React.useEffect(() => {
    if (!hide_after_s) return;
    const timer = setTimeout(() => {
      setHidden(true);
      latest.current.report(latest.current.answer, latest.current.event("reveal_end"));
    }, hide_after_s * 1000);
    return () => clearTimeout(timer);
  }, [hide_after_s]);

  const name = (item: PositionOrdinalItem) => item.name || `${item.kind} ${items.indexOf(item) + 1}`;
  const slots: (string | null)[] = items.map((_, i) => answer.order?.[i] || null);
  const setSlots = (next: (string | null)[], e: PositionOrdinalEvent) => {
    report({ order: next.map((s) => s ?? "") }, e);
  };

  const choose = (id: string) => {
    if (stimulus.answer === "colours") {
      const colours = Object.fromEntries(stimulus.colours.map((c) => [c, answer.colours?.[c] ?? []]));
      const had = colours[paint]!.includes(id);
      for (const c of stimulus.colours) colours[c] = colours[c]!.filter((x) => x !== id);
      if (!had) colours[paint] = [...colours[paint]!, id];
      return report({ colours }, event(had ? "deselect" : "select", { item: id }));
    }
    const ids = answer.ids ?? [];
    const next = stimulus.multiple ? toggled(ids, id) : [id];
    report({ ids: next }, event(next.includes(id) ? "select" : "deselect", { item: id }));
  };

  const picking = stimulus.answer === "ids" || stimulus.answer === "colours";
  const colourOf = (id: string) => stimulus.colours.find((c) => answer.colours?.[c]?.includes(id));

  const picture = (item: PositionOrdinalItem, index: number) => {
    const chosen = !!answer.ids?.includes(item.id);
    const colour = colourOf(item.id);
    const style = place(layout, item, index, items.length);
    const step = stepOf(item.id);
    const left = hands(stimulus, item);
    const cls = cn(
      "relative",
      step?.current && "ring-4 ring-warning",
      "grid min-h-(--control-h-touch) min-w-(--control-h-touch) justify-items-center gap-1 rounded-surface border border-border p-1 type-caption",
      layout === "seats" && "absolute w-20 -translate-x-1/2 -translate-y-1/2 bg-card",
      chosen && "border-2 border-primary bg-info-subtle",
      colour && PAINT[colour],
      left && "pb-5",
      (left === "top" || left === "bottom") && "pt-5",
    );
    const inner = (
      <>
        <Art item={item} hidden={hidden && !judged} />
        {item.name && <span>{item.name}</span>}
        {colour && <span>{colour}</span>}
        {left && <Hands left={left} />}
        {step && <StepMark n={step.n} current={step.current} />}
      </>
    );
    return picking ? (
      <AriaButton
        key={item.id}
        style={style}
        isDisabled={off}
        aria-pressed={chosen || !!colour}
        aria-label={`${name(item)}${colour ? `, ${colour}` : ""}`}
        onClick={() => {
          speakName(item);
          choose(item.id);
        }}
        className={cn(cls, "press cursor-pointer")}
      >
        {inner}
      </AriaButton>
    ) : item.name ? (
      <AriaButton
        key={item.id}
        style={style}
        aria-label={name(item)}
        onClick={() => speakName(item)}
        className={cn(cls, "press cursor-pointer")}
      >
        {inner}
      </AriaButton>
    ) : (
      <div key={item.id} style={style} role="img" aria-label={name(item)} className={cls}>
        {inner}
      </div>
    );
  };

  const columns = Math.max(...items.map((i) => i.col)) + 1;
  const ordering = op === "order";

  let input: React.ReactNode = null;
  let ready = false;
  if (stimulus.answer === "ids") {
    ready = answer.ids !== undefined;
    // A place in a line always has someone in it, so "Nobody" is offered only where it can be right.
    input =
      op === "nth" || op === "pick_by_position" ? null : (
        <Chip on={answer.ids?.length === 0} disabled={off} onPress={() => report({ ids: [] }, event("select"))}>
          Nobody
        </Chip>
      );
  } else if (stimulus.answer === "n") {
    ready = answer.n !== undefined;
    input = (
      <NumberKeys label="Number" value={answer.n} disabled={off} onValue={(n) => report({ n }, event("select"))} />
    );
  } else if (stimulus.answer === "side") {
    ready = answer.side !== undefined;
    input = (
      <div role="group" aria-label="Side" className="grid grid-cols-3 gap-1">
        {(stimulus.regions ? REGIONS : ["left", "right"]).map((side) => (
          <Chip key={side} on={answer.side === side} disabled={off} onPress={() => report({ side }, event("select"))}>
            {side.replace("-", " ")}
          </Chip>
        ))}
      </div>
    );
  } else if (stimulus.answer === "colours") {
    ready = stimulus.colours.every((c) => answer.colours?.[c]?.length);
    input = (
      <div role="group" aria-label="Colours" className="flex gap-1">
        {stimulus.colours.map((c) => (
          <Chip key={c} on={paint === c} disabled={off} onPress={() => setPaint(c)}>
            {c}
          </Chip>
        ))}
      </div>
    );
  } else {
    ready = slots.every(Boolean);
    input = (
      <OrderSlots
        cards={items.map((item) => ({
          id: item.id,
          name: name(item),
          art: <Art item={item} hidden={hidden && !judged} />,
        }))}
        slots={slots}
        disabled={off}
        mark={(i) => (judged ? <StepMark n={i + 1} current={false} /> : null)}
        onChange={(next, change) => setSlots(next, event(change.type, { item: change.item, slot: change.slot }))}
      />
    );
  }

  return (
    <div
      onPointerDownCapture={(e) => (pointer.current = e.pointerType === "pen" ? "pen" : "touch")}
      className={cn("min-w-0", className)}
    >
      <QuestionFrame
        label={label}
        prompt={stimulus.prompt}
        verdict={verdict}
        ready={ready}
        disabled={off}
        submit={
          onSubmit && (() => onSubmit({ answer, events: [...(response.events ?? []), event("submit")].slice(-500) }))
        }
      >
        {stimulus.front && (
          <p className="flex items-center gap-1 type-label">
            {stimulus.front === "left" && <ArrowLeft aria-hidden />}
            Front of the line
            {stimulus.front === "right" && <ArrowRight aria-hidden />}
            {stimulus.front === "left" ? " (on the left)" : " (on the right)"}
          </p>
        )}
        {ordering ? null : layout === "seats" ? (
          <div role="group" aria-label="Seats round a table" className="relative aspect-square w-full max-w-sm">
            <span
              aria-hidden
              className="absolute rounded-pill border-2 border-border bg-muted"
              style={{ inset: "30%" }}
            />
            {items.map(picture)}
          </div>
        ) : (
          <div className="max-w-full overflow-x-auto p-2">
            <div
              role="group"
              aria-label="Picture"
              className="grid gap-1"
              style={{ gridTemplateColumns: `repeat(${layout === "scene" ? 3 : columns}, minmax(3rem, 5rem))` }}
            >
              {items.map(picture)}
            </div>
          </div>
        )}
        {input}
      </QuestionFrame>
    </div>
  );
}

/** A position or order question. */
export function PositionOrdinalBoard(props: PositionOrdinalBoardProps) {
  // Keyed by the question: the draft and what is picked up must not carry into the next one.
  return <Question key={JSON.stringify(props.stimulus)} {...props} />;
}
