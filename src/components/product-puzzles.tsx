import { BoardPrompt } from "./board-prompt";
import * as React from "react";
import { Undo2 } from "lucide-react";
import { Button as AriaButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { Chip } from "./answer-chips";
import { Button } from "./button";
import { DragGhost, dragReturn, type DragReturn } from "./drag-ghost";
import { judged, MARKED, ShapeArt, type ListBoardProps } from "./list-parts";
import { MathText } from "./math-text";
import { RouteNet } from "./route-net";
import { CheckRow, DigitBox, useBoardValue } from "./rule-parts";
import { usePickPlace } from "./use-pick-place";
import { WriteNumber } from "./write-number";

// Multiplication puzzles with several right answers (`strata.maths.product_puzzles@1`, MEP `product-puzzles`).
// Shaped that way because:
// - `fill`: nodes of one symbol share a shape and colour but each is typed, since "same means same" is what is tested.
// - `shapes`: an outline is dragged onto the grid, or its squares are coloured one by one (the keyboard's way); either
//   way it is placed only where it fits, never over another, and its covered numbers are then written.
// - `route`: the shapes' numbers are written and a way drawn; the product along it is never shown.
// - Nothing is judged here: every filling, placing and way that satisfies the rules is the server's to accept.

/** One box or place. */
export type PuzzleNode = {
  id: string;
  symbol?: string;
  given?: number;
  digits?: readonly string[];
  x?: number;
  y?: number;
};

/** `strata.maths.product_puzzles@1` stimulus payload. */
export type ProductPuzzleStimulus = {
  kind: "product_puzzles";
  task: "fill" | "shapes" | "route";
  prompt: string;
  nodes?: readonly PuzzleNode[];
  rules?: readonly {
    terms: readonly (string | number)[];
    ops?: readonly string[];
    rel?: string;
    value: string | number;
  }[];
  several?: boolean;
  grid?: readonly (readonly number[])[];
  shapes?: readonly { id: string; cells: readonly (readonly [number, number])[] }[];
  op?: "×" | "+";
  target?: number;
  every?: boolean;
  edges?: readonly (readonly [string, string])[];
  starts?: readonly string[];
  goals?: readonly string[];
};

/** A shape put down: where its (0, 0) is and the numbers written for its squares. */
export type Placement = { at: [number, number]; numbers?: (number | null)[] };

/** The response `check()` reads; which fields depends on the task. */
export type ProductPuzzleResponse = {
  values?: Record<string, number | null>;
  solutions?: number[];
  placements?: Record<string, Placement | Placement[]>;
  path?: string[];
  no_route?: boolean;
};

type Props = ListBoardProps<ProductPuzzleStimulus, ProductPuzzleResponse>;
type Inner = Props & {
  value: ProductPuzzleResponse;
  set: (next: ProductPuzzleResponse) => void;
  marked: Set<string>;
  off: boolean;
};

const SYMBOLS = [
  "circle",
  "triangle",
  "square",
  "star",
  "diamond",
  "hexagon",
  "pentagon",
  "heart",
  "trapezium",
  "oval",
];
const TINTS = ["bg-info-subtle", "bg-success-subtle", "bg-warning-subtle", "bg-muted", "bg-card"];

/** A shape and tint for each symbol, in the order they first appear. */
function looks(nodes: readonly PuzzleNode[]) {
  const names = [...new Set(nodes.flatMap((n) => (n.symbol ? [n.symbol] : [])))];
  return (symbol: string) => {
    const i = names.indexOf(symbol);
    const shape = SYMBOLS.includes(symbol) ? symbol : SYMBOLS[i % SYMBOLS.length]!;
    return { shape, tint: TINTS[i % TINTS.length]! };
  };
}

/** A rule with its printed numbers, an empty box where a number goes. */
function RuleText({ rule }: { rule: NonNullable<ProductPuzzleStimulus["rules"]>[number] }) {
  const term = (t: string | number) =>
    typeof t === "number" ? (
      <span>{t}</span>
    ) : (
      <span role="img" aria-label="box" className="inline-block size-5 border-2 border-foreground" />
    );
  return (
    <p className="flex flex-wrap items-center justify-center gap-2 type-title">
      {rule.terms.map((t, i) => (
        <React.Fragment key={i}>
          {i > 0 && <MathText>{rule.ops?.[i - 1] ?? ""}</MathText>}
          {term(t)}
        </React.Fragment>
      ))}
      <MathText>{rule.rel ?? "="}</MathText>
      {term(rule.value)}
    </p>
  );
}

function Fill({ stimulus: s, value, set, marked, off }: Inner) {
  const nodes = (s.nodes ?? []).filter((n) => !n.digits);
  const look = looks(nodes);
  const [active, setActive] = React.useState<string | null>(null);
  const put = (id: string, n: number | null) => set({ ...value, values: { ...value.values, [id]: n } });
  if (s.several) {
    const found = value.solutions ?? [];
    const rule = s.rules?.[0];
    return (
      <div className="grid justify-items-center gap-2">
        {rule && <RuleText rule={rule} />}
        <div className="flex flex-wrap justify-center gap-2">
          {Array.from({ length: Math.min(10, Math.max(1, found.length + 1)) }, (_, i) => (
            <DigitBox
              key={i}
              label={`Number ${i + 1}`}
              value={found[i]}
              disabled={off}
              status={found[i] !== undefined && marked.has(String(found[i])) ? "wrong" : undefined}
              onValue={(n) => {
                const next = [...found];
                if (n === null) next.splice(i, 1);
                else next[i] = n;
                set({ ...value, solutions: next });
              }}
            />
          ))}
        </div>
      </div>
    );
  }
  const by = new Map((s.nodes ?? []).map((n) => [n.id, n]));
  const xs = nodes.map((n) => n.x ?? 0);
  const ys = nodes.map((n) => n.y ?? 0);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const aspect = Math.min(3, Math.max(0.8, (x1 - x0 + 200) / (y1 - y0 + 200)));
  const px = (x: number) => ((x - x0 + 100) * 100) / (x1 - x0 + 200);
  const py = (y: number) => ((y - y0 + 100) * 100) / (y1 - y0 + 200);
  // A pyramid or tree is drawn joined: a product of boxes that sit below the box it makes.
  const lines = (s.rules ?? []).flatMap((r) => {
    const top = typeof r.value === "string" ? by.get(r.value) : undefined;
    const below = r.terms.map((t) => (typeof t === "string" ? by.get(t) : undefined));
    if (!top || below.some((n) => !n || (n.y ?? 0) <= (top.y ?? 0))) return [];
    return below.map((n) => [top, n!] as const);
  });
  return (
    <div className="grid justify-items-center gap-2">
      <div className="relative w-full max-w-xl" style={{ aspectRatio: aspect }}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden>
          {lines.map(([a, b], i) => (
            <line
              key={i}
              x1={px(a.x ?? 0)}
              y1={py(a.y ?? 0)}
              x2={px(b.x ?? 0)}
              y2={py(b.y ?? 0)}
              className="stroke-border"
              strokeWidth={2}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
        {nodes.map((n, i) => {
          const symbol = n.symbol ? look(n.symbol) : null;
          const name = `Box ${i + 1}${symbol ? `, ${symbol.shape}` : ""}`;
          return (
            <div
              key={n.id}
              className={cn(
                "absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center rounded-control p-1",
                symbol?.tint,
                marked.has(n.id) && MARKED,
              )}
              style={{ left: `${px(n.x ?? 0)}%`, top: `${py(n.y ?? 0)}%` }}
              onFocus={() => setActive(n.id)}
            >
              {symbol && <ShapeArt name={symbol.shape} className="size-4" />}
              {n.given !== undefined ? (
                <span
                  role="img"
                  aria-label={`${name}: ${n.given}`}
                  className="flex h-12 w-16 items-center justify-center rounded-control bg-muted type-title tabular-nums"
                >
                  {n.given}
                </span>
              ) : (
                <DigitBox label={name} value={value.values?.[n.id]} disabled={off} onValue={(v) => put(n.id, v)} />
              )}
            </div>
          );
        })}
      </div>
      {(s.rules ?? []).some((r) => [...r.terms, r.value].some((t) => typeof t === "number")) &&
        s.rules!.map((r, i) => <RuleText key={i} rule={r} />)}
      <WriteNumber into={active ? "the chosen box" : null} disabled={off} onUse={(d) => put(active!, Number(d))} />
    </div>
  );
}

type Cell = readonly [number, number];
const key = ([r, c]: Cell) => `${r}:${c}`;

/** The anchor at which `shape` covers exactly `cells`, or null. */
function anchorOf(shape: readonly Cell[], cells: readonly Cell[]): [number, number] | null {
  if (cells.length !== shape.length) return null;
  const has = new Set(cells.map(key));
  for (const [r, c] of cells)
    for (const [sr, sc] of shape) {
      const at: [number, number] = [r - sr, c - sc];
      if (shape.every(([a, b]) => has.has(key([at[0] + a, at[1] + b])))) return at;
    }
  return null;
}

function Outline({ cells }: { cells: readonly Cell[] }) {
  const rows = Math.max(...cells.map((c) => c[0])) + 1;
  const cols = Math.max(...cells.map((c) => c[1])) + 1;
  return (
    <span
      aria-hidden
      className="grid gap-0.5"
      style={{ gridTemplate: `repeat(${rows}, 1rem) / repeat(${cols}, 1rem)` }}
    >
      {cells.map(([r, c]) => (
        <span key={key([r, c])} className="border-2 border-foreground" style={{ gridRow: r + 1, gridColumn: c + 1 }} />
      ))}
    </span>
  );
}

function Shapes({ stimulus: s, value, set, marked, off }: Inner) {
  const grid = s.grid ?? [];
  const shapes = s.shapes ?? [];
  const [chosen, setChosen] = React.useState(shapes[0]?.id ?? "");
  const [painted, setPainted] = React.useState<Cell[]>([]);
  const [said, setSaid] = React.useState("");
  const [back, setBack] = React.useState<DragReturn | null>(null);
  const placed = (id: string): Placement[] => {
    const p = value.placements?.[id];
    return p === undefined ? [] : Array.isArray(p) ? p : [p];
  };
  const shapeOf = (id: string) => shapes.find((x) => x.id === id)!;
  const covered = (id: string, at: Cell): Cell[] =>
    shapeOf(id)
      .cells.map(([r, c]): Cell => [at[0] + r, at[1] + c])
      .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const write = (id: string, list: Placement[]) => {
    const next = { ...value.placements };
    if (!list.length) delete next[id];
    else next[id] = s.every ? list : list[0]!;
    set({ ...value, placements: next });
  };
  const place = (id: string, at: [number, number]) => {
    const cells = covered(id, at);
    if (cells.some(([r, c]) => grid[r]?.[c] === undefined)) return setSaid("Keep the shape on the grid.");
    if (!s.every) {
      const used = new Set(
        shapes.filter((x) => x.id !== id).flatMap((x) => placed(x.id).flatMap((p) => covered(x.id, p.at).map(key))),
      );
      if (cells.some((c) => used.has(key(c)))) return setSaid("Another shape is there.");
    }
    setSaid("");
    const mine = placed(id);
    if (s.every && mine.some((p) => key(p.at) === key(at))) return;
    write(id, s.every ? [...mine, { at }] : [{ at }]);
  };
  const drag = usePickPlace({
    locked: off,
    onDrop: (id, target) => {
      const [r, c] = target.split(":").map(Number);
      // The shape's first square goes under the finger.
      const [sr, sc] = shapeOf(id).cells[0]!;
      place(id, [r! - sr, c! - sc]);
      setChosen(id);
    },
    onMiss: (id, where, from) => setBack(dragReturn(id, where, from)),
  });
  const paint = (cell: Cell) => {
    const next = painted.some((p) => key(p) === key(cell))
      ? painted.filter((p) => key(p) !== key(cell))
      : [...painted, cell];
    const at = anchorOf(shapeOf(chosen).cells, next);
    if (at) {
      setPainted([]);
      place(chosen, at);
    } else setPainted(next.length >= shapeOf(chosen).cells.length ? [cell] : next);
  };
  const owner = new Map(
    shapes.flatMap((x, i) => placed(x.id).flatMap((p) => covered(x.id, p.at).map((c) => [key(c), i] as const))),
  );
  const [active, setActive] = React.useState<[string, number, number] | null>(null);
  // The box being written in, while its shape is still on the grid.
  const chosenBox = active && placed(active[0])[active[1]] ? active : null;
  const number = (id: string, i: number, k: number, n: number | null) => {
    const mine = placed(id);
    const numbers = covered(id, mine[i]!.at).map((_, j) => (j === k ? n : (mine[i]!.numbers?.[j] ?? null)));
    write(
      id,
      mine.map((p, j) => (j === i ? (numbers.every((v) => v === null) ? { at: p.at } : { at: p.at, numbers }) : p)),
    );
  };
  return (
    <div className="grid justify-items-center gap-3">
      <div role="group" aria-label="Shapes" className="flex flex-wrap justify-center gap-2">
        {shapes.map((x, i) => {
          const source = drag.source(x.id);
          return (
            <span key={x.id} onPointerDownCapture={source.onPointerDown} className="flex touch-none">
              <Chip
                on={chosen === x.id}
                disabled={off}
                label={`Shape ${i + 1}, ${x.cells.length} squares${placed(x.id).length ? ", placed" : ""}`}
                className={cn("flex h-auto items-center gap-2 py-2", marked.has(x.id) && MARKED)}
                onPress={() => {
                  if (drag.dragged()) return;
                  setChosen(x.id);
                  setPainted([]);
                }}
              >
                <span className="type-caption">{i + 1}</span>
                <Outline cells={x.cells} />
              </Chip>
            </span>
          );
        })}
      </div>
      <div className="grid gap-0.5" style={{ gridTemplateColumns: `repeat(${grid[0]?.length ?? 1}, minmax(0, 3rem))` }}>
        {grid.flatMap((row, r) =>
          row.map((n, c) => {
            const mine = owner.get(key([r, c]));
            const on = painted.some((p) => key(p) === key([r, c]));
            const target = drag.target(`${r}:${c}`);
            return (
              <span key={key([r, c])} ref={target.ref} className="flex">
                <AriaButton
                  aria-label={`Row ${r + 1}, column ${c + 1}: ${n}${mine !== undefined ? `, shape ${mine + 1}` : ""}`}
                  aria-pressed={on}
                  isDisabled={off}
                  onPress={() => paint([r, c])}
                  className={cn(
                    "flex size-12 cursor-pointer items-center justify-center border-2 border-border type-title tabular-nums data-[over]:border-primary",
                    mine !== undefined && "border-foreground bg-info-subtle",
                    on && "bg-warning-subtle",
                  )}
                  data-over={drag.drag?.over === `${r}:${c}` || undefined}
                >
                  {n}
                </AriaButton>
              </span>
            );
          }),
        )}
      </div>
      <p role="status" className="type-body-sm">
        {said}
      </p>
      {shapes.flatMap((x, i) =>
        placed(x.id).map((p, j) => {
          const name = `Shape ${i + 1}${s.every ? `, place ${j + 1}` : ""}`;
          return (
            <div
              key={`${x.id}:${j}`}
              role="group"
              aria-label={name}
              className="flex flex-wrap items-center justify-center gap-2 enter-moment"
            >
              <span className="type-label">{name}</span>
              {!s.every &&
                covered(x.id, p.at).map((_, k) => (
                  <span key={k} onFocus={() => setActive([x.id, j, k])}>
                    <DigitBox
                      label={`${name}, number ${k + 1}`}
                      value={p.numbers?.[k]}
                      disabled={off}
                      onValue={(n) => number(x.id, j, k, n)}
                    />
                  </span>
                ))}
              <Button
                variant="ghost"
                disabled={off}
                onPress={() => {
                  setActive(null);
                  write(
                    x.id,
                    placed(x.id).filter((_, k) => k !== j),
                  );
                }}
              >
                Take off {name.toLowerCase()}
              </Button>
            </div>
          );
        }),
      )}
      {!s.every && (
        <WriteNumber
          into={chosenBox ? "the chosen box" : null}
          disabled={off}
          onUse={(d) => number(chosenBox![0], chosenBox![1], chosenBox![2], Number(d))}
        />
      )}
      <DragGhost drag={drag.drag} back={back} onReturned={() => setBack(null)}>
        {(id) => <Outline cells={shapeOf(id).cells} />}
      </DragGhost>
    </div>
  );
}

function Route({ stimulus: s, value, set, off }: Inner) {
  const nodes = s.nodes ?? [];
  const look = looks(nodes);
  const path = value.no_route ? [] : (value.path ?? []);
  const [active, setActive] = React.useState<string | null>(null);
  const [said, setSaid] = React.useState("");
  const put = (id: string, n: number | null) => set({ ...value, values: { ...value.values, [id]: n } });
  const name = (id: string) => {
    const i = nodes.findIndex((n) => n.id === id);
    const n = nodes[i]!;
    const end = s.starts?.includes(id) ? ", start" : s.goals?.includes(id) ? ", finish" : "";
    return `Place ${i + 1}, ${n.symbol ? look(n.symbol).shape : n.given}${end}`;
  };
  const blank = nodes.filter((n) => n.given === undefined);
  return (
    <div className="grid justify-items-center gap-3">
      <RouteNet
        label="Way"
        nodes={nodes.map((n) => ({ id: n.id, x: n.x ?? 0, y: n.y ?? 0 }))}
        edges={(s.edges ?? []).map(([a, b]) => ({ a, b }))}
        path={path}
        disabled={off || !!value.no_route}
        onStep={(id) => {
          setSaid("");
          set({ ...value, path: [...path, id] });
        }}
        onRefuse={(id) => setSaid(`There is no line to ${name(id).toLowerCase()}.`)}
        nodeLabel={(n) => name(n.id)}
        face={(at) => {
          const n = nodes.find((x) => x.id === at.id)!;
          const symbol = n.symbol ? look(n.symbol) : null;
          const end = s.starts?.includes(n.id) ? "Start" : s.goals?.includes(n.id) ? "Finish" : null;
          return (
            <span className="relative grid justify-items-center">
              {symbol && <ShapeArt name={symbol.shape} className="size-5" />}
              <span className="type-label tabular-nums">{n.given ?? value.values?.[n.id] ?? ""}</span>
              {end && <span className="type-caption">{end}</span>}
            </span>
          );
        }}
      />
      <p role="status" className="type-body-sm">
        {said}
      </p>
      {blank.length > 0 && (
        <div role="group" aria-label="The shapes' numbers" className="flex flex-wrap justify-center gap-2">
          {blank.map((n) => (
            <span key={n.id} className="flex items-center gap-1" onFocus={() => setActive(n.id)}>
              {n.symbol && <ShapeArt name={look(n.symbol).shape} className="size-6" />}
              <DigitBox
                label={`Number for ${name(n.id).toLowerCase()}`}
                value={value.values?.[n.id]}
                disabled={off}
                onValue={(v) => put(n.id, v)}
              />
            </span>
          ))}
        </div>
      )}
      <div className="flex flex-wrap justify-center gap-2">
        <Button
          variant="outline"
          disabled={off || !path.length}
          onPress={() => set({ ...value, path: path.slice(0, -1) })}
        >
          <Undo2 aria-hidden />
          Undo step
        </Button>
        <Chip
          on={!!value.no_route}
          disabled={off}
          onPress={() => set({ values: value.values, ...(value.no_route ? {} : { no_route: true }) })}
        >
          No route
        </Chip>
        <WriteNumber into={active ? "the chosen box" : null} disabled={off} onUse={(d) => put(active!, Number(d))} />
      </div>
    </div>
  );
}

function Board(props: Props) {
  const { stimulus: s, verdict, disabled = false, label, className, onSubmit } = props;
  const [value, set] = useBoardValue<ProductPuzzleResponse>(props.value, () => ({}), props.onChange);
  const { marked, off } = judged(verdict, disabled);
  const inner = { ...props, value, set, marked, off };
  return (
    <div
      role="group"
      aria-label={label ?? s.prompt}
      className={cn("flex w-full flex-col items-center gap-4", className)}
    >
      <BoardPrompt text={s.prompt} speaker="none" small />
      <div className="w-full">
        {s.task === "fill" ? <Fill {...inner} /> : s.task === "shapes" ? <Shapes {...inner} /> : <Route {...inner} />}
      </div>
      <CheckRow value={value} onSubmit={onSubmit} disabled={off} />
    </div>
  );
}

/** Multiplication puzzles: fill the boxes, lay shapes on a grid or draw a way with a product. */
export function ProductPuzzlesBoard(props: Props) {
  return <Board key={JSON.stringify(props.stimulus)} {...props} />;
}
