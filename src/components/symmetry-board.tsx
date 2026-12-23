import * as React from "react";
import { FlipHorizontal2, RotateCw } from "lucide-react";
import { Button } from "./button";
import type { ExerciseVerdict } from "./exercise-board";
import {
  AnswerBox,
  distance,
  type GeoEvent,
  GeoFrame,
  type GeoPoint,
  type GeoResponse,
  INK_HEX,
  marked,
  middle,
  PRINT,
  project,
  Sheet,
  svgPoints,
  useGeoLog,
} from "./geo-sheet";
import { reflectionMatrix } from "./shape-motion";
import { ToggleGroup } from "./toggle";
import { isUnjudged } from "../lib/verdict";

// The open symmetry tasks of `strata.maths.mirror_fold@1`: find every mirror line, make symmetrical designs and lay the
// mirror image of a piece (`half` with colours stays on `MirrorFoldBoard`). Shaped that way because:
// - A mirror line is one swipe, straightened to its ends; a bent one is asked for again rather than guessed at.
// - No axis, count or reflected place is worked out here. Once right, each half folds over its line onto the other.
// - A design colours by cells, and the same ink again takes a colour off, as the server replays it.
// - A piece turns in eighths and flips with the change drawn, so a flip is seen to be a turning over.

type Segment = readonly [GeoPoint, GeoPoint];

/** `axes`: shapes to draw every mirror line of. */
export type SymmetryAxesStimulus = {
  kind: "mirror_fold";
  task: "axes";
  prompt: string;
  instruction?: string;
  count_box?: boolean;
  items: readonly {
    id: string;
    outline: readonly GeoPoint[];
    regions?: readonly { polygon: readonly GeoPoint[]; fill: string }[];
    given_axis?: Segment;
  }[];
};

/** `design`: grids or regions to colour symmetrically. */
export type SymmetryDesignStimulus = {
  kind: "mirror_fold";
  task: "design";
  prompt: string;
  instruction?: string;
  boxes: readonly string[];
  inks: readonly string[];
  draw_axis?: boolean;
  example?: readonly { cell?: readonly [number, number]; region?: string; ink: string }[];
  grid?: { cols: number; rows: number; origin: GeoPoint; cell: number };
  regions?: readonly { id: string; polygon: readonly GeoPoint[] }[];
  cells?: number;
};

type Tile = { id: string; shape: string; colour: string; size: string; polygon: readonly GeoPoint[] };
type Pose = { at: GeoPoint; turn: number; flip: boolean };

/** `piece`: lay the mirror image of the piece that is down. */
export type SymmetryPieceStimulus = {
  kind: "mirror_fold";
  task: "piece";
  prompt: string;
  instruction?: string;
  pieces: readonly Tile[];
  placed: Pose & { piece: string };
  axis: Segment;
  turn_step?: number;
};

/** The stimuli this board draws. */
export type SymmetryStimulus = SymmetryAxesStimulus | SymmetryDesignStimulus | SymmetryPieceStimulus;

/** Props of `SymmetryBoard`. */
export type SymmetryBoardProps = {
  stimulus: SymmetryStimulus;
  value?: GeoResponse;
  onChange?: (response: GeoResponse) => void;
  onSubmit?: (response: GeoResponse) => void;
  verdict?: ExerciseVerdict | null;
  disabled?: boolean;
  label?: string;
  className?: string;
};

type Log = ReturnType<typeof useGeoLog>;
type AxisEvent = GeoEvent & { item: string; a: GeoPoint; b: GeoPoint };
type Common = SymmetryBoardProps & { log: Log; locked: boolean; flagged: ReadonlySet<string> };

/** A swipe as a straight line between its two furthest points, or null when it bends. */
export function straighten(path: readonly GeoPoint[]): Segment | null {
  const far = (from: GeoPoint) => path.reduce((best, p) => (distance(p, from) > distance(best, from) ? p : best), from);
  const a = far(path[0]!);
  const b = far(a);
  const length = distance(a, b);
  if (length < 30 || path.some((p) => project(p, a, b).away > length * 0.1)) return null;
  return [a, b];
}

const box = (points: readonly GeoPoint[]) => {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as const;
};

function Lines({ lines, chosen }: { lines: readonly AxisEvent[]; chosen: number | null }) {
  return lines.map((l) => (
    <line
      key={l.seq}
      data-axis-line={l.item}
      x1={l.a[0]}
      y1={l.a[1]}
      x2={l.b[0]}
      y2={l.b[1]}
      stroke={chosen === l.seq ? "#d92d20" : "#1f5fbf"}
      strokeWidth={chosen === l.seq ? 10 : 6}
      strokeLinecap="round"
      strokeDasharray="18 12"
    />
  ));
}

