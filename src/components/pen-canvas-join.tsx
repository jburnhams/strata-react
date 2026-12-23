import * as React from "react";
import { Trash2 } from "lucide-react";
import { recordPoints, type CanvasSheet, type NewCanvasEvent, type CanvasEventOf } from "../lib/canvas-events";
import { BRUSHES, hitsStroke, type Stroke } from "../lib/drawing";
import { useOwnedSay } from "../query/clips";
import { Act, NumberKeys } from "./answer-chips";
import type { PenCanvasObject, PenCanvasStimulus, SheetPoint } from "./pen-canvas";
import { centre, edgeDistance, inside, labelOf, names, points } from "./pen-canvas-shapes";

// Joining cards on a pen canvas (the MEP `link-cards` component): lines and arrows among cards, choosing one card
// from each slot, and numbers on a line-sum diagram. Shaped that way because:
// - A line can be drawn, or made by tapping one card and then the other, so a finger that cannot drag steadily is
//   not marked wrong. Either way it is a `stroke` event, and the server reads only its two ends.
// - A tapped line runs between the cards' edges, so an arrow's head does not cover the card it points at.
// - Lines are taken away by tapping one and then the bin: the rubber is not offered on a join sheet.
// - A card tap reaches 64 CSS px however small the card is drawn.

/** Half of the 64px a card must offer a finger. */
export const CARD_REACH_PX = 32;
/** A stroke shorter than this, in scene units, is a tap. */
const TAP = 14;
const OFFSET = 14;
const HEAD = 22;
const HOLD_MS = 600;

type Ink = Readonly<{ stimulus: PenCanvasStimulus; sheet: CanvasSheet; ink: string }>;

/** Where the segment from the middle of `from` to `to` leaves the card. */
function edge(card: PenCanvasObject, from: SheetPoint, to: SheetPoint): SheetPoint {
  let [lo, hi] = [0, 1];
  const at = (t: number): SheetPoint => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
  if (inside(to, card.shape)) return from;
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2;
    if (inside(at(mid), card.shape)) lo = mid;
    else hi = mid;
  }
  return at(lo);
}

/** The straight line from one card to another, moved aside so an arrow there and back shows as two. */
export function linkBetween(a: PenCanvasObject, b: PenCanvasObject, aside: boolean): [SheetPoint, SheetPoint] {
  const [p, q] = [centre(a.shape), centre(b.shape)];
  const length = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
  const shift = aside ? OFFSET : 0;
  const [dx, dy] = [(-(q[1] - p[1]) / length) * shift, ((q[0] - p[0]) / length) * shift];
  const from = edge(a, p, q);
  const to = edge(b, q, p);
  return [
    [from[0] + dx, from[1] + dy],
    [to[0] + dx, to[1] + dy],
  ];
}

/** The head of an arrow ending at `tip`, coming from `from`. */
function head(from: SheetPoint, tip: SheetPoint): string {
  const angle = Math.atan2(tip[1] - from[1], tip[0] - from[0]);
  const wing = (turn: number): SheetPoint => [
    tip[0] - HEAD * Math.cos(angle + turn),
    tip[1] - HEAD * Math.sin(angle + turn),
  ];
  return points([tip, wing(0.45), wing(-0.45)]);
}

/** The point of a stroke the head of its arrow is turned from: the last one at least a head's length back. */
const back = (stroke: CanvasEventOf<"stroke">): SheetPoint => {
  const tip = stroke.points.at(-1)!;
  const far = stroke.points.findLast((p) => Math.hypot(p[0] - tip[0], p[1] - tip[1]) >= HEAD);
  return far ? [far[0], far[1]] : [stroke.points[0]![0], stroke.points[0]![1]];
};

