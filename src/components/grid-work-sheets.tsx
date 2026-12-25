import * as React from "react";
import { Undo2 } from "lucide-react";
import { Chip } from "./answer-chips";
import { Button } from "./button";
import { Input } from "./field";
import {
  cellCorners,
  latticeCells,
  latticeDots,
  LatticeFigure,
  LatticeSheet,
  Line,
  pointsAttr,
  samePoint,
  Words,
  type Basis,
  type Geometry,
  type Lattice,
  type LatticePoint,
  type LatticeSegment,
  type SheetTarget,
} from "./grid-lattice";

// The `grid_work` tasks on a sheet: split a number grid, draw figures, plot, relate lines, shade and show fractions
// (`strata_python.maths._grid_draw` and `_grid_marks`). Shaped that way because:
// - Nothing is measured or counted on screen: no area, perimeter, total or validity, since working them out is the
//   question. Only what was done is shown back.
// - The pupil's marks are exactly the response; printed lines and cells stay printed and are never sent.
// - One tool is in hand at a time (lines, squares, rub out, a number), chosen by name, so a tap means one thing.
// - Every mark can be made with the keys, through the sheet's targets, and taken back with Undo.

type Cell = readonly [number, number];
type Segment = readonly [LatticePoint, LatticePoint];

/** One figure of a `draw` question as printed. */
export type GridDrawItem = {
  id: string;
  label?: string;
  given?: { segments?: readonly LatticeSegment[]; cells?: readonly Cell[] };
  context?: readonly LatticeSegment[];
  original?: readonly LatticeSegment[];
  basis?: Basis;
  cuts?: boolean;
  writes?: readonly { id: string; label?: string }[];
};
/** What the pupil made of one `draw` item. */
export type GridFigure = {
  item: string;
  segments?: Segment[];
  cells?: Cell[];
  writes?: Record<string, string>;
  areas?: { at: [number, number]; value: string }[];
};

/** A `shade` outline, in units of its own. */
export type GridShadeItem = {
  id: string;
  outline: readonly LatticePoint[];
  divisions?: readonly LatticeSegment[];
};

/** A line of a `lines` question as printed. */
export type GridShownLine = { id: string; a: LatticePoint; b: LatticePoint };

export type SheetStimulus = {
  lattice?: Lattice;
  grid?: readonly (string | readonly (number | null)[])[];
  parts?: number;
  colours?: readonly string[];
  items?: readonly (GridDrawItem | GridShadeItem)[];
  use?: "segments" | "cells" | "either";
  shown_points?: readonly LatticePoint[];
  shown_segments?: readonly LatticeSegment[];
  mirror?: LatticeSegment | null;
  draws?: { lines?: boolean; fills?: boolean };
  mode?: "draw" | "join" | "mark";
  shown?: readonly GridShownLine[];
  labels?: readonly string[];
  dots?: readonly LatticePoint[];
  quads?: readonly string[];
  snap?: number | null;
  terms?: number;
  subtract?: boolean;
};

export type SheetResponse = {
  parts?: Cell[][];
  figures?: GridFigure[];
  points?: [number, number][];
  segments?: (Segment | { label: string; a: LatticePoint; b: LatticePoint })[];
  fills?: { at: [number, number]; colour: string }[] | Record<string, Cell[]>;
  quads?: Record<string, LatticePoint[]>;
  parallel?: [string, string][];
  perpendicular?: [string, string][];
  shaded?: { item: string; polygons: [number, number][][] }[];
  units?: Cell[][];
  crossed?: Cell[];
};

type Props = {
  stimulus: SheetStimulus;
  response: SheetResponse;
  set: (next: SheetResponse) => void;
  off: boolean;
};

const PAINT = [
  "fill-info/35",
  "fill-warning/35",
  "fill-success/35",
  "fill-danger/35",
  "fill-primary/35",
  "fill-muted-foreground/35",
];
const NAMED: Readonly<Record<string, string>> = {
  red: "fill-danger/35",
  blue: "fill-info/35",
  green: "fill-success/35",
  yellow: "fill-warning/35",
};
const paint = (n: number, colour?: string) => (colour && NAMED[colour]) || PAINT[n % PAINT.length]!;

const at = (p: LatticePoint) => `${p[0]}, ${p[1]}`;
/** A lattice point as a person counts it. */
const said = (p: LatticePoint) => `${p[0] + 1}, ${p[1] + 1}`;
const same = (a: Segment, b: Segment) =>
  (samePoint(a[0], b[0]) && samePoint(a[1], b[1])) || (samePoint(a[0], b[1]) && samePoint(a[1], b[0]));
const has = (cells: readonly Cell[], c: Cell) => cells.some((p) => samePoint(p, c));
const toggle = (cells: readonly Cell[], c: Cell): Cell[] =>
  has(cells, c) ? cells.filter((p) => !samePoint(p, c)) : [...cells, c];
const point = (p: LatticePoint): [number, number] => [p[0], p[1]];
const round = (n: number, step: number) => +(Math.round(n / step) * step).toFixed(2);