const nearest = (lines: readonly AxisEvent[], at: GeoPoint) =>
  lines.find((l) => {
    const p = project(at, l.a, l.b);
    return p.away <= 18 && p.t >= 0 && p.t <= 1;
  })?.seq ?? null;

function frameProps({ log, onSubmit, verdict, disabled, className }: Common) {
  return {
    verdict,
    disabled,
    className,
    onSubmit: onSubmit && (() => onSubmit(log.now())),
    onUndo: log.undo,
    canUndo: log.canUndo,
    onClear: log.clear,
    hint: log.full,
  };
}

function Axes(props: Common & { stimulus: SymmetryAxesStimulus }) {
  const { stimulus, log, locked, flagged, verdict, label = "Mirror line sheet" } = props;
  const { items } = stimulus;
  const [chosen, setChosen] = React.useState<number | null>(null);
  const [hint, setHint] = React.useState("");
  const lines = log.of("axis") as AxisEvent[];
  const least = Math.min(...items.map(({ outline }) => box(outline)[2] - box(outline)[0]));
  return (
    <GeoFrame
      prompt={stimulus.prompt}
      {...frameProps(props)}
      hint={log.full ?? hint}
      removeLabel="Remove the line"
      onRemove={
        chosen === null
          ? undefined
          : () => {
              log.remove((e) => e.seq === chosen);
              setChosen(null);
            }
      }
    >
      <Sheet
        label={label}
        epoch={log.cleared}
        disabled={locked}
        minWidth={Math.min(1600, Math.ceil(160000 / least))}
        ink="#1f5fbf"
        onTap={(at) => setChosen(nearest(lines, at))}
        onLine={(path) => {
          setChosen(null);
          const line = straighten(path);
          if (!line) return setHint("Draw it straight.");
          const mid = middle(line);
          const item = items.find(({ outline }) => {
            const [x0, y0, x1, y1] = box(outline);
            return mid[0] >= x0 && mid[0] <= x1 && mid[1] >= y0 && mid[1] <= y1;
          });
          if (!item) return setHint("Draw the line across a shape.");
          setHint("");
          log.add({ type: "axis", item: item.id, a: line[0].map(Math.round), b: line[1].map(Math.round) });
        }}
      >
        {items.map((item, n) => (
          <g key={item.id} data-item={item.id} className={flagged.has(item.id) ? "beckon" : undefined}>
            {item.regions?.map((r, i) => (
              <polygon key={i} points={svgPoints(r.polygon)} fill={INK_HEX[r.fill]} fillOpacity={0.75} />
            ))}
            <polygon
              points={svgPoints(item.outline)}
              fill="none"
              stroke={flagged.has(item.id) ? "#d92d20" : PRINT}
              strokeWidth={4}
              strokeLinejoin="round"
            />
            <text x={box(item.outline)[0]} y={box(item.outline)[1] - 14} fontSize={26} fill={PRINT}>
              {n + 1}
            </text>
            {item.given_axis && (
              <line
                data-given-axis
                x1={item.given_axis[0][0]}
                y1={item.given_axis[0][1]}
                x2={item.given_axis[1][0]}
                y2={item.given_axis[1][1]}
                stroke={PRINT}
                strokeWidth={3}
                strokeDasharray="10 10"
              />
            )}
          </g>
        ))}
        {verdict?.correct &&
          lines.map((l) => {
            const item = items.find((i) => i.id === l.item);
            if (!item) return null;
            return (
              <g
                key={l.seq}
                data-fold-over={l.item}
                className="fold-over"
                style={{ "--fold": reflectionMatrix([...l.a], [...l.b]) } as React.CSSProperties}
              >
                <polygon points={svgPoints(item.outline)} fill="#1f5fbf" fillOpacity={0.12} />
              </g>
            );
          })}
        <Lines lines={lines} chosen={chosen} />
      </Sheet>
      {stimulus.count_box && (
        <div className="flex flex-wrap justify-center gap-3">
          {items.map((item, n) => (
            <AnswerBox
              key={item.id}
              label={`Mirror lines of shape ${n + 1}`}
              value={log.inputs[item.id]}
              disabled={locked}
              wrong={flagged.has(`count.${item.id}`)}
              onChange={(text) => log.setInput(item.id, text)}
            />
          ))}
        </div>
      )}
    </GeoFrame>
  );
}