/** The joining state of a sheet: the card or line picked, and what a tap does. */
export function useJoining({
  stimulus,
  sheet,
  ink,
  record,
  pointer,
  values,
}: Ink & {
  record: (event: NewCanvasEvent, t?: number, contact?: boolean) => boolean;
  pointer: () => "pen" | "touch" | "mouse";
  /** What the learner typed in the boxes a card may print (`labelFrom`). */
  values?: Readonly<Record<string, string>>;
}) {
  const [card, setCard] = React.useState<string | null>(null);
  const [line, setLine] = React.useState<number | null>(null);
  const [chosen, setChosen] = React.useState<readonly string[]>([]);
  const [node, setNode] = React.useState<string | null>(null);
  const { tasks, scene } = stimulus;
  const joins = tasks.filter((t) => t.type === "join");
  const slots = joins.find((t) => t.slots)?.slots;
  const diagram = tasks.find((t) => t.type === "linesum");
  const lines = joins.some((t) => !t.slots);
  const cards = scene.objects.filter((o) => !o.line && o.kind !== "guide" && o.kind !== "decor");
  const byId = new Map(scene.objects.map((o) => [o.id, o]));
  const clear = () => {
    setCard(null);
    setLine(null);
  };

  // Scene units per CSS pixel, as the sheet was last touched.
  const scale = React.useRef(1);

  // Holding a card reads what is printed on it, and that press is then neither a tap nor a mark.
  const say = useOwnedSay();
  const held = React.useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number } | null>(null);
  const heard = React.useRef(false);
  const release = () => {
    if (held.current) clearTimeout(held.current.timer);
    held.current = null;
  };
  React.useEffect(() => release, []);
  const press = {
    onPointerDownCapture: (e: React.PointerEvent<HTMLElement>) => {
      heard.current = false;
      release();
      const rect = e.currentTarget.getBoundingClientRect();
      const k = rect.width ? 1000 / rect.width : 1;
      scale.current = k;
      const at: SheetPoint = [(e.clientX - rect.left) * k, (e.clientY - rect.top) * k];
      const under = cards.findLast((o) => inside(at, o.shape) && labelOf(o, values));
      const text = under && labelOf(under, values);
      if (!text) return;
      const timer = setTimeout(() => {
        heard.current = true;
        say(text);
      }, HOLD_MS);
      held.current = { timer, x: e.clientX, y: e.clientY };
    },
    onPointerMoveCapture: (e: React.PointerEvent<HTMLElement>) => {
      const p = held.current;
      if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8) release();
    },
    onPointerUpCapture: release,
    onPointerCancelCapture: release,
  };

  const join = (a: string, b: string) => {
    const [p, q] = linkBetween(
      byId.get(a)!,
      byId.get(b)!,
      joins.some((t) => t.directed),
    );
    const points = recordPoints([
      [p[0], p[1], 0.5, 0],
      [q[0], q[1], 0.5, 200],
    ]);
    record({ type: "stroke", pointer: pointer(), ink, points }, undefined, false);
  };
  /** A card picked: the first of two for a line, or one of a choice. */
  const pick = (id: string) => {
    if (slots) {
      const slot = slots.findIndex((s) => s.includes(id));
      if (slot < 0) return;
      setChosen((now) =>
        now.includes(id) ? now.filter((c) => c !== id) : [...now.filter((c) => !slots[slot]!.includes(c)), id],
      );
      return;
    }
    setLine(null);
    if (card === null || card === id) setCard(card === id ? null : id);
    else join(card, id);
  };
  /** True when the pencil's mark was a tap on a card or a line, which is then not a mark. */
  const tapped = (stroke: Stroke): boolean => {
    const first = stroke.points[0];
    if (heard.current) {
      heard.current = false;
      return true;
    }
    if (!lines && !slots && !diagram) return false;
    // A sheet with nothing to draw takes no pencil marks at all.
    const short = first && stroke.points.every(([x, y]) => Math.hypot(x - first[0], y - first[1]) < TAP);
    if (!first || !short) return !lines;
    const at: SheetPoint = [first[0], first[1]];
    const hit = cards
      .map((o) => ({ o, d: edgeDistance(at, o) }))
      .filter(({ d }) => d <= CARD_REACH_PX * scale.current)
      .sort((a, b) => a.d - b.d)[0]?.o;
    if (hit && diagram?.nodes?.some((n) => n.id === hit.id)) setNode(hit.id);
    else if (hit && (lines || slots)) pick(hit.id);
    else if (lines) {
      const found = sheet.strokes.findLast((s) =>
        hitsStroke({ id: "", brush: BRUSHES.marker, points: s.points.map(([x, y]) => [x, y]) }, at[0], at[1], 16),
      );
      setCard(null);
      setLine(found?.seq ?? null);
    }
    return true;
  };

  return {
    stimulus,
    sheet,
    values,
    cards,
    byId,
    slots,
    diagram,
    /** Lines are drawn on this sheet, or nothing here is a join at all. */
    draws: !slots && !diagram,
    lines,
    directed: joins.some((t) => t.directed),
    given: joins.flatMap((t) => (t.given ?? []) as readonly (readonly [string, string])[]),
    card,
    // A picked line that was since undone or rubbed out is not picked any more.
    line: sheet.strokes.some((s) => s.seq === line) ? line : null,
    chosen,
    node,
    setNode,
    setLine,
    clear,
    press,
    pick,
    tapped,
    bin: () => line !== null && record({ type: "erase", targets: [line] }),
    keep: () => {
      if (record({ type: "combo", ids: [...chosen] })) setChosen([]);
    },
    drop: (seq: number) => record({ type: "erase", targets: [seq] }),
    type: (id: string, value: number | null) => record({ type: "value", node: id, value }),
  };
}