const dotTargets = (lattice: Lattice, held?: LatticePoint | null): SheetTarget[] =>
  latticeDots(lattice).map((p) => ({
    key: at(p),
    at: p,
    label: `Dot ${said(p)}`,
    pressed: !!held && samePoint(held, p),
  }));
const cellTargets = (cells: readonly Cell[], note: (c: Cell) => string): SheetTarget[] =>
  cells.map((c) => ({ key: at(c), at: c, cell: true, label: `Square ${said(c)}${note(c)}` }));

/** The tools in hand, one at a time. */
function Tools<T extends string>({
  tools,
  tool,
  set,
  off,
}: {
  tools: readonly (readonly [T, string])[];
  tool: T;
  set: (t: T) => void;
  off: boolean;
}) {
  return (
    <div role="group" aria-label="Tool" className="flex flex-wrap justify-center gap-2">
      {tools.map(([id, name]) => (
        <Chip key={id} on={tool === id} disabled={off} label={name} onPress={() => set(id)}>
          {name}
        </Chip>
      ))}
    </div>
  );
}

/** Sets the response and remembers what it was, for Undo. */
function useHistory({ response, set, off }: Props) {
  const [past, setPast] = React.useState<SheetResponse[]>([]);
  // Boxes and choices are answered beside the sheet: a mark or an Undo leaves them as they are now.
  const keep = (next: SheetResponse): SheetResponse => {
    const { values } = response as { values?: unknown };
    return values ? ({ ...next, values } as SheetResponse) : next;
  };
  return {
    change: (next: SheetResponse) => {
      setPast((p) => [...p.slice(-60), response]);
      set(keep(next));
    },
    undo: (
      <Button
        variant="outline"
        disabled={off || !past.length}
        onPress={() => {
          set(keep(past.at(-1)!));
          setPast(past.slice(0, -1));
        }}
      >
        <Undo2 aria-hidden />
        Undo
      </Button>
    ),
  };
}

function CellFill({ g, cells, className }: { g: Geometry; cells: readonly Cell[]; className: string }) {
  return (
    <>
      {cells.map((c) => (
        <polygon key={at(c)} points={pointsAttr(g, cellCorners(c))} className={className} />
      ))}
    </>
  );
}

/** The outside edges of a set of squares, as segments. */
function outline(cells: readonly Cell[]): Segment[] {
  return cells.flatMap(([c, r]) => {
    const side = (other: Cell, a: LatticePoint, b: LatticePoint): Segment[] => (has(cells, other) ? [] : [[a, b]]);
    return [
      ...side([c, r - 1], [c, r], [c + 1, r]),
      ...side([c, r + 1], [c, r + 1], [c + 1, r + 1]),
      ...side([c - 1, r], [c, r], [c, r + 1]),
      ...side([c + 1, r], [c + 1, r], [c + 1, r + 1]),
    ];
  });
}

function Split(props: Props) {
  const { stimulus, response, off } = props;
  const rows = (stimulus.grid ?? []) as readonly (readonly (number | null)[])[];
  const count = stimulus.parts ?? 2;
  const parts = Array.from({ length: count }, (_, n) => response.parts?.[n] ?? []);
  const [part, setPart] = React.useState(0);
  const history = useHistory(props);
  const cells: Cell[] = rows.flatMap((row, r) => row.flatMap((v, c): Cell[] => (v === null ? [] : [[c, r]])));
  const lattice: Lattice = { cols: Math.max(1, ...rows.map((r) => r.length)), rows: Math.max(1, rows.length) };
  const names = Array.from({ length: count }, (_, n) => stimulus.colours?.[n]);
  const press = (c: Cell) =>
    history.change({
      parts: parts.map((p, n) => (n === part ? toggle(p, c) : p.filter((q) => !samePoint(q, c)))),
    });
  return (
    <>
      <p className="type-caption">Choose a part, then tap its squares. Tap a square again to clear it.</p>
      <Tools
        tools={names.map((colour, n) => [String(n), colour ? `Part ${n + 1}, ${colour}` : `Part ${n + 1}`] as const)}
        tool={String(part)}
        set={(t) => setPart(Number(t))}
        off={off}
      />
      <LatticeSheet
        lattice={lattice}
        label="Number grid"
        px={48}
        disabled={off}
        targets={cellTargets(cells, (c) => {
          const n = parts.findIndex((p) => has(p, c));
          return `, ${rows[c[1]]![c[0]]}${n < 0 ? "" : `, part ${n + 1}`}`;
        })}
        onTap={(t) => press(t.at)}
        above={(g) =>
          cells.map((c) => {
            const n = parts.findIndex((p) => has(p, c));
            return (
              <React.Fragment key={at(c)}>
                <Words g={g} at={[c[0] + 0.5, c[1] + 0.5]}>
                  {String(rows[c[1]]![c[0]])}
                </Words>
                {n >= 0 && (
                  <Words g={g} at={[c[0] + 0.82, c[1] + 0.2]} size={0.22} className="fill-muted-foreground">
                    {`p${n + 1}`}
                  </Words>
                )}
              </React.Fragment>
            );
          })
        }
      >
        {(g) =>
          parts.map((p, n) => (
            <g key={n} data-part={n + 1}>
              <CellFill g={g} cells={p} className={paint(n, names[n])} />
              {outline(p).map((s) => (
                <Line key={s.join()} g={g} segment={s} className="stroke-foreground" strokeWidth={0.08} />
              ))}
            </g>
          ))
        }
      </LatticeSheet>
      {history.undo}
    </>
  );
}

