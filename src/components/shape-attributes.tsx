import * as React from "react";
import { Button as AriaButton } from "react-aria-components";
import { cn } from "../lib/utils";
import type { SceneData, ScenePoint } from "../lib/scene";
import { Act, Chip, NumberKeys, toggled } from "./answer-chips";
import { PictureScene } from "./picture-scene";
import { QuestionFrame, type QuestionBoardProps } from "./question-frame";
import { useDraft } from "./use-draft";

// Shape questions (`strata.maths.shape_attributes@1`): counting sides, colouring and joining by class, grid
// constructions, mirrors and fold lines. Shapes are `PictureScene`s, so they are the server's geometry drawn; no side
// count is printed. It reports what was done and never judges.

/** A shape drawn as a one-thing scene. */
export type AttributeShape = { id: string; alt: string; scene: SceneData };

/** `strata.maths.shape_attributes@1` stimulus. */
export type ShapeAttributesStimulus = {
  kind: "shape_attributes";
  task:
    | "count_sides"
    | "colour_by_class"
    | "match_name"
    | "count_sticks"
    | "differs"
    | "construct"
    | "layer_count"
    | "mirror"
    | "symmetry";
  prompt: string;
  instruction: string;
  shapes: readonly AttributeShape[];
  ask: readonly ("sides" | "vertices" | "total" | "signs")[];
  colours: readonly string[];
  names: readonly string[];
  pairs: readonly (readonly [string, string])[];
  constraint: "squares" | "triangle" | "copies" | "house" | null;
  grid: readonly [number, number];
  positions: number;
  copies: Readonly<Record<string, readonly (readonly [number, number])[]>>;
  scene: SceneData | null;
  options: readonly AttributeShape[];
  outlines: Readonly<Record<string, readonly (readonly [number, number])[]>>;
};

/** A coloured cell of a shape grid: column, row, colour. */
export type ShapeCell = [number, number, string];

/** `strata.maths.shape_attributes@1` response: which fields depends on `task` and `constraint`. */
export type ShapeAttributesResponse = {
  sides?: Record<string, number>;
  vertices?: Record<string, number>;
  total?: number;
  signs?: string[];
  colours?: Record<string, string>;
  joins?: [string, string][];
  selected?: string[];
  count?: number;
  choice?: string;
  circled?: string[];
  fold?: Record<string, ScenePoint[]>;
  squares?: ScenePoint[][];
  areas?: (number | null)[];
  cells?: ShapeCell[];
  triangles?: ShapeCell[][];
  square?: ScenePoint[];
  triangle?: ScenePoint[];
  windows?: ScenePoint[][];
  door?: ScenePoint[];
};

/** Props of `ShapeAttributesBoard`. */
export type ShapeAttributesBoardProps = QuestionBoardProps<ShapeAttributesStimulus, ShapeAttributesResponse>;

const PAINT: Readonly<Record<string, string>> = {
  red: "bg-danger-subtle",
  blue: "bg-info-subtle",
  green: "bg-success-subtle",
  yellow: "bg-warning-subtle",
};

type Part = { response: ShapeAttributesResponse; set: (r: ShapeAttributesResponse) => void; off: boolean };

function Figure({ figure, colour }: { figure: AttributeShape; colour?: string }) {
  const scene = colour
    ? {
        ...figure.scene,
        nodes: figure.scene.nodes.map((n) =>
          n.type === "shape" ? { ...n, props: { ...n.props, colour, fill: true } } : n,
        ),
      }
    : figure.scene;
  return <PictureScene scene={scene} alt={figure.alt} className="w-28" />;
}

const PICK =
  "press grid min-h-(--control-h-touch) cursor-pointer justify-items-center gap-1 rounded-surface border border-border p-1 type-caption disabled:cursor-default";

function Tile({
  figure,
  on,
  onPress,
  off,
  colour,
  label,
  note,
}: {
  figure: AttributeShape;
  on?: boolean;
  onPress: () => void;
  off: boolean;
  colour?: string;
  label?: string;
  note?: string;
}) {
  return (
    <AriaButton
      aria-label={label ?? figure.alt}
      aria-pressed={on}
      isDisabled={off}
      onClick={onPress}
      className={cn(PICK, on && "border-2 border-primary bg-info-subtle")}
    >
      <Figure figure={figure} colour={colour} />
      {note && <span>{note}</span>}
    </AriaButton>
  );
}