type Cell = { key: string; where: { cell: [number, number] } | { region: string }; polygon: GeoPoint[]; name: string };

function cellsOf({ grid, regions }: SymmetryDesignStimulus): Cell[] {
  if (regions) return regions.map((r) => ({ key: r.id, where: { region: r.id }, polygon: [...r.polygon], name: r.id }));
  const { cols, rows, cell, origin } = grid!;
  return Array.from({ length: cols * rows }, (_, i) => {
    const c = i % cols;
    const r = Math.floor(i / cols);
    const [x, y] = [origin[0] + c * cell, origin[1] + r * cell];
    return {
      key: `${c},${r}`,
      where: { cell: [c, r] },
      polygon: [
        [x, y],
        [x + cell, y],
        [x + cell, y + cell],
        [x, y + cell],
      ],
      name: `row ${r + 1}, column ${c + 1}`,
    };
  });
}

/** What each box holds after every fill: the same ink again takes it off. */
function painted(log: Log): Map<string, string> {
  const out = new Map<string, string>();
  for (const e of log.of("fill")) {
    const key = `${String(e.item)} ${e.region ? String(e.region) : String(e.cell)}`;
    if (out.get(key) === e.ink) out.delete(key);
    else out.set(key, e.ink as string);
  }
  return out;
}

function Design(props: Common & { stimulus: SymmetryDesignStimulus }) {
  const { stimulus, log, locked, flagged, label = "Design" } = props;
  const { boxes, inks, grid } = stimulus;
  const [ink, setInk] = React.useState(inks[0]!);
  const [mode, setMode] = React.useState("colour");
  const [chosen, setChosen] = React.useState<number | null>(null);
  const [hint, setHint] = React.useState("");
  const cells = React.useMemo(() => cellsOf(stimulus), [stimulus]);
  const colours = painted(log);
  const lines = log.of("axis") as AxisEvent[];
  const [x0, y0, x1, y1] = box(cells.flatMap((c) => c.polygon));
  const view = [x0 - 10, y0 - 10, x1 - x0 + 20, y1 - y0 + 20] as const;
  const width = grid ? Math.ceil((32 * view[2]) / grid.cell) : 160;

  const fill = (name: string, cell: Cell) => {
    if (!locked) log.add({ type: "fill", item: name, ink, ...cell.where });
  };
  const art = (cell: Cell, colour: string | undefined) => (
    <polygon
      points={svgPoints(cell.polygon)}
      fill={colour ? INK_HEX[colour] : "#fff"}
      stroke="#6b7280"
      strokeWidth={3}
    />
  );

  return (
    <GeoFrame
      prompt={stimulus.prompt}
      {...frameProps(props)}
      hint={log.full ?? hint}
      removeLabel="Remove the line"
      onRemove={
        chosen === null
          ? undefined
          : () => {
              log.remove((e) => e.seq === chosen);
              setChosen(null);
            }
      }
      tools={
        <>
          {stimulus.draw_axis && (
            <ToggleGroup
              label="Tool"
              options={[
                { value: "colour", label: "Colour" },
                { value: "line", label: "Mirror line" },
              ]}
              value={mode}
              onChange={setMode}
            />
          )}
          {inks.length > 1 && (
            <ToggleGroup
              label="Colour"
              options={inks.map((v) => ({ value: v, label: v }))}
              value={ink}
              onChange={setInk}
            />
          )}
        </>
      }
    >
      {stimulus.example?.length ? (
        <figure className="mx-auto w-40">
          <figcaption className="type-label">Example</figcaption>
          <svg viewBox={view.join(" ")} className="w-full" role="img" aria-label="Example design">
            {cells.map((cell) => (
              <React.Fragment key={cell.key}>
                {art(cell, stimulus.example!.find((e) => (e.region ?? String(e.cell)) === cell.key)?.ink)}
              </React.Fragment>
            ))}
          </svg>
        </figure>
      ) : null}
      <div className="flex flex-wrap justify-center gap-4">
        {boxes.map((name, n) => {
          const count = cells.filter((c) => colours.has(`${name} ${c.key}`)).length;
          const mine = lines.filter((l) => l.item === name);
          return (
            <div key={name} data-box={name} className="grid max-w-full gap-1" style={{ width: Math.max(width, 280) }}>
              <Sheet
                epoch={log.cleared}
                label={`${label}: design ${n + 1}`}
                view={view}
                disabled={locked}
                minWidth={width}
                step={grid?.cell ?? 20}
                start={grid ? [grid.origin[0] + grid.cell / 2, grid.origin[1] + grid.cell / 2] : undefined}
                ink="#1f5fbf"
                onTap={(at) => {
                  if (mode === "line") return setChosen(nearest(mine, at));
                  const cell = cells.find((c) => within(at, c.polygon));
                  if (cell) fill(name, cell);
                }}
                onLine={
                  mode === "line"
                    ? (path) => {
                        const line = straighten(path);
                        if (!line) return setHint("Draw it straight.");
                        setHint("");
                        log.add({ type: "axis", item: name, a: line[0].map(Math.round), b: line[1].map(Math.round) });
                      }
                    : undefined
                }
              >
                {cells.map((cell) => {
                  const colour = colours.get(`${name} ${cell.key}`);
                  return (
                    <g
                      key={cell.key}
                      role={locked ? undefined : "button"}
                      tabIndex={locked || mode === "line" ? undefined : 0}
                      aria-label={`Design ${n + 1}, ${cell.name}${colour ? `, ${colour}` : ""}`}
                      data-ink={colour}
                      className="focus-visible:outline-2 focus-visible:outline-ring"
                      // A pointer's click is the sheet's tap; this is a screen reader's or a keyboard's.
                      onClick={(e) => e.detail === 0 && fill(name, cell)}
                      onKeyDown={(e) => {
                        if (e.key !== "Enter" && e.key !== " ") return;
                        e.preventDefault();
                        fill(name, cell);
                      }}
                    >
                      {art(cell, colour)}
                    </g>
                  );
                })}
                <Lines lines={mine} chosen={chosen} />
              </Sheet>
              <p className={flagged.has(name) ? "type-body-sm text-danger" : "type-body-sm"}>
                Design {n + 1}: {count}
                {stimulus.cells ? ` of ${stimulus.cells}` : ""} coloured
              </p>
            </div>
          );
        })}
      </div>
    </GeoFrame>
  );
}