type DrawTool = "lines" | "cells" | "erase" | "areas";

function DrawSheet({
  stimulus,
  item,
  figure,
  tool,
  off,
  change,
}: {
  stimulus: SheetStimulus;
  item: GridDrawItem;
  figure: GridFigure;
  tool: DrawTool;
  off: boolean;
  change: (next: GridFigure) => void;
}) {
  const lattice = stimulus.lattice!;
  const [start, setStart] = React.useState<LatticePoint | null>(null);
  const [asking, setAsking] = React.useState<number | null>(null);
  const segments = figure.segments ?? [];
  const cells = figure.cells ?? [];
  const areas = figure.areas ?? [];
  const given = item.given?.cells ?? [];
  // A line half drawn is let go with its tool.
  React.useEffect(() => setStart(null), [tool]);
  const name = item.label ?? "Your drawing";
  const line = (a: LatticePoint, b: LatticePoint) => {
    setStart(null);
    if (samePoint(a, b) || segments.some((s) => same(s, [a, b])) || segments.length >= 120) return;
    change({ ...figure, segments: [...segments, [point(a), point(b)]] });
  };
  const targets: SheetTarget[] =
    tool === "lines"
      ? dotTargets(lattice, start)
      : tool === "cells"
        ? cellTargets(
            latticeCells(lattice).filter((c) => !has(given, c)),
            (c) => (has(cells, c) ? ", filled" : ""),
          )
        : tool === "areas"
          ? latticeDots(lattice, 0.5).map((p) => ({ key: at(p), at: p, label: `Place at ${at(p)}` }))
          : [];
  const erase = (i: number) => change({ ...figure, segments: segments.filter((_, k) => k !== i) });
  return (
    <div role="group" aria-label={name} className="grid min-w-0 justify-items-center gap-2">
      {item.label && <p className="type-label">{item.label}</p>}
      {item.original && (
        <figure className="grid justify-items-center gap-1">
          <figcaption className="type-caption">Copy this</figcaption>
          <LatticeFigure
            alt={`The shape to copy, lines ${item.original.map(([a, b]) => `${said(a)} to ${said(b)}`).join("; ")}`}
            figure={{ lattice, segments: item.original }}
            basis={item.basis}
            px={28}
          />
        </figure>
      )}
      <LatticeSheet
        lattice={lattice}
        basis={item.basis}
        label={`${name}, grid`}
        px={lattice.cols > 14 ? 30 : 40}
        disabled={off}
        targets={targets}
        onTap={(t, where) => {
          if (tool === "cells") change({ ...figure, cells: toggle(cells, t.at) });
          else if (tool === "areas") {
            if (areas.length >= 40) return;
            const spot: [number, number] = [round(where[0], 0.1), round(where[1], 0.1)];
            change({ ...figure, areas: [...areas, { at: spot, value: "" }] });
            setAsking(areas.length);
          } else if (start) line(start, t.at);
          else setStart(t.at);
        }}
        onDrag={tool === "lines" ? (a, b) => line(a.at, b.at) : undefined}
        above={(g) => (
          <>
            {tool === "erase" && (
              <g className="pointer-events-auto">
                {segments.map((s, i) => (
                  <Line
                    key={i}
                    g={g}
                    segment={s}
                    role="button"
                    tabIndex={off ? -1 : 0}
                    aria-label={`Rub out the line from ${said(s[0])} to ${said(s[1])}`}
                    strokeWidth={0.45}
                    className="cursor-pointer stroke-transparent outline-none hover:stroke-danger/40 focus-visible:stroke-danger/60"
                    onClick={() => !off && erase(i)}
                    onKeyDown={(e) => {
                      if (!off && (e.key === "Enter" || e.key === " ")) {
                        e.preventDefault();
                        erase(i);
                      }
                    }}
                  />
                ))}
              </g>
            )}
            {areas.map((a, i) => (
              <Words key={i} g={g} at={a.at}>
                {a.value || "?"}
              </Words>
            ))}
          </>
        )}
      >
        {(g) => (
          <>
            <CellFill g={g} cells={given} className="fill-muted-foreground/50" />
            <CellFill g={g} cells={cells} className="fill-primary/35" />
            {item.context?.map((s, i) => (
              <Line key={`c${i}`} g={g} segment={s} className="stroke-muted-foreground" strokeWidth={0.07} />
            ))}
            {item.given?.segments?.map((s, i) => (
              <Line key={`g${i}`} g={g} segment={s} className="stroke-foreground" strokeWidth={0.12} />
            ))}
            {segments.map((s, i) => (
              <Line key={i} g={g} segment={s} data-drawn="" className="stroke-primary" strokeWidth={0.12} />
            ))}
            {start && <circle cx={g.to(start)[0]} cy={g.to(start)[1]} r={0.18} className="fill-primary" />}
          </>
        )}
      </LatticeSheet>
      {areas.map((a, i) => (
        <div key={i} className="flex items-center gap-2">
          <span className="type-label">Number {i + 1}</span>
          <Input
            aria-label={`Number ${i + 1} inside ${name}`}
            inputMode="text"
            maxLength={16}
            autoFocus={asking === i}
            disabled={off}
            value={a.value}
            onChange={(e) =>
              change({ ...figure, areas: areas.map((b, k) => (k === i ? { ...b, value: e.target.value } : b)) })
            }
            className="w-24 text-center"
          />
          <Button
            variant="ghost"
            disabled={off}
            aria-label={`Remove number ${i + 1}`}
            onPress={() => change({ ...figure, areas: areas.filter((_, k) => k !== i) })}
          >
            Remove
          </Button>
        </div>
      ))}
      {item.writes?.map((w) => (
        <label key={w.id} className="flex items-center gap-2 type-label">
          {w.label || "Answer"}
          <Input
            maxLength={16}
            disabled={off}
            value={figure.writes?.[w.id] ?? ""}
            onChange={(e) => change({ ...figure, writes: { ...figure.writes, [w.id]: e.target.value } })}
            className="w-24 text-center"
          />
        </label>
      ))}
    </div>
  );
}