const Tiles = ({ children }: { children: React.ReactNode }) => (
  <div className="flex flex-wrap justify-center gap-2">{children}</div>
);

function Sides({ stimulus, response, set, off }: Part & { stimulus: ShapeAttributesStimulus }) {
  const { shapes, ask } = stimulus;
  return (
    <>
      {shapes.map((s, i) => (
        <div key={s.id} className="grid w-full justify-items-center gap-1">
          <Figure figure={s} />
          {(["sides", "vertices"] as const)
            .filter((k) => ask.includes(k))
            .map((k) => (
              <NumberKeys
                key={k}
                label={`${k === "sides" ? "Sides" : "Corners"} of shape ${i + 1}`}
                value={response[k]?.[s.id]}
                max={12}
                disabled={off}
                onValue={(n) => set({ ...response, [k]: { ...response[k], [s.id]: n } })}
              />
            ))}
        </div>
      ))}
      {ask.includes("total") && (
        <NumberKeys
          label="Altogether"
          value={response.total}
          max={30}
          disabled={off}
          onValue={(total) => set({ ...response, total })}
        />
      )}
      {ask.includes("signs") &&
        shapes.slice(1).map((s, gap) => (
          <div key={s.id} role="group" aria-label={`Sign ${gap + 1}`} className="flex gap-1">
            <span className="type-label">Shape {gap + 1}</span>
            {["<", ">", "="].map((sign) => (
              <Chip
                key={sign}
                on={response.signs?.[gap] === sign}
                disabled={off}
                label={`Sign ${gap + 1} ${sign}`}
                onPress={() => {
                  const signs = Array.from({ length: shapes.length - 1 }, (_, k) => response.signs?.[k] ?? "");
                  signs[gap] = sign;
                  set({ ...response, signs });
                }}
              >
                {sign}
              </Chip>
            ))}
            <span className="type-label">Shape {gap + 2}</span>
          </div>
        ))}
    </>
  );
}