type Join = ReturnType<typeof useJoining>;

/** The lines of a line-sum diagram, under its places. */
export function DiagramLines({ stimulus }: { stimulus: PenCanvasStimulus }) {
  const at = new Map(stimulus.scene.objects.map((o) => [o.id, centre(o.shape)]));
  return stimulus.tasks.flatMap((t) =>
    (t.lines ?? []).map((ids, i) => (
      <polyline
        key={`${t.id}-${i}`}
        data-diagram-line={i}
        points={points(ids.map((id) => at.get(id)!))}
        fill="none"
        stroke="#8a8f98"
        strokeWidth={6}
      />
    )),
  );
}

/** The numbers on a line-sum diagram, printed or typed. */
export function DiagramValues({ stimulus, sheet }: { stimulus: PenCanvasStimulus; sheet: CanvasSheet }) {
  return stimulus.tasks.flatMap((t) =>
    (t.nodes ?? []).map((n) => {
      const object = stimulus.scene.objects.find((o) => o.id === n.id);
      const value = n.given ?? sheet.values.get(n.id);
      if (!object || value === undefined) return null;
      const [x, y] = centre(object.shape);
      return (
        <text
          key={n.id}
          data-value={n.id}
          x={x}
          y={y}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={44}
          fontWeight={n.given === undefined ? 400 : 700}
          fill="#1b1b1f"
          stroke="#fff"
          strokeWidth={8}
          paintOrder="stroke"
        >
          {value}
        </text>
      );
    }),
  );
}