function Draw(props: Props) {
  const { stimulus, response, off } = props;
  const items = (stimulus.items ?? []) as readonly GridDrawItem[];
  const use = stimulus.use ?? "segments";
  const tools: (readonly [DrawTool, string])[] = [
    ...(use === "cells" ? [] : [["lines", "Draw lines"] as const]),
    ...(use === "segments" ? [] : [["cells", "Fill squares"] as const]),
    ...(use === "cells" ? [] : [["erase", "Rub out"] as const]),
    ...(items.some((i) => i.cuts) ? [["areas", "Write a number inside"] as const] : []),
  ];
  const [tool, setTool] = React.useState<DrawTool>(tools[0]![0]);
  const history = useHistory(props);
  const figureOf = (id: string): GridFigure => response.figures?.find((f) => f.item === id) ?? { item: id };
  return (
    <>
      <p className="type-caption">
        {use === "cells" ? "Tap squares to fill them." : "Tap two dots, or drag between them, to draw a line."}
      </p>
      {tools.length > 1 && <Tools tools={tools} tool={tool} set={setTool} off={off} />}
      {items.map((item) => (
        <DrawSheet
          key={item.id}
          stimulus={stimulus}
          item={item}
          figure={figureOf(item.id)}
          tool={tool}
          off={off}
          change={(next) =>
            history.change({
              figures: items.map((i) => (i.id === item.id ? next : figureOf(i.id))),
            })
          }
        />
      ))}
      {history.undo}
    </>
  );
}

function Plot(props: Props) {
  const { stimulus, response, off } = props;
  const lattice = stimulus.lattice!;
  const points = response.points ?? [];
  const segments = (response.segments ?? []) as Segment[];
  const fills = Array.isArray(response.fills) ? response.fills : [];
  const colours = stimulus.colours ?? [];
  type PlotTool = "points" | "lines" | "fill";
  const tools: (readonly [PlotTool, string])[] = [
    ["points", "Mark points"],
    ...(stimulus.draws?.lines ? [["lines", "Join dots"] as const] : []),
    ...(stimulus.draws?.fills ? [["fill", "Colour in"] as const] : []),
  ];
  const [tool, setTool] = React.useState<PlotTool>("points");
  const [colour, setColour] = React.useState(colours[0] ?? "");
  const [start, setStart] = React.useState<LatticePoint | null>(null);
  const history = useHistory(props);
  React.useEffect(() => setStart(null), [tool]);
  const out = (next: Partial<SheetResponse>) => history.change({ points, segments, fills, ...next });
  const join = (a: LatticePoint, b: LatticePoint) => {
    setStart(null);
    if (samePoint(a, b)) return;
    const found = segments.some((s) => same(s, [a, b]));
    out({ segments: found ? segments.filter((s) => !same(s, [a, b])) : [...segments, [point(a), point(b)]] });
  };
  return (
    <>
      <p className="type-caption">
        Tap a dot to mark it, and again to clear it. {stimulus.draws?.lines && "To join dots, tap one then the other."}
      </p>
      {tools.length > 1 && <Tools tools={tools} tool={tool} set={setTool} off={off} />}
      {tool === "fill" && <Tools tools={colours.map((c) => [c, c] as const)} tool={colour} set={setColour} off={off} />}
      <LatticeSheet
        lattice={lattice}
        label="Grid"
        disabled={off}
        targets={
          tool === "fill"
            ? latticeDots(lattice, 0.5).map((p) => ({ key: at(p), at: p, label: `Colour at ${at(p)}` }))
            : dotTargets(lattice, start).map((t) => ({
                ...t,
                label: `${t.label}${points.some((p) => samePoint(p, t.at)) ? ", marked" : ""}`,
              }))
        }
        onTap={(t, where) => {
          if (tool === "points") {
            out({
              points: points.some((p) => samePoint(p, t.at))
                ? points.filter((p) => !samePoint(p, t.at))
                : [...points, point(t.at)],
            });
          } else if (tool === "lines") {
            if (start) join(start, t.at);
            else setStart(t.at);
          } else {
            const spot: [number, number] = [round(where[0], 0.1), round(where[1], 0.1)];
            out({ fills: [...fills, { at: spot, colour }].slice(-24) });
          }
        }}
        onDrag={tool === "lines" ? (a, b) => join(a.at, b.at) : undefined}
        above={(g) => (
          <>
            {points.map((p) => (
              <circle key={p.join()} data-point="" cx={g.to(p)[0]} cy={g.to(p)[1]} r={0.17} className="fill-primary" />
            ))}
          </>
        )}
      >
        {(g) => (
          <>
            {fills.map((f, i) => (
              <circle
                key={i}
                cx={g.to(f.at)[0]}
                cy={g.to(f.at)[1]}
                r={0.35}
                data-fill={f.colour}
                className={paint(i, f.colour)}
              />
            ))}
            {stimulus.mirror && (
              <Line
                g={g}
                segment={stimulus.mirror}
                data-mirror=""
                className="stroke-info"
                strokeWidth={0.08}
                strokeDasharray="0.25 0.2"
              />
            )}
            {stimulus.shown_segments?.map((s, i) => (
              <Line key={`s${i}`} g={g} segment={s} className="stroke-foreground" strokeWidth={0.1} />
            ))}
            {stimulus.shown_points?.map((p) => (
              <circle key={p.join()} cx={g.to(p)[0]} cy={g.to(p)[1]} r={0.15} className="fill-foreground" />
            ))}
            {segments.map((s, i) => (
              <Line key={i} g={g} segment={s} data-drawn="" className="stroke-primary" strokeWidth={0.1} />
            ))}
            {start && <circle cx={g.to(start)[0]} cy={g.to(start)[1]} r={0.2} className="fill-primary/50" />}
          </>
        )}
      </LatticeSheet>
      {history.undo}
    </>
  );
}

