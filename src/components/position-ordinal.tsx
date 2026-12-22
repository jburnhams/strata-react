import { ArrowLeft, ArrowRight } from "lucide-react";
import * as React from "react";
import { Button as AriaButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { Act, Chip, NumberKeys, toggled } from "./answer-chips";
import { PictureScene } from "./picture-scene";
import { QuestionFrame, type QuestionBoardProps } from "./question-frame";
import { useDraft } from "./use-draft";

// Where things are and in what order (`strata.maths.position_ordinal@1`): a line, rows, a picture, a table or cards. It
// draws the frame the question uses and reports a tap, a number, a side or an order with the events that led there.
// Ordering is tap a card then a slot (a full slot swaps), so it works by key and finger alike. It never judges.

/** One thing in a position picture. */
export type PositionOrdinalItem = {
  id: string;
  name: string;
  kind: string;
  row: number;
  col: number;
  region: string | null;
  facing: "left" | "right" | "front" | null;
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
  const [held, setHeld] = React.useState<string | null>(null);
  const [paint, setPaint] = React.useState(stimulus.colours[0] ?? "");
  const [hidden, setHidden] = React.useState(false);
  const started = React.useRef<number | null>(null);
  const pointer = React.useRef<"touch" | "pen">("touch");
  const past = React.useRef<(string | null)[][]>([]);
  const off = disabled || !!verdict;
  const { items, layout, op, hide_after_s } = stimulus;
  const answer = response.answer;

  const event = (type: PositionOrdinalEvent["type"], more: Partial<PositionOrdinalEvent> = {}) => {
    const now = Date.now();
    started.current ??= now;
    return { t: now - started.current, input: pointer.current, type, ...more };
  };
  const report = (next: PositionOrdinalResponse["answer"], e: PositionOrdinalEvent) =>
    setResponse({ answer: next, events: [...response.events, e].slice(-500) });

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
  const byId = (id: string) => items.find((i) => i.id === id)!;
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

  const tapSlot = (slot: number) => {
    const next = [...slots];
    if (held === null) {
      const item = next[slot];
      if (!item) return;
      past.current.push(slots);
      next[slot] = null;
      return setSlots(next, event("deselect", { item }));
    }
    const from = next.indexOf(held);
    const occupant = next[slot] ?? null;
    if (from >= 0) next[from] = occupant;
    next[slot] = held;
    past.current.push(slots);
    setHeld(null);
    setSlots(next, event(occupant ? "swap" : "place", { item: held, slot }));
  };

  const picking = stimulus.answer === "ids" || stimulus.answer === "colours";
  const colourOf = (id: string) => stimulus.colours.find((c) => answer.colours?.[c]?.includes(id));

  const picture = (item: PositionOrdinalItem, index: number) => {
    const chosen = !!answer.ids?.includes(item.id);
    const colour = colourOf(item.id);
    const style = place(layout, item, index, items.length);
    const cls = cn(
      "grid min-h-(--control-h-touch) min-w-(--control-h-touch) justify-items-center gap-1 rounded-surface border border-border p-1 type-caption",
      layout === "seats" && "absolute w-20 -translate-x-1/2 -translate-y-1/2 bg-card",
      chosen && "border-2 border-primary bg-info-subtle",
      colour && PAINT[colour],
    );
    const inner = (
      <>
        <Art item={item} hidden={hidden} />
        {item.name && <span>{item.name}</span>}
        {colour && <span>{colour}</span>}
      </>
    );
    return picking ? (
      <AriaButton
        key={item.id}
        style={style}
        isDisabled={off}
        aria-pressed={chosen || !!colour}
        aria-label={`${name(item)}${colour ? `, ${colour}` : ""}`}
        onClick={() => choose(item.id)}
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
    input = (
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
      <>
        <ol aria-label="Your order" className="flex flex-wrap justify-center gap-1">
          {slots.map((id, i) => (
            <li key={i}>
              <Act disabled={off} label={`Place ${i + 1}: ${id ? name(byId(id)) : "empty"}`} onPress={() => tapSlot(i)}>
                {i + 1}. {id ? name(byId(id)) : "…"}
              </Act>
            </li>
          ))}
        </ol>
        <Act disabled={off || past.current.length === 0} onPress={() => setSlots(past.current.pop()!, event("undo"))}>
          Undo
        </Act>
      </>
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
        submit={onSubmit && (() => onSubmit({ answer, events: [...response.events, event("submit")].slice(-500) }))}
      >
        {stimulus.front && (
          <p className="flex items-center gap-1 type-label">
            {stimulus.front === "left" && <ArrowLeft aria-hidden />}
            Front of the line
            {stimulus.front === "right" && <ArrowRight aria-hidden />}
            {stimulus.front === "left" ? " (on the left)" : " (on the right)"}
          </p>
        )}
        {ordering ? (
          <div role="group" aria-label="Cards" className="flex flex-wrap justify-center gap-2">
            {items
              .filter((i) => !slots.includes(i.id) || held === i.id)
              .map((item) => (
                <AriaButton
                  key={item.id}
                  isDisabled={off}
                  aria-pressed={held === item.id}
                  aria-label={name(item)}
                  onClick={() => setHeld(held === item.id ? null : item.id)}
                  className={cn(
                    "press grid w-20 cursor-pointer justify-items-center rounded-surface border border-border p-1 type-caption",
                    held === item.id && "border-2 border-primary bg-info-subtle",
                  )}
                >
                  <Art item={item} hidden={hidden} />
                  {item.name}
                </AriaButton>
              ))}
          </div>
        ) : layout === "seats" ? (
          <div role="group" aria-label="Seats round a table" className="relative aspect-square w-full max-w-sm">
            <span
              aria-hidden
              className="absolute rounded-pill border-2 border-border bg-muted"
              style={{ inset: "30%" }}
            />
            {items.map(picture)}
          </div>
        ) : (
          <div className="max-w-full overflow-x-auto">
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