/** Arrow heads, printed arrows, what is picked, and the cards as keyboard buttons. */
export function JoinMarks({ join, active, label }: { join: Join; active: boolean; label: string }) {
  const { values, sheet, byId, directed, given, card, line, chosen, node, lines, slots, diagram } = join;
  if (!lines && !slots && !diagram) return null;
  const named = names(join.stimulus.scene.objects);
  const name = (o: PenCanvasObject) => {
    const text = labelOf(o, values);
    return text ? `${named.get(o.id)!} (${text})` : named.get(o.id)!;
  };
  const arrows = given.flatMap(([a, b]) => {
    const [from, to] = [byId.get(a), byId.get(b)];
    return from && to ? [{ key: `${a}-${b}`, ends: linkBetween(from, to, true) }] : [];
  });
  const picked = [card, node, ...chosen].flatMap((id) => {
    const found = id ? byId.get(id) : undefined;
    return found ? [found] : [];
  });
  const held = sheet.strokes.find((s) => s.seq === line);
  /** A keyboard or screen reader button; pointers go through to the pencil. */
  const button = (text: string, on: boolean, act: () => void) => ({
    role: "button",
    tabIndex: 0,
    "aria-label": text,
    "aria-pressed": on,
    className: "fill-transparent focus-visible:stroke-ring focus-visible:outline-none",
    strokeWidth: 8,
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      act();
    },
    onClick: (e: React.MouseEvent) => e.detail === 0 && act(),
  });
  return (
    <svg
      viewBox="0 0 1000 700"
      className="pointer-events-none absolute inset-0 size-full"
      data-testid="pen-canvas-join"
    >
      {arrows.map(({ key, ends: [p, q] }) => (
        <g key={key} data-given={key}>
          <line x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} stroke="#1b1b1f" strokeWidth={8} />
          <polygon points={head(p, q)} fill="#1b1b1f" />
        </g>
      ))}
      {directed &&
        sheet.strokes.map((s) => (
          <polygon key={s.seq} data-head={s.seq} points={head(back(s), [s.points.at(-1)![0], s.points.at(-1)![1]])} />
        ))}
      {held && (
        <polyline
          data-picked-line={held.seq}
          points={points(held.points.map(([x, y]) => [x, y]))}
          fill="none"
          className="stroke-ring"
          strokeWidth={20}
          opacity={0.5}
        />
      )}
      {picked.map((o) => (
        <polygon
          key={o.id}
          data-picked={o.id}
          points={points(o.shape)}
          fill="none"
          className="stroke-ring"
          strokeWidth={12}
        />
      ))}
      {active && (
        <g role="group" aria-label={`${label}: cards`}>
          {join.cards
            .filter((o) =>
              slots
                ? slots.some((s) => s.includes(o.id))
                : diagram
                  ? diagram.nodes?.some((n) => n.id === o.id && n.given === undefined)
                  : true,
            )
            .map((o) => (
              <polygon
                key={o.id}
                points={points(o.shape)}
                {...button(
                  diagram ? `Number on ${name(o)}` : slots ? `Choose ${name(o)}` : `Join ${name(o)}`,
                  card === o.id || node === o.id || chosen.includes(o.id),
                  () => (diagram ? join.setNode(o.id) : join.pick(o.id)),
                )}
              />
            ))}
          {lines &&
            sheet.strokes.map((s, i) => (
              <circle
                key={s.seq}
                cx={s.points[Math.floor(s.points.length / 2)]![0]}
                cy={s.points[Math.floor(s.points.length / 2)]![1]}
                r={20}
                {...button(`Pick line ${i + 1}`, line === s.seq, () => join.setLine(s.seq))}
              />
            ))}
        </g>
      )}
    </svg>
  );
}

/** What goes under the sheet: the bin, the choices kept, and the number keys. */
export function JoinControls({ join }: { join: Join }) {
  const { slots, chosen, sheet, byId, diagram, node, line } = join;
  const text = (id: string) => {
    const object = byId.get(id);
    return (object && labelOf(object, join.values)) || (names(join.stimulus.scene.objects).get(id) ?? id);
  };
  const typed = diagram?.nodes?.filter((n) => n.given === undefined) ?? [];
  const at = typed.findIndex((n) => n.id === node);
  return (
    <>
      {line !== null && (
        <div className="flex justify-center">
          <Act onPress={join.bin}>
            <Trash2 aria-hidden /> Remove line
          </Act>
        </div>
      )}
      {slots && (
        <div className="grid justify-items-center gap-2">
          <p className="type-label" aria-live="polite">
            {chosen.length ? chosen.map(text).join(", ") : "Tap one card of each kind."}
          </p>
          <Act onPress={join.keep} disabled={chosen.length !== slots.length}>
            Keep this choice
          </Act>
          <ol className="grid gap-1" aria-label="Choices kept">
            {sheet.combos.map((c, i) => (
              <li key={c.seq} className="flex items-center gap-2 type-body">
                <span>{c.ids.map(text).join(", ")}</span>
                <Act onPress={() => join.drop(c.seq)} label={`Remove choice ${i + 1}`}>
                  <Trash2 aria-hidden />
                </Act>
              </li>
            ))}
          </ol>
        </div>
      )}
      {diagram && (
        <div className="grid justify-items-center gap-2">
          {diagram.total !== undefined && <p className="type-heading">Every line adds up to {diagram.total}.</p>}
          {at < 0 ? (
            <p className="type-label">Tap a shape to give it a number.</p>
          ) : (
            <>
              <NumberKeys
                label={`Shape ${at + 1}`}
                value={sheet.values.get(typed[at]!.id)}
                max={Math.min(diagram.total ?? 20, 30)}
                onValue={(n) => join.type(typed[at]!.id, n)}
              />
              <Act onPress={() => join.type(typed[at]!.id, null)} disabled={!sheet.values.has(typed[at]!.id)}>
                Empty it
              </Act>
            </>
          )}
        </div>
      )}
    </>
  );
}