/** A line's name, a little along from its first end so that two that cross stay apart. */
const nameAt = (a: LatticePoint, b: LatticePoint): [number, number] => [
  a[0] + (b[0] - a[0]) * 0.15,
  a[1] + (b[1] - a[1]) * 0.15,
];

function Lines(props: Props) {
  const { stimulus, response, off } = props;
  const lattice = stimulus.lattice!;
  const shown = stimulus.shown ?? [];
  const mode = stimulus.mode ?? "draw";
  const names = mode === "draw" ? (stimulus.labels ?? []) : mode === "join" ? (stimulus.quads ?? []) : [];
  const [name, setName] = React.useState(names[0] ?? "");
  const [kind, setKind] = React.useState<"parallel" | "perpendicular">("parallel");
  const [start, setStart] = React.useState<LatticePoint | null>(null);
  const [first, setFirst] = React.useState<string | null>(null);
  const history = useHistory(props);
  const drawn = (response.segments ?? []) as { label: string; a: LatticePoint; b: LatticePoint }[];
  const quads = response.quads ?? {};
  const line = (a: LatticePoint, b: LatticePoint) => {
    setStart(null);
    if (samePoint(a, b)) return;
    history.change({ segments: [...drawn.filter((s) => s.label !== name), { label: name, a: point(a), b: point(b) }] });
  };
  const corner = (p: LatticePoint) => {
    const had = quads[name] ?? [];
    const next = had.some((q) => samePoint(q, p))
      ? had.filter((q) => !samePoint(q, p))
      : // A fifth corner starts the shape again.
        had.length === 4
        ? [point(p)]
        : [...had, point(p)];
    history.change({ quads: { ...quads, [name]: next } });
  };
  const pairs = (k: "parallel" | "perpendicular") => response[k] ?? [];
  const pick = (id: string) => {
    if (first === null) return setFirst(id);
    setFirst(null);
    if (first === id) return;
    const match = ([a, b]: [string, string]) => (a === first && b === id) || (a === id && b === first);
    history.change({
      parallel: pairs("parallel"),
      perpendicular: pairs("perpendicular"),
      [kind]: pairs(kind).some(match) ? pairs(kind).filter((p) => !match(p)) : [...pairs(kind), [first, id]],
    });
  };
  const dots = stimulus.dots ?? [];
  return (
    <>
      <p className="type-caption">
        {mode === "draw"
          ? "Choose a line, then tap its two ends, or drag between them."
          : mode === "join"
            ? "Choose a shape, then tap its four corners in order."
            : "Choose a kind of pair, then tap the two lines. Choose them again to take the pair back."}
      </p>
      {mode === "mark" ? (
        <>
          <Tools
            tools={[
              ["parallel", "Parallel"],
              ["perpendicular", "Perpendicular"],
            ]}
            tool={kind}
            set={setKind}
            off={off}
          />
          <div role="group" aria-label="Lines" className="flex flex-wrap justify-center gap-2">
            {shown.map((l) => (
              <Chip key={l.id} on={first === l.id} disabled={off} label={`Line ${l.id}`} onPress={() => pick(l.id)}>
                {l.id}
              </Chip>
            ))}
          </div>
        </>
      ) : (
        names.length > 0 && (
          <Tools
            tools={names.map((n) => [n, `${mode === "draw" ? "Line" : "Shape"} ${n}`] as const)}
            tool={name}
            set={(n) => {
              setName(n);
              setStart(null);
            }}
            off={off}
          />
        )
      )}
      <LatticeSheet
        lattice={lattice}
        label="Grid"
        disabled={off}
        px={lattice.cols > 14 ? 30 : 40}
        targets={
          mode === "draw"
            ? dotTargets(lattice, start)
            : mode === "join"
              ? dots.map((p) => ({
                  key: at(p),
                  at: p,
                  label: `Dot ${said(p)}`,
                  pressed: !!quads[name]?.some((q) => samePoint(q, p)),
                }))
              : []
        }
        onTap={(t) => {
          if (mode === "join") corner(t.at);
          else if (start) line(start, t.at);
          else setStart(t.at);
        }}
        onDrag={mode === "draw" ? (a, b) => line(a.at, b.at) : undefined}
        above={(g) => (
          <>
            {shown.map((l) => (
              <Words key={l.id} g={g} at={nameAt(l.a, l.b)}>
                {l.id}
              </Words>
            ))}
            {drawn.map((l) => (
              <Words key={l.label} g={g} at={nameAt(l.a, l.b)}>
                {l.label}
              </Words>
            ))}
            {mode === "mark" &&
              shown.map((l) => (
                <Line
                  key={l.id}
                  g={g}
                  segment={[l.a, l.b]}
                  data-line={l.id}
                  onClick={() => !off && pick(l.id)}
                  strokeWidth={0.6}
                  className="pointer-events-auto cursor-pointer stroke-transparent"
                />
              ))}
          </>
        )}
      >
        {(g) => (
          <>
            {shown.map((l) => (
              <Line
                key={l.id}
                g={g}
                segment={[l.a, l.b]}
                className={first === l.id ? "stroke-primary" : "stroke-foreground"}
                strokeWidth={0.1}
              />
            ))}
            {dots.map((p) => (
              <circle key={p.join()} cx={g.to(p)[0]} cy={g.to(p)[1]} r={0.15} className="fill-foreground" />
            ))}
            {drawn.map((l) => (
              <Line
                key={l.label}
                g={g}
                segment={[l.a, l.b]}
                data-drawn=""
                className="stroke-primary"
                strokeWidth={0.1}
              />
            ))}
            {Object.entries(quads).map(([id, corners]) =>
              corners.length === 4 ? (
                <polygon
                  key={id}
                  data-quad={id}
                  points={pointsAttr(g, corners)}
                  className="fill-primary/20 stroke-primary"
                  strokeWidth={0.1}
                />
              ) : (
                <polyline
                  key={id}
                  data-quad={id}
                  points={pointsAttr(g, corners)}
                  className="fill-none stroke-primary"
                  strokeWidth={0.1}
                />
              ),
            )}
            {start && <circle cx={g.to(start)[0]} cy={g.to(start)[1]} r={0.2} className="fill-primary" />}
          </>
        )}
      </LatticeSheet>
      {mode === "mark" && (
        <ul aria-label="Your pairs" className="grid gap-1 type-body-sm">
          {(["parallel", "perpendicular"] as const).flatMap((k) =>
            pairs(k).map(([a, b]) => (
              <li key={`${k}:${a}:${b}`}>
                {a} and {b}: {k}
              </li>
            )),
          )}
        </ul>
      )}
      {history.undo}
    </>
  );
}

