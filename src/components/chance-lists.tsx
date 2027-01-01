import { BoardPrompt } from "./board-prompt";
import * as React from "react";
import { Check, Eraser, Plus, Undo2 } from "lucide-react";
import { Button as AriaButton } from "react-aria-components";
import { recordPoints, replayCanvas, undoable, type CanvasEvent, type NewCanvasEvent } from "../lib/canvas-events";
import { playSounds } from "../lib/sound-effects";
import { cn } from "../lib/utils";
import { Chip } from "./answer-chips";
import { Button } from "./button";
import { judged, MARKED, ShapeArt, type ListBoardProps } from "./list-parts";
import { CheckRow, DigitBox, useBoardValue } from "./rule-parts";
import { DragGhost } from "./drag-ghost";
import { usePickPlace } from "./use-pick-place";
import { WriteNumber } from "./write-number";

// Tallies of data and of throws, and lists of every outcome (`strata.maths.chance_lists@1`, MEP `chance-and-lists`).
// Shaped that way because:
// - A tally cell keeps the pen-canvas event log (strokes and `tally` stamps), so the server counts the marks as it does
//   on any pen sheet. A "+1" button is the keyboard and steady-hand way; a tap of the pencil is too short to count.
// - No count of marks, throws left to tick, or ways left is ever shown.
// - A throw cannot be taken until the last one is written down, so throws never run ahead of the record.
// - Lists keep the lines the page prints; otherwise a new line appears when the last is used, so the number of lines
//   never says how many ways there are.
// - Ways are reported in the order on screen, blank lines included, so the server's highlight numbers are line numbers.

/** One row of a tally or throw table. */
export type ChanceRow = { id: string; label: string };

/** `strata.maths.chance_lists@1` stimulus payload. */
export type ChanceListsStimulus = {
  kind: "chance_lists";
  prompt: string;
  way: "tally" | "throws" | "list";
  rows?: readonly ChanceRow[];
  data?: readonly number[];
  questions?: readonly { id: string; text: string }[];
  source?: "coin" | "die" | "marbles";
  results?: readonly { row: string; drawn?: readonly string[] }[];
  bag?: Readonly<Record<string, number>>;
  draw?: number;
  list?: "sequence" | "order" | "pairs" | "columns";
  given?: readonly (string | readonly number[])[];
  total?: number;
  parts?: readonly number[];
  tiles?: { circle: number; square: number };
  faces?: number;
  lines?: number;
};

/** One tally cell: its pen log (or, in a saved answer, a count of marks) and its written total. */
export type TallyCellValue = { events?: CanvasEvent[]; marks?: number; total?: number | null };

/** One written way: a sequence's blocks and sizes, an order of tiles, or two numbers; `[]` for a blank line. */
export type ChanceWay = { blocks: number[]; sizes: (number | null)[] } | string | (number | null)[];

/** The response `check()` reads. */
export type ChanceListsResponse = {
  tally?: Record<string, TallyCellValue>;
  questions?: Record<string, string>;
  throws?: string[];
  cells?: [string, number][];
  totals?: Record<string, number | null>;
  ways?: ChanceWay[];
};

type Props = ListBoardProps<ChanceListsStimulus, ChanceListsResponse>;
type Inner = Props & { value: ChanceListsResponse; set: (next: ChanceListsResponse) => void };

/** Where the `n`th "+1" mark is stamped: gates of five along the cell. */
const stampAt = (n: number): [number, number] => [80 + (n % 20) * 42 + Math.floor((n % 20) / 5) * 20, 560];

function cellEvents(cell: TallyCellValue | undefined): CanvasEvent[] {
  if (cell?.events) return cell.events;
  return Array.from({ length: cell?.marks ?? 0 }, (_, i) => ({
    type: "stamp",
    id: `s${i + 1}`,
    kind: "tally",
    at: stampAt(i),
    seq: i + 1,
    t: 0,
  }));
}