// Snap points for a fold line: the outline's corners and the middle of each side, so a finger or a key can hit them.
function snapPoints(outline: readonly (readonly [number, number])[]): ScenePoint[] {
  return outline.flatMap((a, i) => {
    const b = outline[(i + 1) % outline.length]!;
    return [
      [a[0], a[1]],
      [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
    ] as ScenePoint[];
  });
}

function Fold({
  id,
  number,
  outline,
  line,
  onLine,
  off,
}: {
  id: string;
  number: number;
  outline: readonly (readonly [number, number])[];
  line: ScenePoint[] | undefined;
  onLine: (line: ScenePoint[]) => void;
  off: boolean;
}) {
  const xs = outline.map((p) => p[0]);
  const ys = outline.map((p) => p[1]);
  const side = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  const pad = side * 0.15;
  const x0 = (Math.max(...xs) + Math.min(...xs)) / 2 - side / 2 - pad;
  const y0 = (Math.max(...ys) + Math.min(...ys)) / 2 - side / 2 - pad;
  const size = side + 2 * pad;
  const [start, setStart] = React.useState<ScenePoint | null>(null);
  return (
    <div className="relative aspect-square w-full max-w-xs" data-fold={id}>
      <svg viewBox={`${x0} ${y0} ${size} ${size}`} className="absolute inset-0 size-full" aria-hidden>
        <polygon
          points={outline.map((p) => p.join(",")).join(" ")}
          className="fill-muted stroke-foreground"
          strokeWidth={size / 150}
        />
        {line && line.length === 2 && (
          <line
            x1={line[0]![0]}
            y1={line[0]![1]}
            x2={line[1]![0]}
            y2={line[1]![1]}
            className="stroke-primary"
            strokeWidth={size / 80}
            strokeDasharray={`${size / 30}`}
          />
        )}
      </svg>
      {snapPoints(outline).map((p, i) => (
        <AriaButton
          key={i}
          isDisabled={off}
          aria-label={`Shape ${number} fold point ${i + 1}`}
          aria-pressed={start?.[0] === p[0] && start?.[1] === p[1]}
          style={{ left: `${((p[0] - x0) / size) * 100}%`, top: `${((p[1] - y0) / size) * 100}%` }}
          className="absolute grid size-12 -translate-x-1/2 -translate-y-1/2 cursor-pointer place-items-center rounded-pill"
          onClick={() => {
            if (!start) return setStart(p);
            if (start[0] !== p[0] || start[1] !== p[1]) onLine([start, p]);
            setStart(null);
          }}
        >
          <span
            aria-hidden
            className={cn(
              "size-3 rounded-pill bg-foreground",
              start?.[0] === p[0] && start?.[1] === p[1] && "size-5 bg-primary",
            )}
          />
        </AriaButton>
      ))}
    </div>
  );
}

const GRID_BUTTON = "size-12 shrink-0 cursor-pointer border border-border type-caption";

function Squares({ grid, response, set, off }: Part & { grid: readonly [number, number] }) {
  const [start, setStart] = React.useState<ScenePoint | null>(null);
  const squares = response.squares ?? [];
  const areas = squares.map((_, i) => response.areas?.[i] ?? null);
  const corner = ([x, y]: ScenePoint) => {
    if (!start) return setStart([x, y]);
    const side = Math.min(Math.abs(x - start[0]), Math.abs(y - start[1]));
    setStart(null);
    if (!side) return;
    const x0 = x < start[0] ? start[0] - side : start[0];
    const y0 = y < start[1] ? start[1] - side : start[1];
    const square: ScenePoint[] = [
      [x0, y0],
      [x0 + side, y0],
      [x0 + side, y0 + side],
      [x0, y0 + side],
    ];
    set({ squares: [...squares, square], areas: [...areas, null] });
  };
  return (
    <>
      <p className="type-caption">Tap two opposite corners of a square.</p>
      <div className="max-w-full overflow-auto">
        <div
          role="group"
          aria-label="Grid points"
          className="grid w-max"
          style={{ gridTemplateColumns: `repeat(${grid[0] + 1}, auto)` }}
        >
          {Array.from({ length: (grid[1] + 1) * (grid[0] + 1) }, (_, i) => {
            const at: ScenePoint = [i % (grid[0] + 1), Math.floor(i / (grid[0] + 1))];
            const used = squares.some((s) => s.some((p) => p[0] === at[0] && p[1] === at[1]));
            return (
              <AriaButton
                key={i}
                isDisabled={off}
                aria-label={`Point ${at[0]}, ${at[1]}`}
                aria-pressed={start?.[0] === at[0] && start?.[1] === at[1]}
                onClick={() => corner(at)}
                className="grid size-12 cursor-pointer place-items-center"
              >
                <span aria-hidden className={cn("size-3 rounded-pill bg-border", used && "size-4 bg-primary")} />
              </AriaButton>
            );
          })}
        </div>
      </div>
      <ol aria-label="Your squares" className="grid gap-2">
        {squares.map((s, k) => (
          <li key={k} className="grid justify-items-center gap-1">
            <NumberKeys
              label={`Small squares in square ${k + 1}, from column ${s[0]![0]} row ${s[0]![1]}`}
              value={areas[k]}
              max={Math.max(36, Math.min(...grid) ** 2)}
              min={1}
              disabled={off}
              onValue={(n) => set({ squares, areas: areas.map((a, j) => (j === k ? n : a)) })}
            />
            <Act
              disabled={off}
              label={`Remove square ${k + 1}`}
              onPress={() =>
                set({ squares: squares.filter((_, j) => j !== k), areas: areas.filter((_, j) => j !== k) })
              }
            >
              Remove
            </Act>
          </li>
        ))}
      </ol>
    </>
  );
}

function Triangles({
  grid,
  positions,
  response,
  set,
  off,
}: Part & { grid: readonly [number, number]; positions: number }) {
  const [drawing, setDrawing] = React.useState<ShapeCell[]>([]);
  const [cols, rows] = grid;
  const h = Math.sqrt(3) / 2;
  const at = (i: number, j: number): [number, number] => [i + j / 2, (rows - j) * h];
  const cells: { cell: ShapeCell; points: [number, number][] }[] = [];
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      cells.push({ cell: [i, j, "up"], points: [at(i, j), at(i + 1, j), at(i, j + 1)] });
      cells.push({ cell: [i, j, "down"], points: [at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)] });
    }
  const single = positions === 1;
  const current = single ? (response.cells ?? []) : drawing;
  const has = (c: ShapeCell) => current.some((x) => x[0] === c[0] && x[1] === c[1] && x[2] === c[2]);
  const press = (c: ShapeCell) => {
    if (off) return;
    const next = has(c) ? current.filter((x) => x[0] !== c[0] || x[1] !== c[1] || x[2] !== c[2]) : [...current, c];
    if (single) set({ cells: next });
    else setDrawing(next);
  };
  const done = response.triangles ?? [];
  // Not React Aria's Button: it renders an HTML `<button>`, which cannot be a polygon inside this SVG.
  return (
    <>
      <svg
        viewBox={`-0.1 -0.1 ${cols + rows / 2 + 0.2} ${rows * h + 0.2}`}
        role="group"
        aria-label="Triangle grid"
        className="w-full max-w-md"
      >
        {cells.map(({ cell, points }) => (
          <polygon
            key={cell.join("-")}
            role="button"
            tabIndex={off ? -1 : 0}
            aria-label={`Triangle ${cell[2]} ${cell[0] + 1}, ${cell[1] + 1}`}
            aria-pressed={has(cell)}
            points={points.map((p) => p.join(",")).join(" ")}
            strokeWidth={0.03}
            className={cn("cursor-pointer stroke-foreground", has(cell) ? "fill-primary" : "fill-card")}
            onClick={() => press(cell)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" && e.key !== " ") return;
              e.preventDefault();
              press(cell);
            }}
          />
        ))}
      </svg>
      {!single && (
        <>
          <Act
            disabled={off || drawing.length === 0}
            onPress={() => {
              set({ triangles: [...done, drawing] });
              setDrawing([]);
            }}
          >
            Keep this triangle
          </Act>
          <p className="type-label">
            Kept: {done.length} of {positions}
          </p>
          {done.length > 0 && (
            <Act disabled={off} onPress={() => set({ triangles: done.slice(0, -1) })}>
              Take back the last one
            </Act>
          )}
        </>
      )}
    </>
  );
}