const MAX_RING = 300;
const MAX_RINGS = 60;

function ShadeSheet({
  item,
  snap,
  polygons,
  off,
  add,
  number,
}: {
  item: GridShadeItem;
  snap: number | null | undefined;
  polygons: readonly (readonly LatticePoint[])[];
  off: boolean;
  add: (ring: [number, number][]) => void;
  number: number;
}) {
  const [corners, setCorners] = React.useState<[number, number][]>([]);
  const xs = item.outline.map((p) => p[0]);
  const ys = item.outline.map((p) => p[1]);
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
  const [w, h] = [Math.max(...xs) - x0, Math.max(...ys) - y0];
  // The sheet is drawn in steps of its own: the shape's longer side is 8 of them, with a step of room about it.
  const unit = Math.max(w, h) / 8 || 1;
  const lattice: Lattice = { cols: Math.ceil(w / unit - 1e-9) + 2, rows: Math.ceil(h / unit - 1e-9) + 2 };
  const down = ([x, y]: LatticePoint): [number, number] => [(x - x0) / unit + 1, (y - y0) / unit + 1];
  const up = ([c, r]: LatticePoint): [number, number] => {
    const p = [(c - 1) * unit + x0, (r - 1) * unit + y0] as const;
    const s = snap || 0.1;
    return [round(p[0], s), round(p[1], s)];
  };
  // The keys and taps land on the snap points (or half steps), found in the shape's units, without drawing its parts.
  const grain = snap && ((w + 2 * unit) / snap) * ((h + 2 * unit) / snap) <= 600 ? snap : unit / 2;
  const marks = (from: number, size: number) => {
    const first = Math.ceil((from - unit) / grain);
    return Array.from(
      { length: Math.floor((from + size + unit) / grain) - first + 1 },
      (_, i) => +((first + i) * grain).toFixed(2),
    );
  };
  const targets: SheetTarget[] = marks(y0, h).flatMap((y) =>
    marks(x0, w).map((x) => ({ key: at([x, y]), at: down([x, y]), label: `Corner at ${x}, ${y}` })),
  );
  const name = `Shape ${number}`;
  const close = () => {
    add(corners);
    setCorners([]);
  };
  return (
    <div role="group" aria-label={name} className="grid min-w-0 justify-items-center gap-2">
      <LatticeSheet
        lattice={lattice}
        plain
        label={`${name}, to shade`}
        disabled={off}
        targets={targets}
        onTap={(_, where) => setCorners((c) => [...c, up(where)].slice(0, MAX_RING))}
        onPath={(path) => {
          const step = Math.ceil(path.length / (MAX_RING - 1));
          add(path.filter((_, i) => i % step === 0).map(up));
          setCorners([]);
        }}
        above={(g) =>
          corners.map((p, i) => (
            <circle key={i} cx={g.to(down(p))[0]} cy={g.to(down(p))[1]} r={0.12} className="fill-primary" />
          ))
        }
      >
        {(g) => (
          <>
            <polygon points={pointsAttr(g, item.outline.map(down))} className="fill-background" />
            {polygons.map((ring, i) => (
              <polygon key={i} data-shaded="" points={pointsAttr(g, ring.map(down))} className="fill-primary/45" />
            ))}
            {item.divisions?.map(([a, b], i) => (
              <Line key={i} g={g} segment={[down(a), down(b)]} className="stroke-foreground" strokeWidth={0.05} />
            ))}
            <polygon
              points={pointsAttr(g, item.outline.map(down))}
              className="fill-none stroke-foreground"
              strokeWidth={0.1}
            />
            <polyline
              points={pointsAttr(g, corners.map(down))}
              className="fill-none stroke-primary"
              strokeWidth={0.07}
            />
          </>
        )}
      </LatticeSheet>
      <Button variant="outline" disabled={off || corners.length < 3} onPress={close}>
        Fill {name.toLowerCase()}
      </Button>
    </div>
  );
}