function within([x, y]: GeoPoint, poly: readonly GeoPoint[]): boolean {
  let found = false;
  poly.forEach(([ax, ay], i) => {
    const [bx, by] = poly[(i + 1) % poly.length]!;
    if (ay > y !== by > y && x < ax + ((bx - ax) * (y - ay)) / (by - ay)) found = !found;
  });
  return found;
}

const transform = ({ at, turn, flip }: Pose) =>
  `translate(${at[0]}px, ${at[1]}px) rotate(${turn}deg) scaleX(${flip ? -1 : 1})`;

const TINTS: Record<string, string> = { ...INK_HEX, black: "#374151" };

function Piece(props: Common & { stimulus: SymmetryPieceStimulus }) {
  const { stimulus, log, locked, flagged, label = "Mirror sheet" } = props;
  const { pieces, placed, axis, turn_step: step = 45 } = stimulus;
  const given = pieces.find((p) => p.id === placed.piece)!;
  const last = log.of("piece").at(-1) as (GeoEvent & Pose & { id: string }) | undefined;
  const mine = last && pieces.find((p) => p.id === last.id);
  const [drag, setDrag] = React.useState<GeoPoint | null>(null);
  const clamp = (p: GeoPoint): GeoPoint => [
    Math.round(Math.max(0, Math.min(1000, p[0]))),
    Math.round(Math.max(0, Math.min(700, p[1]))),
  ];
  const lay = (id: string, pose: Pose) =>
    log.add(
      { type: "piece", id, at: clamp(pose.at), turn: ((pose.turn % 360) + 360) % 360, flip: pose.flip },
      (e) => e.type === "piece",
    );
  const change = (next: Partial<Pose>) => last && lay(last.id, { ...last, ...next });
  const turnOn = () => change({ turn: (last?.turn ?? 0) + step });
  const flipOver = () => change({ flip: !last?.flip });
  const shape = (piece: Tile, extra?: object) => (
    <polygon
      points={svgPoints(piece.polygon)}
      fill={TINTS[piece.colour] ?? "#9ca3af"}
      stroke={PRINT}
      strokeWidth={4}
      strokeLinejoin="round"
      {...extra}
    />
  );
  // Away from the given piece's side, but nowhere that says where the image goes.
  const spare: GeoPoint = [placed.at[0] < (axis[0][0] + axis[1][0]) / 2 ? 850 : 150, 620];

  return (
    <GeoFrame
      prompt={stimulus.prompt}
      {...frameProps(props)}
      tools={
        <>
          <Button variant="outline" disabled={!mine} onPress={turnOn}>
            <RotateCw aria-hidden />
            Turn
          </Button>
          <Button variant="outline" disabled={!mine} onPress={flipOver}>
            <FlipHorizontal2 aria-hidden />
            Flip
          </Button>
        </>
      }
    >
      <Sheet
        label={label}
        epoch={log.cleared}
        disabled={locked}
        minWidth={480}
        grab={(from, target) => {
          if (!last || !target.closest("[data-mine]")) return null;
          let moved = false;
          return (at, done, cancelled) => {
            const to: GeoPoint = [last.at[0] + at[0] - from[0], last.at[1] + at[1] - from[1]];
            moved ||= distance(from, at) > 4;
            if (!done) return setDrag(to);
            setDrag(null);
            if (moved && !cancelled) change({ at: to });
          };
        }}
      >
        <line
          data-mirror
          x1={axis[0][0]}
          y1={axis[0][1]}
          x2={axis[1][0]}
          y2={axis[1][1]}
          stroke="#1f5fbf"
          strokeWidth={5}
          strokeDasharray="16 12"
        />
        <g data-given style={{ transform: transform(placed) }}>
          {shape(given)}
        </g>
        {props.verdict?.correct && (
          <g
            data-fold-over
            className="fold-over"
            style={{ "--fold": reflectionMatrix([...axis[0]], [...axis[1]]) } as React.CSSProperties}
          >
            <g style={{ transform: transform(placed) }}>{shape(given, { fillOpacity: 0.3 })}</g>
          </g>
        )}
        {mine && last && (
          <g
            data-mine
            role={locked ? undefined : "button"}
            tabIndex={locked ? undefined : 0}
            aria-label={`Your ${mine.size} ${mine.colour} ${mine.shape}: arrows move, R turns, F flips`}
            className={
              flagged.has("piece") ? "beckon" : "cursor-grab focus-visible:outline-2 focus-visible:outline-ring"
            }
            style={{
              transform: transform({ ...last, at: drag ?? last.at }),
              transition: drag ? undefined : "transform var(--motion-moment) var(--ease-moment)",
            }}
            onKeyDown={(e) => {
              if (locked) return;
              const k = e.shiftKey ? 2 : 10;
              const move = { ArrowLeft: [-k, 0], ArrowRight: [k, 0], ArrowUp: [0, -k], ArrowDown: [0, k] }[e.key];
              if (move) change({ at: [last.at[0] + move[0]!, last.at[1] + move[1]!] });
              else if (e.key === "r" || e.key === "R") turnOn();
              else if (e.key === "f" || e.key === "F") flipOver();
              else return;
              e.preventDefault();
              e.stopPropagation();
            }}
          >
            {shape(mine)}
          </g>
        )}
      </Sheet>
      {!locked && (
        <div role="group" aria-label="Pieces" className="flex flex-wrap justify-center gap-2">
          {pieces.map((p) => {
            const [x0, y0, x1, y1] = box(p.polygon);
            return (
              <Button
                key={p.id}
                variant="outline"
                aria-label={`Put down the ${p.size} ${p.colour} ${p.shape}`}
                onPress={() => lay(p.id, { at: last?.at ?? spare, turn: 0, flip: false })}
              >
                <svg aria-hidden viewBox={`${x0 - 5} ${y0 - 5} ${x1 - x0 + 10} ${y1 - y0 + 10}`} className="size-8">
                  {shape(p)}
                </svg>
              </Button>
            );
          })}
        </div>
      )}
    </GeoFrame>
  );
}

function Question(props: SymmetryBoardProps) {
  const { stimulus, value, onChange, verdict, disabled = false } = props;
  const log = useGeoLog(value, onChange);
  const common = {
    ...props,
    log,
    locked: disabled || !!verdict?.correct || isUnjudged(verdict),
    flagged: marked(verdict),
  };
  if (stimulus.task === "axes") return <Axes {...common} stimulus={stimulus} />;
  if (stimulus.task === "design") return <Design {...common} stimulus={stimulus} />;
  return <Piece {...common} stimulus={stimulus} />;
}

/** Mirror lines to draw, designs to colour and a piece to mirror; it reports a `canvas` response and never marks it. */
export function SymmetryBoard(props: SymmetryBoardProps) {
  return <Question key={JSON.stringify(props.stimulus)} {...props} />;
}