function Copies({
  grid,
  copies,
  response,
  set,
  off,
}: Part & { grid: readonly [number, number]; copies: ShapeAttributesStimulus["copies"] }) {
  const colours = Object.keys(copies);
  const [paint, setPaint] = React.useState(colours[0] ?? "");
  const cells = response.cells ?? [];
  return (
    <>
      <div role="group" aria-label="Colours" className="flex gap-1">
        {colours.map((c) => (
          <Chip key={c} on={paint === c} disabled={off} onPress={() => setPaint(c)}>
            {c}
          </Chip>
        ))}
      </div>
      <div className="max-w-full overflow-auto">
        <div
          role="group"
          aria-label="Grid squares"
          className="grid w-max"
          style={{ gridTemplateColumns: `repeat(${grid[0]}, auto)` }}
        >
          {Array.from({ length: grid[0] * grid[1] }, (_, i) => {
            const [c, r] = [i % grid[0], Math.floor(i / grid[0])];
            const original = colours.find((k) => copies[k]!.some((p) => p[0] === c && p[1] === r));
            const mine = cells.find((p) => p[0] === c && p[1] === r);
            const colour = original ?? mine?.[2];
            return (
              <AriaButton
                key={i}
                isDisabled={off || !!original}
                aria-label={`Square ${c + 1}, ${r + 1}${colour ? `, ${colour}${original ? " given" : ""}` : ""}`}
                onClick={() => set({ cells: mine ? cells.filter((p) => p !== mine) : [...cells, [c, r, paint]] })}
                className={cn(GRID_BUTTON, colour && PAINT[colour], original && "border-2 border-foreground")}
              >
                {colour?.[0]}
              </AriaButton>
            );
          })}
        </div>
      </div>
    </>
  );
}

const PARTS = ["square", "triangle", "window", "door"] as const;
type HousePart = (typeof PARTS)[number];