function Shade(props: Props) {
  const { stimulus, response, off } = props;
  const items = (stimulus.items ?? []) as readonly GridShadeItem[];
  const shaded = response.shaded ?? [];
  const history = useHistory(props);
  return (
    <>
      <p className="type-caption">Draw round the part to shade, or tap its corners and then fill it.</p>
      {items.map((item, n) => (
        <ShadeSheet
          key={item.id}
          item={item}
          number={n + 1}
          snap={stimulus.snap}
          off={off}
          polygons={shaded.find((s) => s.item === item.id)?.polygons ?? []}
          add={(ring) => {
            const had = shaded.find((s) => s.item === item.id)?.polygons ?? [];
            if (had.length >= MAX_RINGS || ring.length < 3) return;
            history.change({
              shaded: [...shaded.filter((s) => s.item !== item.id), { item: item.id, polygons: [...had, ring] }],
            });
          }}
        />
      ))}
      {history.undo}
    </>
  );
}

function Terms(props: Props) {
  const { stimulus, response, off } = props;
  const lattice = stimulus.lattice!;
  const count = stimulus.subtract ? 1 : (stimulus.terms ?? 2);
  const units = response.units ?? [[]];
  const fills = (Array.isArray(response.fills) ? {} : (response.fills ?? {})) as Record<string, Cell[]>;
  const crossed = response.crossed ?? [];
  const [tool, setTool] = React.useState("unit");
  const [chosen, setUnit] = React.useState(0);
  // Undo can take the chosen whole away.
  const unit = Math.min(chosen, units.length - 1);
  const history = useHistory(props);
  const colour = (n: number) => fills[String(n)] ?? [];
  const tools: (readonly [string, string])[] = [
    ["unit", "Outline a whole"],
    ...Array.from({ length: count }, (_, n) => [String(n), `Colour for number ${n + 1}`] as const),
    ...(stimulus.subtract ? [["cross", "Cross out"] as const] : []),
  ];
  const press = (c: Cell) => {
    const next = { units, fills, ...(stimulus.subtract ? { crossed } : {}) };
    if (tool === "unit") {
      history.change({
        ...next,
        units: units.map((u, i) => (i === unit ? toggle(u, c) : u.filter((q) => !samePoint(q, c)))),
      });
    } else if (tool === "cross") history.change({ ...next, crossed: toggle(crossed, c) });
    else {
      history.change({
        ...next,
        fills: Object.fromEntries(
          Array.from({ length: count }, (_, n) => [
            String(n),
            String(n) === tool ? toggle(colour(n), c) : colour(n).filter((q) => !samePoint(q, c)),
          ]),
        ),
      });
    }
  };
  return (
    <>
      <p className="type-caption">Outline each whole, then colour its squares.</p>
      <Tools tools={tools} tool={tool} set={setTool} off={off} />
      {tool === "unit" && (
        <div role="group" aria-label="Wholes" className="flex flex-wrap justify-center gap-2">
          {units.map((_, i) => (
            <Chip key={i} on={unit === i} disabled={off} label={`Whole ${i + 1}`} onPress={() => setUnit(i)}>
              Whole {i + 1}
            </Chip>
          ))}
          <Button
            variant="outline"
            disabled={off || units.length >= 12 || !units.at(-1)?.length}
            onPress={() => {
              history.change({ ...response, units: [...units, []] });
              setUnit(units.length);
            }}
          >
            Another whole
          </Button>
        </div>
      )}
      <LatticeSheet
        lattice={lattice}
        label="Grid"
        disabled={off}
        px={lattice.cols > 14 ? 30 : 40}
        targets={cellTargets(latticeCells(lattice), (c) => {
          const u = units.findIndex((cells) => has(cells, c));
          const t = Array.from({ length: count }, (_, n) => n).find((n) => has(colour(n), c));
          return `${u < 0 ? "" : `, whole ${u + 1}`}${t === undefined ? "" : `, colour ${t + 1}`}${has(crossed, c) ? ", crossed out" : ""}`;
        })}
        onTap={(t) => press(t.at)}
        above={(g) => (
          <>
            {units.map((cells, i) => (
              <g key={i} data-unit={i + 1}>
                {outline(cells).map((s) => (
                  <Line key={s.join()} g={g} segment={s} className="stroke-foreground" strokeWidth={0.12} />
                ))}
              </g>
            ))}
            {crossed.map(([c, r]) => (
              <g key={at([c, r])} data-crossed="" className="stroke-danger">
                <Line
                  g={g}
                  segment={[
                    [c + 0.15, r + 0.15],
                    [c + 0.85, r + 0.85],
                  ]}
                  strokeWidth={0.1}
                />
                <Line
                  g={g}
                  segment={[
                    [c + 0.85, r + 0.15],
                    [c + 0.15, r + 0.85],
                  ]}
                  strokeWidth={0.1}
                />
              </g>
            ))}
          </>
        )}
      >
        {(g) =>
          Array.from({ length: count }, (_, n) => <CellFill key={n} g={g} cells={colour(n)} className={paint(n)} />)
        }
      </LatticeSheet>
      {history.undo}
    </>
  );
}