function TallyCell({
  name,
  events,
  onEvents,
  off,
}: {
  name: string;
  events: CanvasEvent[];
  onEvents: (next: CanvasEvent[]) => void;
  off: boolean;
}) {
  const [rubbing, setRubbing] = React.useState(false);
  const [live, setLive] = React.useState<readonly (readonly [number, number, number, number])[]>([]);
  const stroke = React.useRef<{ id: number; started: number; points: [number, number, number, number][] } | null>(null);
  const sheet = replayCanvas(events);
  const add = (e: NewCanvasEvent) =>
    onEvents([...events, { ...e, seq: (events.at(-1)?.seq ?? 0) + 1, t: Date.now() % 1_000_000 } as CanvasEvent]);
  const at = (e: React.PointerEvent<SVGSVGElement>): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect();
    return [((e.clientX - r.left) * 1000) / (r.width || 1000), ((e.clientY - r.top) * 700) / (r.height || 700)];
  };
  const rub = (p: [number, number]) => {
    // The nearest line under the finger, anywhere along it (between a stroke's samples too): marks stand close together.
    const away = (a: readonly number[], b: readonly number[]) => {
      const [dx, dy] = [b[0]! - a[0]!, b[1]! - a[1]!];
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]!) * dx + (p[1] - a[1]!) * dy) / (dx * dx + dy * dy || 1)));
      return Math.hypot(a[0]! + t * dx - p[0], a[1]! + t * dy - p[1]);
    };
    const marks = [
      ...sheet.stamps.map((s) => ({ seq: s.seq, d: away([s.at[0], s.at[1] - 420], [s.at[0], s.at[1] + 60]) })),
      ...sheet.strokes.map((s) => ({
        seq: s.seq,
        d: Math.min(...s.points.map((q, i) => away(q, s.points[i + 1] ?? q))),
      })),
    ];
    const hit = marks.filter((m) => m.d < 70).sort((a, b) => a.d - b.d)[0];
    if (hit) add({ type: "erase", targets: [hit.seq] });
  };
  React.useEffect(() => {
    if (!off) return;
    stroke.current = null;
    setLive([]);
  }, [off]);
  const last = undoable(events);
  // The first place with no mark on it: rubbing one out leaves a gap.
  const free = () => {
    let n = 0;
    while (n < 19 && sheet.stamps.some((s) => s.at[0] === stampAt(n)[0])) n++;
    return stampAt(sheet.stamps.some((s) => s.at[0] === stampAt(n)[0]) ? sheet.stamps.length : n);
  };
  return (
    <div className="grid gap-1">
      <svg
        viewBox="0 0 1000 700"
        preserveAspectRatio="none"
        role="img"
        aria-label={`${name}: tally marks`}
        className="h-20 w-full min-w-48 touch-none rounded-control border border-border bg-card text-foreground"
        onPointerDown={(e) => {
          if (off || e.button !== 0 || stroke.current) return;
          e.currentTarget.setPointerCapture?.(e.pointerId);
          const p = at(e);
          if (rubbing) return rub(p);
          stroke.current = { id: e.pointerId, started: e.timeStamp, points: [[...p, 0, 0.5]] };
          setLive(stroke.current.points);
        }}
        onPointerMove={(e) => {
          const s = stroke.current;
          if (!s || s.id !== e.pointerId) return;
          s.points.push([...at(e), e.timeStamp - s.started, e.pressure || 0.5]);
          setLive([...s.points]);
        }}
        onPointerUp={(e) => {
          const s = stroke.current;
          if (off || !s || s.id !== e.pointerId) return;
          stroke.current = null;
          setLive([]);
          const points = recordPoints(s.points.map(([x, y, t, p]) => [x, y, p, t] as const));
          add({
            type: "stroke",
            pointer: e.pointerType === "pen" || e.pointerType === "touch" ? e.pointerType : "mouse",
            ink: "black",
            points,
          });
        }}
        onPointerCancel={() => {
          stroke.current = null;
          setLive([]);
        }}
      >
        {sheet.strokes.map((s) => (
          <polyline
            key={s.seq}
            data-mark
            points={s.points.map(([x, y]) => `${x},${y}`).join(" ")}
            fill="none"
            stroke="currentColor"
            strokeWidth={4}
            vectorEffect="non-scaling-stroke"
            strokeLinecap="round"
          />
        ))}
        {sheet.stamps.map((s) => (
          <line
            key={s.seq}
            data-mark
            x1={s.at[0]}
            x2={s.at[0]}
            y1={s.at[1] - 420}
            y2={s.at[1] + 60}
            stroke="currentColor"
            strokeWidth={4}
            vectorEffect="non-scaling-stroke"
            className="enter-moment"
          />
        ))}
        {live.length > 0 && (
          <polyline
            points={live.map(([x, y]) => `${x},${y}`).join(" ")}
            fill="none"
            stroke="currentColor"
            strokeWidth={4}
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>
      <div className="flex gap-1">
        <Button
          size="sm"
          variant="outline"
          aria-label={`${name}: add one mark`}
          disabled={off}
          onPress={() => add({ type: "stamp", id: `s${events.length + 1}`, kind: "tally", at: free() })}
        >
          <Plus aria-hidden />1
        </Button>
        <Button
          size="sm"
          variant={rubbing ? "secondary" : "ghost"}
          aria-label={`${name}: rub out`}
          aria-pressed={rubbing}
          disabled={off}
          onPress={() => setRubbing(!rubbing)}
        >
          <Eraser aria-hidden />
        </Button>
        <Button
          size="sm"
          variant="ghost"
          aria-label={`${name}: undo`}
          disabled={off || last === undefined}
          onPress={() => add({ type: "undo", target: last! })}
        >
          <Undo2 aria-hidden />
        </Button>
      </div>
    </div>
  );
}

function TallyTable({ stimulus: s, value, set, marked, off }: Inner & { marked: Set<string>; off: boolean }) {
  const rows = s.rows ?? [];
  const cell = (id: string, patch: TallyCellValue) =>
    set({ ...value, tally: { ...value.tally, [id]: { ...value.tally?.[id], ...patch } } });
  return (
    <table className="w-full border-separate border-spacing-2">
      <tbody>
        {rows.map((r) => (
          <tr key={r.id} className={cn(marked.has(r.id) && MARKED)}>
            <th scope="row" className="type-label text-left">
              {r.label}
            </th>
            <td className="w-full">
              <TallyCell
                name={r.label}
                events={cellEvents(value.tally?.[r.id])}
                onEvents={(events) => cell(r.id, { events, marks: undefined })}
                off={off}
              />
            </td>
            <td>
              <DigitBox
                label={`Total for ${r.label}`}
                value={value.tally?.[r.id]?.total}
                disabled={off}
                onValue={(total) => cell(r.id, { total })}
              />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Tally(props: Inner & { marked: Set<string>; off: boolean }) {
  const { stimulus: s, value, set, marked, off } = props;
  const [ticked, setTicked] = React.useState<number[]>([]);
  return (
    <>
      <div role="group" aria-label="The data" className="flex flex-wrap justify-center gap-1">
        {(s.data ?? []).map((n, i) => (
          <Chip
            key={i}
            on={ticked.includes(i)}
            disabled={off}
            label={`${n}${ticked.includes(i) ? ", ticked off" : ""}`}
            className={cn(ticked.includes(i) && "line-through")}
            onPress={() => setTicked((t) => (t.includes(i) ? t.filter((k) => k !== i) : [...t, i]))}
          >
            {n}
          </Chip>
        ))}
      </div>
      <TallyTable {...props} />
      {(s.questions ?? []).map((q) => (
        <div
          key={q.id}
          role="group"
          aria-label={q.text}
          className={cn(
            "flex flex-wrap items-center justify-center gap-1 rounded-surface p-1",
            marked.has(q.id) && MARKED,
          )}
        >
          <p className="type-label">{q.text}</p>
          {(s.rows ?? []).map((r) => (
            <Chip
              key={r.id}
              on={value.questions?.[q.id] === r.id}
              disabled={off}
              label={`${q.text} ${r.label}`}
              onPress={() => set({ ...value, questions: { ...value.questions, [q.id]: r.id } })}
            >
              {r.label}
            </Chip>
          ))}
        </div>
      ))}
    </>
  );
}

const DOTS: Record<string, readonly (readonly [number, number])[]> = {
  "1": [[20, 20]],
  "2": [
    [12, 12],
    [28, 28],
  ],
  "3": [
    [11, 11],
    [20, 20],
    [29, 29],
  ],
  "4": [
    [12, 12],
    [28, 12],
    [12, 28],
    [28, 28],
  ],
  "5": [
    [11, 11],
    [29, 11],
    [20, 20],
    [11, 29],
    [29, 29],
  ],
  "6": [
    [12, 10],
    [28, 10],
    [12, 20],
    [28, 20],
    [12, 30],
    [28, 30],
  ],
};

function Result({ source, row, drawn }: { source: string; row: ChanceRow; drawn?: readonly string[] }) {
  if (source === "die")
    return (
      <svg viewBox="0 0 40 40" role="img" aria-label={`Die showing ${row.label}`} className="size-16 enter-moment">
        <rect x="2" y="2" width="36" height="36" rx="6" className="fill-card stroke-foreground" strokeWidth="2" />
        {DOTS[row.id]?.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="3" className="fill-foreground" />
        ))}
      </svg>
    );
  if (source === "coin")
    return (
      <span className="flex size-16 items-center justify-center rounded-pill border-4 border-foreground bg-muted type-label enter-moment">
        {row.label}
      </span>
    );
  return (
    <span role="img" aria-label={`Drawn: ${(drawn ?? []).join(", ")}`} className="flex gap-2 enter-moment">
      {(drawn ?? []).map((colour, i) => (
        <span key={i} className="size-10 rounded-pill border-2 border-foreground" style={{ backgroundColor: colour }} />
      ))}
    </span>
  );
}

function Throws(props: Inner & { marked: Set<string>; off: boolean }) {
  const { stimulus: s, value, set, marked, off } = props;
  const results = s.results ?? [];
  const rows = s.rows ?? [];
  const marbles = s.source === "marbles";
  const [thrown, setThrown] = React.useState(() => {
    const written = Math.max(0, ...(value.cells ?? []).map(([, c]) => c + 1));
    const tallied = Object.values(value.tally ?? {}).reduce(
      (n, c) => n + replayCanvas(cellEvents(c)).stamps.length + replayCanvas(cellEvents(c)).strokes.length,
      0,
    );
    return Math.min(results.length, value.throws?.length ?? (marbles ? tallied : written));
  });
  // The last throw is written down when its column (or, for marbles, the number of marks) has a mark.
  const marks = marbles
    ? rows.reduce((n, r) => {
        const sheet = replayCanvas(cellEvents(value.tally?.[r.id]));
        return n + sheet.stamps.length + sheet.strokes.length;
      }, 0)
    : 0;
  const recorded = thrown === 0 || (marbles ? marks >= thrown : (value.cells ?? []).some(([, c]) => c === thrown - 1));
  const last = results[thrown - 1];
  const tick = (row: string, column: number) => {
    const cells = value.cells ?? [];
    const has = cells.some(([r, c]) => r === row && c === column);
    set({
      ...value,
      cells: has ? cells.filter(([r, c]) => r !== row || c !== column) : [...cells, [row, column]],
    });
  };
  return (
    <>
      {s.bag && (
        <p className="type-body-sm text-center">
          In the bag:{" "}
          {Object.entries(s.bag)
            .map(([colour, n]) => `${n} ${colour}`)
            .join(" and ")}
          . Take {s.draw}.
        </p>
      )}
      <div className="flex flex-col items-center gap-2">
        <div role="status" className="flex h-16 items-center">
          {last && (
            <Result
              key={thrown}
              source={s.source!}
              row={rows.find((r) => r.id === last.row) ?? { id: last.row, label: last.row }}
              drawn={last.drawn}
            />
          )}
        </div>
        <Button
          variant="outline"
          size="lg"
          disabled={off || !recorded || thrown >= results.length}
          onPress={() => {
            playSounds("knock", [0, 90, 170]);
            const next = thrown + 1;
            setThrown(next);
            if (next === results.length && !marbles) set({ ...value, throws: results.map((r) => r.row) });
          }}
        >
          Throw
        </Button>
      </div>
      {marbles ? (
        <TallyTable {...props} />
      ) : (
        <div className="overflow-x-auto">
          <table className="mx-auto border-collapse">
            <thead>
              <tr>
                <td />
                {Array.from({ length: thrown }, (_, c) => (
                  <th key={c} scope="col" className={cn("type-caption px-2", marked.has(String(c)) && MARKED)}>
                    {c + 1}
                  </th>
                ))}
                <th scope="col" className="type-caption px-2">
                  Total
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <th scope="row" className="type-label pr-2 text-left">
                    {r.label}
                  </th>
                  {Array.from({ length: thrown }, (_, c) => {
                    const on = (value.cells ?? []).some(([row, col]) => row === r.id && col === c);
                    return (
                      <td key={c} className={cn("border border-border", marked.has(String(c)) && "bg-danger-subtle")}>
                        <AriaButton
                          aria-label={`Throw ${c + 1}, ${r.label}`}
                          aria-pressed={on}
                          isDisabled={off}
                          onPress={() => tick(r.id, c)}
                          className="flex size-11 cursor-pointer items-center justify-center type-title"
                        >
                          {on && <Check aria-label="ticked" />}
                        </AriaButton>
                      </td>
                    );
                  })}
                  <td className={cn(marked.has(r.id) && MARKED)}>
                    <DigitBox
                      label={`Total for ${r.label}`}
                      value={value.totals?.[r.id]}
                      disabled={off || thrown < results.length}
                      onValue={(n) => set({ ...value, totals: { ...value.totals, [r.id]: n } })}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

/** How many lines to show: the printed number, or one spare after the last used. */
const lineCount = (printed: number | undefined, ways: readonly ChanceWay[], blank: (w: ChanceWay) => boolean) => {
  if (printed) return Math.max(printed, ways.length);
  const used = ways.findLastIndex((w) => !blank(w)) + 1;
  return Math.min(40, Math.max(3, used + 1));
};

const blankWay = (w: ChanceWay) =>
  typeof w === "string" ? /^_*$/.test(w) : Array.isArray(w) ? w.every((v) => v === null) : false;

type Block = { blocks: number[]; sizes: (number | null)[] };

/** The lengths a strip of `total` cells is cut into. */
function lengths(total: number, cuts: ReadonlySet<number>): number[] {
  const out: number[] = [];
  let start = 0;
  for (let i = 1; i <= total; i++)
    if (i === total || cuts.has(i)) {
      out.push(i - start);
      start = i;
    }
  return out;
}

const cutsOf = (blocks: readonly number[]) => {
  let at = 0;
  return new Set(blocks.slice(0, -1).map((b) => (at += b)));
};

function Strip({
  total,
  way,
  line,
  onWay,
  off,
}: {
  total: number;
  way: ChanceWay | undefined;
  line: number;
  onWay: (next: ChanceWay) => void;
  off: boolean;
}) {
  // A plain list of numbers, as the server also takes it, is the blocks and the sizes written in them.
  const plain =
    Array.isArray(way) && way.every((v) => v !== null) && way.reduce<number>((a, v) => a + v!, 0) === total
      ? (way as number[])
      : null;
  const block = plain
    ? { blocks: plain, sizes: plain }
    : way && !Array.isArray(way) && typeof way !== "string"
      ? (way as Block)
      : null;
  const blocks = block?.blocks ?? [total];
  const sizes = block?.sizes ?? [];
  const cuts = cutsOf(blocks);
  // Writing by hand is offered on the strip being worked on, not under every one.
  const [active, setActive] = React.useState<number | null>(null);
  const press = React.useRef<{ x: number; y: number } | null>(null);
  const write = (nextCuts: ReadonlySet<number>, nextSizes: (number | null)[]) => {
    const made = lengths(total, nextCuts);
    const kept = made.map((_, i) => nextSizes[i] ?? null);
    onWay(!nextCuts.size && kept.every((v) => v === null) ? [] : { blocks: made, sizes: kept });
  };
  const toggle = (edge: number) => {
    const next = new Set(cuts);
    if (!next.delete(edge)) next.add(edge);
    // A cut changes which block is which, so sizes written before it are asked for again.
    write(next, []);
  };
  return (
    <div className="grid gap-1">
      <div
        className="relative grid h-12 w-72 max-w-full touch-none rounded-control border-2 border-foreground"
        style={{ gridTemplateColumns: `repeat(${total}, 1fr)` }}
        onPointerDown={(e) => {
          if (!off) press.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={(e) => {
          const from = off ? null : press.current;
          press.current = null;
          const r = e.currentTarget.getBoundingClientRect();
          // A line drawn down across the strip, near an edge between cells.
          if (!from || Math.abs(e.clientY - from.y) < r.height / 2) return;
          const x = (from.x + e.clientX) / 2 - r.left;
          const edge = Math.round((x * total) / (r.width || 1));
          if (edge > 0 && edge < total && Math.abs(x - (edge * r.width) / total) < r.width / total / 2) toggle(edge);
        }}
      >
        {Array.from({ length: total }, (_, i) => (
          <span
            key={i}
            className={cn(
              "border-border",
              i > 0 && "border-l border-dashed",
              cuts.has(i) && "border-l-4 border-solid border-foreground",
            )}
          />
        ))}
        {Array.from({ length: total - 1 }, (_, i) => i + 1).map((edge) => (
          <AriaButton
            key={edge}
            aria-label={`Line ${line}: cut after ${edge}`}
            aria-pressed={cuts.has(edge)}
            isDisabled={off}
            onPress={() => toggle(edge)}
            className="absolute top-0 h-full w-8 -translate-x-1/2 cursor-pointer focus-visible:outline-2"
            style={{ left: `${(edge * 100) / total}%` }}
          />
        ))}
      </div>
      <div className="grid w-72 max-w-full" style={{ gridTemplateColumns: blocks.map((b) => `${b}fr`).join(" ") }}>
        {blocks.map((_, i) => (
          <span key={i} className="flex justify-center" onFocus={() => setActive(i)}>
            <DigitBox
              label={`Line ${line}, size of block ${i + 1}`}
              value={sizes[i]}
              disabled={off}
              onValue={(n) =>
                write(
                  cuts,
                  blocks.map((_, k) => (k === i ? n : (sizes[k] ?? null))),
                )
              }
            />
          </span>
        ))}
      </div>
      {active !== null && (
        <WriteNumber
          into={`Line ${line}, block ${Math.min(active ?? 0, blocks.length - 1) + 1}`}
          disabled={off}
          onUse={(digits) =>
            write(
              cuts,
              blocks.map((_, k) =>
                k === Math.min(active ?? 0, blocks.length - 1) ? Number(digits) : (sizes[k] ?? null),
              ),
            )
          }
        />
      )}
    </div>
  );
}

function Orders({ stimulus: s, value, set, marked, off }: Inner & { marked: Set<string>; off: boolean }) {
  const size = (s.tiles?.circle ?? 0) + (s.tiles?.square ?? 0);
  const ways = (value.ways ?? []) as string[];
  const count = lineCount(s.lines, ways, blankWay);
  const [active, setActive] = React.useState(0);
  const slots = (i: number) => (ways[i] ?? "").padEnd(size, "_").slice(0, size);
  const put = (line: number, slot: number, tile: string) => {
    const next = Array.from({ length: Math.max(ways.length, line + 1) }, (_, i) => slots(i));
    next[line] = next[line]!.slice(0, slot) + tile + next[line]!.slice(slot + 1);
    set({ ...value, ways: next });
    setActive(line);
  };
  const stamp = (tile: string) => {
    const open = slots(active).indexOf("_");
    if (open >= 0) put(active, open, tile);
    else if (active + 1 < count) put(active + 1, 0, tile);
  };
  const drag = usePickPlace({
    locked: off,
    onDrop: (tile, target) => {
      const [line, slot] = target.split(":").map(Number);
      put(line!, slot!, tile);
    },
  });
  const tile = (t: string) => <ShapeArt name={t === "C" ? "circle" : "square"} />;
  const word = (t: string) => (t === "C" ? "circle" : t === "S" ? "square" : "empty");
  const rows = (given: boolean) =>
    given
      ? (s.given ?? []).map((g, i) => (
          <div
            key={`g${i}`}
            role="img"
            aria-label={`Printed: ${[...String(g)].map(word).join(", ")}`}
            className="flex gap-1"
          >
            {[...String(g)].map((t, k) => (
              <span key={k} className="flex size-12 items-center justify-center rounded-control bg-muted">
                {tile(t)}
              </span>
            ))}
          </div>
        ))
      : Array.from({ length: count }, (_, i) => (
          <div
            key={i}
            className={cn(
              "flex gap-1 rounded-control p-1",
              active === i && !off && "bg-info-subtle",
              marked.has(String(i)) && MARKED,
            )}
          >
            {[...slots(i)].map((t, k) => {
              const target = drag.target(`${i}:${k}`);
              return (
                <span key={k} ref={target.ref} className="flex">
                  <AriaButton
                    aria-label={`Line ${i + 1}, place ${k + 1}: ${word(t)}`}
                    isDisabled={off}
                    onPress={() => {
                      if (drag.held) target.onClick();
                      else if (t !== "_") put(i, k, "_");
                      else setActive(i);
                    }}
                    className="flex size-12 cursor-pointer items-center justify-center rounded-control border-2 border-dashed border-border data-[over]:border-primary"
                  >
                    {t !== "_" && tile(t)}
                  </AriaButton>
                </span>
              );
            })}
          </div>
        ));
  return (
    <div className="grid justify-items-center gap-2">
      {rows(true)}
      {rows(false)}
      <div role="group" aria-label="Stamps" className="flex gap-2">
        {["C", "S"].map((t) => (
          <span key={t} onPointerDownCapture={drag.source(t).onPointerDown} className="flex touch-none">
            <Button
              variant="outline"
              size="lg"
              aria-label={`Stamp a ${word(t)}`}
              disabled={off}
              onPress={() => !drag.dragged() && stamp(t)}
            >
              {tile(t)}
            </Button>
          </span>
        ))}
      </div>
      <DragGhost drag={drag.drag}>{tile}</DragGhost>
    </div>
  );
}

function Lists(props: Inner & { marked: Set<string>; off: boolean }) {
  const { stimulus: s, value, set, marked, off } = props;
  const ways = value.ways ?? [];
  const put = (i: number, way: ChanceWay, length = i + 1) =>
    set({
      ...value,
      ways: Array.from({ length: Math.max(ways.length, length) }, (_, k) => (k === i ? way : (ways[k] ?? []))),
    });
  const [box, setBox] = React.useState<[number, number] | null>(null);
  if (s.list === "order") return <Orders {...props} />;
  if (s.list === "sequence") {
    const count = lineCount(s.lines, ways, blankWay);
    return (
      <ol className="grid justify-items-center gap-3">
        {(s.given ?? []).map((g, i) => (
          <li key={`g${i}`} className="type-title tabular-nums">
            Printed: {(g as number[]).join(" + ")}
          </li>
        ))}
        {Array.from({ length: count }, (_, i) => (
          <li key={i} className={cn("rounded-surface p-2", marked.has(String(i)) && MARKED)}>
            <Strip total={s.total!} way={ways[i]} line={i + 1} onWay={(w) => put(i, w)} off={off} />
          </li>
        ))}
      </ol>
    );
  }
  const faces = s.faces ?? 6;
  const columns = s.list === "columns";
  const printed = new Set((s.given ?? []).map((g) => (g as number[]).join()));
  // Columns are read in order: every second number that column `a` has room for, printed ones shown in place.
  const slotsOf = columns
    ? Array.from({ length: faces }, (_, k) => k + 1).map((a) => ({
        a,
        rows: Array.from({ length: faces - a + 1 }, (_, k) => k),
      }))
    : [];
  let index = 0;
  const number = (i: number, k: number) => (ways[i] as (number | null)[] | undefined)?.[k] ?? null;
  const count = lineCount(undefined, ways, blankWay);
  const write = box && !off && (
    <WriteNumber
      into={`Line ${box[0] + 1}`}
      disabled={off}
      onUse={(digits) => {
        const [i, k] = box;
        if (columns) {
          // The column's first number is printed, so only the second is written.
          const a = Number((ways[i] as number[] | undefined)?.[0] ?? k);
          put(i, [a, Number(digits)]);
        } else put(i, [k === 0 ? Number(digits) : number(i, 0), k === 1 ? Number(digits) : number(i, 1)]);
      }}
    />
  );
  return (
    <div className="grid justify-items-center gap-3">
      {columns ? (
        <div className="flex flex-wrap items-start justify-center gap-3">
          {slotsOf.map(({ a, rows }) => {
            const given = (s.given ?? []).filter((g) => (g as number[])[0] === a) as number[][];
            return (
              <div key={a} role="group" aria-label={`Column ${a}`} className="grid gap-1">
                {given.map((g) => (
                  <p key={g.join()} className="type-title tabular-nums">
                    {g[0]} + {g[1]}
                  </p>
                ))}
                {rows.slice(given.length).map(() => {
                  const i = index++;
                  return (
                    <div key={i} className={cn("flex items-center gap-1 type-title", marked.has(String(i)) && MARKED)}>
                      {a} +
                      <span onFocus={() => setBox([i, a])}>
                        <DigitBox
                          label={`Column ${a}, entry ${i + 1}, second number`}
                          value={number(i, 1)}
                          disabled={off}
                          onValue={(n) => put(i, n === null ? [] : [a, n])}
                        />
                      </span>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      ) : (
        <ol className="grid gap-1">
          {(s.given ?? []).map((g) => (
            <li key={(g as number[]).join()} className="type-title tabular-nums">
              {(g as number[]).join(" + ")}
            </li>
          ))}
          {Array.from({ length: Math.min(count, faces * faces - printed.size) }, (_, i) => (
            <li key={i} className={cn("flex items-center gap-2 type-title", marked.has(String(i)) && MARKED)}>
              {[0, 1].map((k) => (
                <React.Fragment key={k}>
                  {k === 1 && "+"}
                  <span onFocus={() => setBox([i, k])}>
                    <DigitBox
                      label={`Line ${i + 1}, die ${k + 1}`}
                      value={number(i, k)}
                      disabled={off}
                      onValue={(n) => {
                        const next = [k === 0 ? n : number(i, 0), k === 1 ? n : number(i, 1)];
                        put(i, next.every((v) => v === null) ? [] : next);
                      }}
                    />
                  </span>
                </React.Fragment>
              ))}
            </li>
          ))}
        </ol>
      )}
      {write}
    </div>
  );
}

function Board(props: Props) {
  const { stimulus: s, verdict, disabled = false, label, className, onSubmit } = props;
  const [value, set] = useBoardValue<ChanceListsResponse>(props.value, () => ({}), props.onChange);
  const { marked, off } = judged(verdict, disabled);
  const inner = { ...props, value, set, marked, off };
  return (
    <div role="group" aria-label={label ?? s.prompt} className={cn("flex w-full flex-col gap-4", className)}>
      <BoardPrompt text={s.prompt} speaker="none" small />
      {s.way === "tally" ? <Tally {...inner} /> : s.way === "throws" ? <Throws {...inner} /> : <Lists {...inner} />}
      <CheckRow value={value} onSubmit={onSubmit} disabled={off} />
    </div>
  );
}

/** Tally data or throws, or write out every outcome. */
export function ChanceListsBoard(props: Props) {
  return <Board key={JSON.stringify(props.stimulus)} {...props} />;
}