function House({ response, set, off }: Part) {
  const [part, setPart] = React.useState<HousePart>("square");
  const [taps, setTaps] = React.useState<ScenePoint[]>([]);
  const [cursor, setCursor] = React.useState<ScenePoint>([50, 50]);
  const place = (p: ScenePoint) => {
    if (off) return;
    const next = [...taps, p];
    if (next.length < (part === "triangle" ? 3 : 2)) return setTaps(next);
    setTaps([]);
    if (part === "triangle") return set({ ...response, triangle: next });
    const [a, b] = next as [ScenePoint, ScenePoint];
    const rect: ScenePoint[] = [
      [a[0], a[1]],
      [b[0], a[1]],
      [b[0], b[1]],
      [a[0], b[1]],
    ];
    if (part === "window") set({ ...response, windows: [...(response.windows ?? []), rect] });
    else set({ ...response, [part]: rect });
  };
  const drawn = [response.square, response.triangle, response.door, ...(response.windows ?? [])].filter(
    (p): p is ScenePoint[] => !!p,
  );
  return (
    <>
      <div role="group" aria-label="Part to draw" className="flex flex-wrap justify-center gap-1">
        {PARTS.map((p) => (
          <Chip
            key={p}
            on={part === p}
            disabled={off}
            onPress={() => {
              setPart(p);
              setTaps([]);
            }}
          >
            {p}
          </Chip>
        ))}
        <Act
          disabled={off}
          onPress={() => {
            setTaps([]);
            set({});
          }}
        >
          Start again
        </Act>
      </div>
      <p className="type-caption">
        {part === "triangle" ? "Tap three corners." : "Tap two opposite corners."} Or move with the arrow keys and press
        Enter.
      </p>
      <svg
        viewBox="0 0 100 100"
        role="application"
        tabIndex={off ? -1 : 0}
        aria-label={`Drawing board, cursor at ${cursor[0]}, ${cursor[1]}, ${drawn.length} parts drawn`}
        className="aspect-square w-full max-w-sm rounded-surface border border-border bg-card"
        onClick={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          if (!box.width) return;
          const snap = (v: number) => Math.max(0, Math.min(100, Math.round(v / 5) * 5));
          place([snap(((e.clientX - box.left) / box.width) * 100), snap(((e.clientY - box.top) / box.height) * 100)]);
        }}
        onKeyDown={(e) => {
          const by: Record<string, ScenePoint> = {
            ArrowLeft: [-5, 0],
            ArrowRight: [5, 0],
            ArrowUp: [0, -5],
            ArrowDown: [0, 5],
          };
          const move = by[e.key];
          if (move) {
            e.preventDefault();
            setCursor(([x, y]) => [Math.max(0, Math.min(100, x + move[0])), Math.max(0, Math.min(100, y + move[1]))]);
          } else if (e.key === "Enter") {
            e.preventDefault();
            place(cursor);
          }
        }}
      >
        {drawn.map((points, i) => (
          <polygon key={i} points={points.map((p) => p.join(",")).join(" ")} className="fill-none stroke-foreground" />
        ))}
        {taps.map((p, i) => (
          <circle key={i} cx={p[0]} cy={p[1]} r={2} className="fill-primary" />
        ))}
        <circle cx={cursor[0]} cy={cursor[1]} r={2.5} className="fill-none stroke-ring" />
      </svg>
    </>
  );
}