const SHEETS = { split: Split, draw: Draw, plot: Plot, lines: Lines, shade: Shade, terms: Terms };

export type SheetTask = keyof typeof SHEETS;
export const isSheetTask = (task: string): task is SheetTask => Object.hasOwn(SHEETS, task);

export function GridSheetTask({ task, ...props }: Props & { task: SheetTask }) {
  const Task = SHEETS[task];
  return <Task {...props} />;
}

/** The response of a sheet task as sent, and whether there is anything to send. */
export function sheetAnswer(task: SheetTask, s: SheetStimulus, r: SheetResponse): [SheetResponse, boolean] {
  switch (task) {
    case "split": {
      const parts = Array.from({ length: s.parts ?? 2 }, (_, n) => r.parts?.[n] ?? []);
      return [{ parts }, parts.some((p) => p.length > 0)];
    }
    case "draw": {
      const items = (s.items ?? []) as readonly GridDrawItem[];
      const figures = items.map((i) => {
        const f = r.figures?.find((x) => x.item === i.id);
        const areas = f?.areas?.filter((a) => String(a.value).trim());
        return {
          item: i.id,
          ...(s.use === "cells" ? {} : { segments: f?.segments ?? [] }),
          ...(s.use === "segments" || !s.use ? {} : { cells: f?.cells ?? [] }),
          ...(i.writes ? { writes: f?.writes ?? {} } : {}),
          ...(i.cuts ? { areas: areas ?? [] } : {}),
        };
      });
      return [{ figures }, figures.some((f) => f.segments?.length || f.cells?.length)];
    }
    case "plot": {
      const points = r.points ?? [];
      const segments = r.segments ?? [];
      const fills = Array.isArray(r.fills) ? r.fills : [];
      return [
        { points, ...(s.draws?.lines ? { segments } : {}), ...(s.draws?.fills ? { fills } : {}) },
        points.length + segments.length + fills.length > 0,
      ];
    }
    case "lines": {
      if (s.mode === "mark") {
        const out = { parallel: r.parallel ?? [], perpendicular: r.perpendicular ?? [] };
        return [out, out.parallel.length + out.perpendicular.length > 0];
      }
      if (s.mode === "join") {
        const quads = r.quads ?? {};
        return [{ quads }, Object.values(quads).some((q) => q.length === 4)];
      }
      const segments = r.segments ?? [];
      return [{ segments }, segments.length > 0];
    }
    case "shade": {
      const shaded = r.shaded ?? [];
      return [{ shaded }, shaded.length > 0];
    }
    case "terms": {
      const units = (r.units ?? []).filter((u) => u.length);
      const fills = (Array.isArray(r.fills) ? {} : (r.fills ?? {})) as Record<string, Cell[]>;
      return [{ units, fills, ...(s.subtract ? { crossed: r.crossed ?? [] } : {}) }, units.length > 0];
    }
  }
}