function Question({
  stimulus,
  value,
  onChange,
  onSubmit,
  verdict,
  disabled = false,
  label = "Shape question",
  className,
}: ShapeAttributesBoardProps) {
  const [response, set] = useDraft<ShapeAttributesResponse>(value, () => ({}), onChange);
  const [brush, setBrush] = React.useState(stimulus.colours[0] ?? stimulus.names[0] ?? "");
  const off = disabled || !!verdict;
  const { task, shapes, constraint, grid } = stimulus;
  const selected = response.selected ?? [];
  const part = { response, set, off };

  let body: React.ReactNode;
  // Sent as built: parts the learner left empty are completed so the shape of the response is right.
  let out: ShapeAttributesResponse = response;
  let ready = Object.keys(response).length > 0;

  if (task === "count_sides") {
    body = <Sides stimulus={stimulus} {...part} />;
  } else if (task === "colour_by_class") {
    const colours = response.colours ?? {};
    out = { colours };
    body = (
      <>
        <div role="group" aria-label="Colours" className="flex gap-1">
          {stimulus.colours.map((c) => (
            <Chip key={c} on={brush === c} disabled={off} onPress={() => setBrush(c)}>
              {c}
            </Chip>
          ))}
        </div>
        <Tiles>
          {shapes.map((s) => (
            <Tile
              key={s.id}
              figure={s}
              off={off}
              colour={colours[s.id]}
              label={`${s.alt}${colours[s.id] ? `, ${colours[s.id]}` : ""}`}
              note={colours[s.id]}
              onPress={() => {
                const next = { ...colours };
                if (next[s.id] === brush) delete next[s.id];
                else next[s.id] = brush;
                set({ colours: next });
              }}
            />
          ))}
        </Tiles>
      </>
    );
  } else if (task === "match_name") {
    const joins = response.joins ?? [];
    out = { joins };
    body = (
      <>
        <div role="group" aria-label="Names" className="flex flex-wrap justify-center gap-1">
          {stimulus.names.map((n) => (
            <Chip key={n} on={brush === n} disabled={off} onPress={() => setBrush(n)}>
              {n}
            </Chip>
          ))}
        </div>
        <Tiles>
          {shapes.map((s) => {
            const names = joins.filter((j) => j[1] === s.id).map((j) => j[0]);
            return (
              <Tile
                key={s.id}
                figure={s}
                off={off}
                label={`${s.alt}${names.length ? `, joined to ${names.join(" and ")}` : ""}`}
                note={names.join(", ")}
                onPress={() =>
                  set({
                    joins: names.includes(brush)
                      ? joins.filter((j) => j[0] !== brush || j[1] !== s.id)
                      : [...joins, [brush, s.id]],
                  })
                }
              />
            );
          })}
        </Tiles>
      </>
    );
  } else if (task === "count_sticks" || task === "differs") {
    out = { selected };
    const tile = (s: AttributeShape, choose: boolean) => (
      <Tile
        key={s.id}
        figure={s}
        off={off || !choose}
        on={choose ? selected.includes(s.id) : undefined}
        onPress={() => set({ selected: toggled(selected, s.id) })}
      />
    );
    body =
      task === "differs" ? (
        <Tiles>
          {stimulus.pairs.map(([a, b]) => (
            <div key={b} className="grid gap-1">
              {tile(
                shapes.find((s) => s.id === a)!,
                false,
              )}
              {tile(
                shapes.find((s) => s.id === b)!,
                true,
              )}
            </div>
          ))}
        </Tiles>
      ) : (
        <Tiles>{shapes.map((s, i) => tile(s, i > 0))}</Tiles>
      );
  } else if (task === "layer_count") {
    ready = response.count !== undefined;
    body = (
      <>
        <PictureScene scene={stimulus.scene!} alt="A solid made of cubes" className="max-w-sm" />
        <NumberKeys label="Cubes" value={response.count} max={64} disabled={off} onValue={(count) => set({ count })} />
      </>
    );
  } else if (task === "mirror") {
    ready = response.choice !== undefined;
    body = (
      <>
        <Figure figure={shapes[0]!} />
        <Tiles>
          {stimulus.options.map((o) => (
            <Tile key={o.id} figure={o} off={off} on={response.choice === o.id} onPress={() => set({ choice: o.id })} />
          ))}
        </Tiles>
      </>
    );
  } else if (task === "symmetry") {
    const circled = response.circled ?? [];
    const fold = response.fold ?? {};
    out = { circled, fold };
    body = (
      <>
        <Tiles>
          {shapes.map((s) => (
            <Tile
              key={s.id}
              figure={s}
              off={off}
              on={circled.includes(s.id)}
              onPress={() => {
                const next = { ...fold };
                delete next[s.id];
                set({ circled: toggled(circled, s.id), fold: next });
              }}
            />
          ))}
        </Tiles>
        {shapes.map((s, i) =>
          circled.includes(s.id) && stimulus.outlines[s.id] ? (
            <Fold
              key={s.id}
              id={s.id}
              number={i + 1}
              outline={stimulus.outlines[s.id]!}
              line={fold[s.id]}
              off={off}
              onLine={(line) => set({ circled, fold: { ...fold, [s.id]: line } })}
            />
          ) : null,
        )}
      </>
    );
  } else if (constraint === "squares") {
    const squares = response.squares ?? [];
    const areas = squares.map((_, i) => response.areas?.[i] ?? null);
    if (squares.length) out = { squares, areas };
    ready = squares.length > 0 && areas.every((a) => a !== null);
    body = <Squares grid={grid} {...part} />;
  } else if (constraint === "triangle") {
    body = <Triangles grid={grid} positions={stimulus.positions} {...part} />;
  } else if (constraint === "copies") {
    body = <Copies grid={grid} copies={stimulus.copies} {...part} />;
  } else {
    out = { windows: [], ...response };
    ready = !!(response.square && response.triangle && response.door);
    body = <House {...part} />;
  }

  return (
    <QuestionFrame
      label={label}
      prompt={stimulus.prompt}
      verdict={verdict}
      ready={ready}
      disabled={off}
      submit={onSubmit && (() => onSubmit(out))}
      className={className}
    >
      {body}
    </QuestionFrame>
  );
}

/** A shape question. */
export function ShapeAttributesBoard(props: ShapeAttributesBoardProps) {
  // Keyed by the question: the draft and what is picked up must not carry into the next one.
  return <Question key={JSON.stringify(props.stimulus)} {...props} />;
}
