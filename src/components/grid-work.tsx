import { isFinal } from "../lib/verdict";
import * as React from "react";
import {
  ArrowDown,
  ArrowDownLeft,
  ArrowDownRight,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpLeft,
  ArrowUpRight,
  FlipHorizontal2,
  RotateCw,
  Undo2,
  X,
} from "lucide-react";
import { Button as AriaButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { Act, Chip, NumberKeys, toggled } from "./answer-chips";
import { Button } from "./button";
import { DragGhost, type DragReturn, dragReturn } from "./drag-ghost";
import { Input } from "./field";
import {
  GridSheetTask,
  isSheetTask,
  sheetAnswer,
  type SheetResponse,
  type SheetStimulus,
  type SheetTask,
} from "./grid-work-sheets";
import { QuestionFrame, type QuestionBoardProps } from "./question-frame";
import { useDraft } from "./use-draft";
import { usePickPlace } from "./use-pick-place";

// Grid questions (`strata.maths.grid_work@1`, the MEP grid-and-shapes spec): lay printed shapes on a number grid or an
// outline, follow or write arrows, say where cut picture pieces belong, and the sheet tasks of `grid-work-sheets`
// (split, draw, plot, lines, shade, terms), with any numbers and choices asked beside them. Shaped that way because:
// - Cells and dots are 48px buttons, so a finger hits one; a grid wider than the screen scrolls.
// - A shape or piece is dragged, or tapped and then its square tapped (`usePickPlace`), which is the keyboard's way.
//   A shape goes down by its first cell (topmost, then leftmost). With one pair to find, the numbers themselves are
//   pressed instead (`PressFind`).
// - No running total and no preview of the path: working them out is the question.
// - It reports what was laid and never judges.

/** A cell or dot: column and row from the top left. */
export type GridAt = readonly [number, number];

/** A template of a `find` question. */
export type GridTemplate = {
  id: string;
  cells: readonly GridAt[];
  colour?: string;
  rule?: { sum?: number; product?: number };
};

/** `strata.maths.grid_work@1` stimulus. */
export type GridWorkStimulus = SheetStimulus & {
  kind: "grid_work";
  task: "find" | "path" | "pieces" | SheetTask;
  prompt: string;
  instruction: string;
  /** `find`: rows of digits (`.` for no cell) or of numbers (null for none). An `outline` prints none. */
  templates?: readonly GridTemplate[];
  outline?: boolean;
  total?: number | null;
  need?: number;
  /** `find`: the covered numbers are written too. `path`: the pupil writes the moves. */
  write?: boolean | "cells";
  /** `find`: shapes may be turned (`rotate`), or turned and flipped (`any`). */
  orient?: "rotate" | "any";
  /** `find`: each shape laid is coloured. */
  colour?: boolean;
  /** `path`: the moves are of the pupil's own drawing. */
  own?: boolean;
  /** `path`: the drawing whose moves are written. */
  shape?: readonly GridAt[];
  /** `path` and `pieces`. */
  cols?: number;
  rows?: number;
  start?: GridAt;
  steps?: readonly Way[];
  pieces?: readonly { id: string; art: string }[];
  /** `pieces`: a square is named by its two labels. */
  col_labels?: readonly string[];
  row_labels?: readonly string[];
  /** Numbers and choices asked beside the task, answered in `values`. */
  boxes?: readonly { id: string; label?: string }[];
  choices?: readonly { id: string; label?: string; options: readonly string[] }[];
};

type Way = "N" | "NE" | "E" | "SE" | "S" | "SW" | "W" | "NW";

/** A shape laid on the grid; `written` holds the numbers in its outline, in the template's cell order. */
export type GridPlacement = {
  template: string;
  at: [number, number];
  turn?: number;
  flip?: boolean;
  colour?: string;
  written?: (number | null)[];
};

/** `strata.maths.grid_work@1` response: the fields of the task, and `values` for boxes and choices. */
export type GridWorkResponse = SheetResponse & {
  placements?: GridPlacement[];
  moves?: { way: Way; n: number }[];
  pieces?: Record<string, string>;
  values?: Record<string, string | string[]>;
};

/** Props of `GridWorkBoard`. */
export type GridWorkBoardProps = QuestionBoardProps<GridWorkStimulus, GridWorkResponse> & {
  /** Where the picture of a piece's `art` id is. */
  art?: (id: string) => string | undefined;
};

type Part = {
  stimulus: GridWorkStimulus;
  response: GridWorkResponse;
  set: (r: GridWorkResponse) => void;
  off: boolean;
};

const TINT: Readonly<Record<string, string>> = {
  red: "fill-danger/30 stroke-danger",
  blue: "fill-info/30 stroke-info",
  green: "fill-success/30 stroke-success",
  yellow: "fill-warning/30 stroke-warning",
};
const tint = (colour?: string) => (colour && TINT[colour]) || "fill-primary/30 stroke-primary";

/** The cell a template is laid by. */
const anchor = (cells: readonly GridAt[]) => [...cells].sort((a, b) => a[1] - b[1] || a[0] - b[0])[0]!;

/** The cells a shape covers with its first cell on `on`. */
function covered(cells: readonly GridAt[], at: GridAt): [number, number][] {
  return cells.map(([c, r]) => [c + at[0], r + at[1]]);
}

/** A template flipped left to right, then turned clockwise by quarters, its cells in order and starting from 0. */
function turned(cells: readonly GridAt[], turn = 0, flip = false): [number, number][] {
  let out = cells.map(([c, r]): [number, number] => [flip ? -c : c, r]);
  for (let i = 0; i < turn % 4; i++) out = out.map(([c, r]) => [-r, c]);
  const x = Math.min(...out.map((p) => p[0]));
  const y = Math.min(...out.map((p) => p[1]));
  return out.map(([c, r]) => [c - x, r - y]);
}

const ruleSaid = (rule: NonNullable<GridTemplate["rule"]>) =>
  rule.product === undefined ? `adds to ${rule.sum}` : `multiplies to ${rule.product}`;

/** The outside edges of a set of unit cells. */
function edges(cells: readonly GridAt[]): string {
  const has = (c: number, r: number) => cells.some((p) => p[0] === c && p[1] === r);
  return cells
    .map(
      ([c, r]) =>
        (has(c, r - 1) ? "" : `M${c} ${r}h1`) +
        (has(c, r + 1) ? "" : `M${c} ${r + 1}h1`) +
        (has(c - 1, r) ? "" : `M${c} ${r}v1`) +
        (has(c + 1, r) ? "" : `M${c + 1} ${r}v1`),
    )
    .join("");
}

function Shape({ cells, colour }: { cells: readonly GridAt[]; colour?: string }) {
  return (
    <>
      {cells.map(([c, r]) => (
        <rect key={`${c}:${r}`} x={c} y={r} width={1} height={1} className={tint(colour)} strokeWidth={0} />
      ))}
      <path d={edges(cells)} className={cn("fill-none", tint(colour).split(" ")[1])} strokeWidth={0.12} />
    </>
  );
}

/** A shape on its own, a 20px square to each cell. */
function Outline({ cells, colour }: { cells: readonly GridAt[]; colour?: string }) {
  const w = Math.max(...cells.map((c) => c[0])) + 1;
  const h = Math.max(...cells.map((c) => c[1])) + 1;
  return (
    <svg aria-hidden viewBox={`-0.1 -0.1 ${w + 0.2} ${h + 0.2}`} width={w * 20 + 4} height={h * 20 + 4}>
      <Shape cells={cells} colour={colour} />
    </svg>
  );
}

const PICK =
  "flex min-h-12 min-w-12 cursor-pointer touch-none select-none items-center justify-center gap-2 rounded-control border border-border bg-card p-2 data-[held]:border-primary data-[held]:bg-muted";

function Find({ stimulus, response, set, off }: Part) {
  const templates = stimulus.templates ?? [];
  const grid = (stimulus.grid ?? []).map((row) =>
    typeof row === "string" ? [...row].map((v) => (v === "." ? null : Number(v))) : row,
  );
  const cols = Math.max(0, ...grid.map((row) => row.length));
  const largest = Math.max(0, ...grid.flatMap((row) => row.map((v) => v ?? 0)));
  const colours = [...new Set(templates.flatMap((t) => (t.colour ? [t.colour] : [])))];
  const [pen, setPen] = React.useState<string>();
  const [turns, setTurns] = React.useState<Record<string, { turn: number; flip: boolean }>>({});
  const placements = response.placements ?? [];
  const [back, setBack] = React.useState<DragReturn | null>(null);
  const [writing, setWriting] = React.useState<readonly [number, number] | null>(null);
  const templateOf = (source: string) =>
    templates.find(
      (t) => t.id === (source.startsWith("at:") ? placements[+source.slice(3)]?.template : source.slice(4)),
    );
  /** How the shape picked up from `source` lies. */
  const lie = (source: string): { turn?: number; flip?: boolean } =>
    source.startsWith("at:") ? (placements[+source.slice(3)] ?? {}) : (turns[source.slice(4)] ?? {});
  const shapeOf = (source: string) => {
    const t = templateOf(source);
    return t ? turned(t.cells, lie(source).turn, lie(source).flip) : [];
  };
  const exists = ([c, r]: GridAt) => (grid[r]?.[c] ?? null) !== null;
  /** Where the template's own origin lands when its first cell goes on `cell`, or `null` if it would hang off. */
  const origin = (source: string, cell: string): [number, number] | null => {
    const shape = shapeOf(source);
    if (!shape.length) return null;
    const [c, r] = cell.split(":").map(Number) as [number, number];
    const first = anchor(shape);
    const at: [number, number] = [c - first[0], r - first[1]];
    return covered(shape, at).every(exists) ? at : null;
  };
  const remove = (i: number) => {
    setWriting(null);
    // What was held is named by its place in the list, which now means another shape.
    pick.hold(null);
    set({ ...response, placements: placements.filter((_, k) => k !== i) });
  };
  const pick = usePickPlace({
    locked: off,
    accepts: (source, cell) => origin(source, cell) !== null,
    onDrop: (source, cell) => {
      const at = origin(source, cell)!;
      const template = templateOf(source)!.id;
      const moved = source.startsWith("at:") ? +source.slice(3) : null;
      // What was written belongs to the numbers underneath, so a moved shape starts blank.
      const { turn, flip } = lie(source);
      const colour = moved === null ? pen : placements[moved]?.colour;
      const next: GridPlacement = {
        template,
        at,
        ...(turn ? { turn } : {}),
        ...(flip ? { flip } : {}),
        ...(stimulus.colour && colour ? { colour } : {}),
        ...(stimulus.write ? { written: templateOf(source)!.cells.map(() => null) } : {}),
      };
      setWriting(null);
      set({
        ...response,
        placements: moved === null ? [...placements, next] : placements.map((p, k) => (k === moved ? next : p)),
      });
    },
    // Dragged off the grid: a laid shape is taken up, an unlaid one flies home.
    onMiss: (source, at, from) => {
      if (source.startsWith("at:")) remove(+source.slice(3));
      else setBack(dragReturn(source, at, from));
    },
  });
  const shapeAt = (p: GridPlacement) =>
    turned(templates.find((t) => t.id === p.template)?.cells ?? [[0, 0]], p.turn, p.flip);
  const write = (i: number, box: number, n: number | null) =>
    set({
      ...response,
      placements: placements.map((p, k) =>
        k === i ? { ...p, written: shapeAt(p).map((_, j) => (j === box ? n : (p.written?.[j] ?? null))) } : p,
      ),
    });
  const cellsOf = (p: GridPlacement) => covered(shapeAt(p), p.at);
  const colourOf = (p: GridPlacement) =>
    stimulus.colour ? p.colour : templates.find((t) => t.id === p.template)?.colour;
  return (
    <>
      <p className="type-caption">Drag a shape onto the grid, or tap it and then the square for its first corner.</p>
      <div role="group" aria-label="Shapes to use" className="flex flex-wrap justify-center gap-2">
        {templates.map((t, i) => {
          const name = `Shape ${i + 1}`;
          const now = turns[t.id] ?? { turn: 0, flip: false };
          return (
            <div key={t.id} className="flex flex-col items-center gap-1">
              <AriaButton
                isDisabled={off}
                aria-label={`${name}, ${t.cells.length} squares${t.rule ? `, ${ruleSaid(t.rule)}` : ""}${stimulus.colour && t.colour ? `, ${t.colour}` : ""}`}
                aria-pressed={pick.held === `new:${t.id}`}
                className={cn(PICK, "flex-1")}
                {...pick.source(`new:${t.id}`)}
              >
                <Outline cells={turned(t.cells, now.turn, now.flip)} colour={t.colour} />
              </AriaButton>
              {t.rule && <span className="type-caption">{ruleSaid(t.rule)}</span>}
              {stimulus.orient && (
                <span className="flex gap-1">
                  <Button
                    variant="ghost"
                    disabled={off}
                    aria-label={`Turn ${name.toLowerCase()}`}
                    onPress={() => setTurns({ ...turns, [t.id]: { ...now, turn: (now.turn + 1) % 4 } })}
                  >
                    <RotateCw aria-hidden />
                  </Button>
                  {stimulus.orient === "any" && (
                    <Button
                      variant="ghost"
                      disabled={off}
                      aria-label={`Flip ${name.toLowerCase()}`}
                      // Flipped as it is seen: a flip after a turn turns the other way.
                      onPress={() => setTurns({ ...turns, [t.id]: { turn: (4 - now.turn) % 4, flip: !now.flip } })}
                    >
                      <FlipHorizontal2 aria-hidden />
                    </Button>
                  )}
                </span>
              )}
            </div>
          );
        })}
      </div>
      {stimulus.colour && (
        <div role="group" aria-label="Colour for the next shape" className="flex flex-wrap justify-center gap-2">
          {colours.map((c) => (
            <Chip key={c} on={pen === c} disabled={off} label={`Colour ${c}`} onPress={() => setPen(c)}>
              {c}
            </Chip>
          ))}
        </div>
      )}
      <div className="max-w-full overflow-auto p-1">
        <div
          role="group"
          aria-label="Grid"
          className="relative grid w-max"
          style={{ gridTemplateColumns: `repeat(${cols}, 3rem)`, gridAutoRows: "3rem" }}
        >
          {grid.flatMap((row, r) =>
            Array.from({ length: cols }, (_, c) => {
              if (!exists([c, r])) return <span key={`${c}:${r}`} />;
              const top = placements.findLastIndex((p) => cellsOf(p).some((q) => q[0] === c && q[1] === r));
              const target = pick.target(`${c}:${r}`);
              // With nothing held, a covered square picks up the shape on it.
              const lift = pick.held === null && top >= 0 ? pick.source(`at:${top}`) : null;
              return (
                <AriaButton
                  key={`${c}:${r}`}
                  isDisabled={off}
                  aria-label={`Square ${c + 1}, ${r + 1}${stimulus.outline ? "" : `, ${row[c]}`}${top >= 0 ? ", covered" : ""}`}
                  {...target}
                  {...(lift ? { onClick: lift.onClick, onPointerDown: lift.onPointerDown } : {})}
                  className={cn(
                    "size-12 cursor-pointer border border-border data-[over]:bg-muted",
                    largest >= 100 ? "type-body-sm tabular-nums" : "type-heading",
                    top >= 0 && "touch-none",
                  )}
                >
                  {stimulus.outline ? "" : row[c]}
                </AriaButton>
              );
            }),
          )}
          <svg
            aria-hidden
            viewBox={`0 0 ${cols} ${grid.length}`}
            className="pointer-events-none absolute inset-0 size-full"
            data-testid="grid-work-shapes"
          >
            {placements.map((p, i) => (
              <g key={`${i}:${p.template}:${p.at.join()}`} data-placed={p.template} className="enter-moment">
                <Shape cells={cellsOf(p)} colour={colourOf(p)} />
              </g>
            ))}
          </svg>
        </div>
      </div>
      {placements.length > 0 && (
        <ol aria-label="Your shapes" className="grid gap-2">
          {placements.map((p, i) => {
            const shape = shapeAt(p);
            const where = `Shape at column ${p.at[0] + anchor(shape)[0] + 1}, row ${p.at[1] + anchor(shape)[1] + 1}`;
            return (
              <li key={i} className="grid justify-items-center gap-1">
                <div className="flex items-center gap-2">
                  {stimulus.write ? (
                    <div
                      role="group"
                      aria-label={`${where}: numbers`}
                      className="grid gap-px"
                      style={{ gridAutoColumns: largest > 9 ? "4rem" : "3rem", gridAutoRows: "3rem" }}
                    >
                      {shape.map(([c, r], k) =>
                        largest > 9 ? (
                          <Input
                            key={k}
                            inputMode="numeric"
                            maxLength={5}
                            disabled={off}
                            aria-label={`${where}, box ${k + 1}`}
                            value={p.written?.[k] ?? ""}
                            onChange={(e) => {
                              const digits = e.target.value.replace(/\D/g, "");
                              write(i, k, digits ? Number(digits) : null);
                            }}
                            style={{ gridColumn: c + 1, gridRow: r + 1 }}
                            className="h-12 w-16 px-1 text-center tabular-nums"
                          />
                        ) : (
                          <AriaButton
                            key={k}
                            isDisabled={off}
                            aria-label={`${where}, box ${k + 1}: ${p.written?.[k] ?? "empty"}`}
                            aria-pressed={writing?.[0] === i && writing[1] === k}
                            onPress={() => setWriting([i, k])}
                            style={{ gridColumn: c + 1, gridRow: r + 1 }}
                            className="cursor-pointer border border-foreground type-heading aria-pressed:bg-muted"
                          >
                            {p.written?.[k] ?? ""}
                          </AriaButton>
                        ),
                      )}
                    </div>
                  ) : (
                    <Outline cells={shape} colour={colourOf(p)} />
                  )}
                  <Act disabled={off} label={`Remove ${where.toLowerCase()}`} onPress={() => remove(i)}>
                    Remove
                  </Act>
                </div>
                {writing?.[0] === i && !off && (
                  <NumberKeys
                    label={`Number in box ${writing[1] + 1}`}
                    value={p.written?.[writing[1]]}
                    max={9}
                    onValue={(n) => write(i, writing[1], n)}
                  />
                )}
              </li>
            );
          })}
        </ol>
      )}
      <DragGhost drag={pick.drag} back={back} onReturned={() => setBack(null)}>
        {(id) => {
          const t = templateOf(id);
          return t ? <Outline cells={shapeOf(id)} colour={t.colour} /> : null;
        }}
      </DragGhost>
    </>
  );
}

/** Whether the numbers themselves can be pressed: one pair to find, lying as it is drawn. A bigger block is laid whole. */
const pressable = (s: GridWorkStimulus) =>
  s.need === 1 &&
  !s.outline &&
  !s.orient &&
  !s.write &&
  !s.colour &&
  !!s.templates?.length &&
  s.templates.every((t) => !t.rule && t.cells.length === 2);

/**
 * One pair to find: press the two numbers themselves and they light. Picking a shape up first and
 * laying it by its corner is a step that has nothing to do with the sum. Two that do not lie as the shape does start
 * again from the last one pressed.
 */
function PressFind({ stimulus, response, set, off }: Part) {
  const templates = stimulus.templates ?? [];
  const grid = (stimulus.grid ?? []).map((row) =>
    typeof row === "string" ? [...row].map((v) => (v === "." ? null : Number(v))) : row,
  );
  const cols = Math.max(0, ...grid.map((row) => row.length));
  const placed = response.placements?.[0];
  const laid = placed ? covered(templates.find((t) => t.id === placed.template)?.cells ?? [], placed.at) : [];
  const [some, setSome] = React.useState<readonly GridAt[]>([]);
  const lit: readonly GridAt[] = placed ? laid : some;
  const has = (cells: readonly GridAt[], [c, r]: GridAt) => cells.some((q) => q[0] === c && q[1] === r);
  const show = (cells: readonly GridAt[]) => {
    setSome(cells);
    if (placed) set({ ...response, placements: [] });
  };
  const press = (at: GridAt) => {
    if (has(lit, at)) return show(lit.filter((q) => q[0] !== at[0] || q[1] !== at[1]));
    if (lit.length >= 2) return show([at]);
    const now = [...lit, at];
    if (now.length < 2) return show(now);
    for (const t of templates) {
      const from = anchor(now);
      const first = anchor(t.cells);
      const corner: [number, number] = [from[0] - first[0], from[1] - first[1]];
      if (covered(t.cells, corner).every((q) => has(now, q))) {
        setSome(now);
        return set({ ...response, placements: [{ template: t.id, at: corner }] });
      }
    }
    show([at]);
  };
  return (
    <>
      <div aria-hidden className="flex justify-center gap-4">
        {templates.map((t) => (
          <Outline key={t.id} cells={t.cells} colour={t.colour} />
        ))}
      </div>
      <div className="max-w-full overflow-auto p-1">
        <div
          role="group"
          aria-label="Numbers"
          className="grid w-max gap-2"
          style={{ gridTemplateColumns: `repeat(${cols}, 4rem)`, gridAutoRows: "4rem" }}
        >
          {grid.flatMap((row, r) =>
            Array.from({ length: cols }, (_, c) => {
              const n = row[c] ?? null;
              if (n === null) return <span key={`${c}:${r}`} />;
              const on = has(lit, [c, r]);
              return (
                <AriaButton
                  key={`${c}:${r}`}
                  isDisabled={off}
                  aria-label={`${n}, row ${r + 1}, column ${c + 1}`}
                  aria-pressed={on}
                  onPress={() => press([c, r])}
                  className={cn(
                    "press cursor-pointer rounded-control border border-border bg-card type-title tabular-nums",
                    on && "border-primary bg-primary text-primary-foreground",
                  )}
                >
                  {n}
                </AriaButton>
              );
            }),
          )}
        </div>
      </div>
    </>
  );
}

const ARROWS: Readonly<Record<Way, readonly [typeof ArrowUp, string]>> = {
  N: [ArrowUp, "up"],
  NE: [ArrowUpRight, "up and right"],
  E: [ArrowRight, "right"],
  SE: [ArrowDownRight, "down and right"],
  S: [ArrowDown, "down"],
  SW: [ArrowDownLeft, "down and left"],
  W: [ArrowLeft, "left"],
  NW: [ArrowUpLeft, "up and left"],
};
/** The side of a dot's button, in px. */
const DOT_PX = 48;
/** How near the next dot a dragged line must come to take it, in px. */
const SNAP_PX = 20;
const MAX_POINTS = 100;

const next = (a: GridAt, b: GridAt) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) === 1;

function Path({ stimulus, response, set, off }: Part) {
  const { cols = 1, rows = 1, steps = [] } = stimulus;
  // Their own drawing starts wherever they first tap.
  const own = !!stimulus.own;
  const points = response.points ?? (own ? [] : [[...(stimulus.start ?? [0, 0])] as [number, number]]);
  const start = own ? points[0] : (stimulus.start ?? [0, 0]);
  // Several moves can arrive before a render, so the drag reads the line from here.
  const line = React.useRef(points);
  line.current = points;
  const drawing = React.useRef<number | null>(null);
  const board = React.useRef<HTMLDivElement>(null);
  const extend = (to: [number, number]) => {
    const tip = line.current.at(-1);
    if (off || (tip && !next(tip, to)) || line.current.length >= MAX_POINTS) return;
    line.current = [...line.current, to];
    set({ ...response, points: line.current });
  };
  const move = (e: React.PointerEvent) => {
    if (drawing.current !== e.pointerId || !board.current) return;
    const box = board.current.getBoundingClientRect();
    const [x, y] = [e.clientX - box.left, e.clientY - box.top];
    const to: [number, number] = [Math.floor(x / DOT_PX), Math.floor(y / DOT_PX)];
    if (to[0] < 0 || to[1] < 0 || to[0] >= cols || to[1] >= rows) return;
    if (Math.hypot(x - (to[0] + 0.5) * DOT_PX, y - (to[1] + 0.5) * DOT_PX) <= SNAP_PX) extend(to);
  };
  const lift = () => (drawing.current = null);
  const tip = points.at(-1);
  return (
    <>
      <p className="type-caption">
        {own && !tip ? "Tap a dot to start your shape." : "Drag from the end of your line, or tap the next dot."}
      </p>
      <ol aria-label="Arrows" className="flex flex-wrap justify-center gap-2 type-title">
        {steps.map((way, i) => {
          const [Arrow, name] = ARROWS[way];
          return (
            <li key={i}>
              <Arrow aria-hidden className="size-6" />
              <span className="sr-only">{name}</span>
            </li>
          );
        })}
      </ol>
      <div className="max-w-full overflow-auto p-1">
        <div
          ref={board}
          role="group"
          aria-label="Dots"
          className="relative grid w-max"
          style={{ gridTemplateColumns: `repeat(${cols}, ${DOT_PX}px)`, gridAutoRows: `${DOT_PX}px` }}
          onPointerMove={move}
          onPointerUp={lift}
          onPointerCancel={lift}
        >
          <svg
            aria-hidden
            viewBox={`0 0 ${cols} ${rows}`}
            className="pointer-events-none absolute inset-0 size-full"
            data-testid="grid-work-path"
          >
            {points.slice(1).map((p, i) => (
              <line
                key={`${i}:${p.join()}`}
                x1={points[i]![0] + 0.5}
                y1={points[i]![1] + 0.5}
                x2={p[0] + 0.5}
                y2={p[1] + 0.5}
                pathLength={1}
                strokeWidth={0.12}
                strokeLinecap="round"
                className="draw-on stroke-primary"
              />
            ))}
          </svg>
          {Array.from({ length: cols * rows }, (_, i) => {
            const at: [number, number] = [i % cols, Math.floor(i / cols)];
            const isStart = !!start && at[0] === start[0] && at[1] === start[1];
            const isTip = !!tip && at[0] === tip[0] && at[1] === tip[1];
            return (
              <button
                key={i}
                type="button"
                disabled={off}
                aria-label={`Dot ${at[0] + 1}, ${at[1] + 1}${isStart ? ", start" : ""}${isTip ? ", end of your line" : ""}`}
                // Only the end of the line holds a finger still; anywhere else still scrolls a wide grid.
                className={cn("relative grid size-12 cursor-pointer place-items-center", isTip && "touch-none")}
                onPointerDown={(e) => {
                  if (off || !isTip || e.button !== 0) return;
                  drawing.current = e.pointerId;
                  e.currentTarget.releasePointerCapture?.(e.pointerId);
                  board.current?.setPointerCapture?.(e.pointerId);
                }}
                onClick={() => extend(at)}
              >
                <span
                  aria-hidden
                  className={cn(
                    "size-3 rounded-pill bg-border",
                    isStart && "size-5 bg-foreground",
                    isTip && !isStart && "size-4 bg-primary",
                  )}
                />
              </button>
            );
          })}
        </div>
      </div>
      <Button
        variant="outline"
        disabled={off || points.length < (own ? 1 : 2)}
        onPress={() => set({ ...response, points: points.slice(0, -1) })}
        aria-label="Undo one step"
      >
        <Undo2 aria-hidden />
        Undo
      </Button>
    </>
  );
}

/** A shape on its dots, the first stretch arrowed so that its moves have one order. */
function ShapeDrawing({ cols, rows, shape }: { cols: number; rows: number; shape: readonly GridAt[] }) {
  const [a, b = a!] = shape;
  const angle = (Math.atan2(b[1] - a![1], b[0] - a![0]) * 180) / Math.PI;
  const mid = [(a![0] + b[0]) / 2 + 0.5, (a![1] + b[1]) / 2 + 0.5];
  const said = shape.map(([c, r]) => `${c + 1}, ${r + 1}`).join(" to ");
  return (
    <div className="max-w-full overflow-auto p-1">
      <svg
        role="img"
        aria-label={`Shape drawn from dot ${said}`}
        viewBox={`0 0 ${cols} ${rows}`}
        width={cols * 40}
        height={rows * 40}
      >
        {Array.from({ length: cols * rows }, (_, i) => (
          <circle
            key={i}
            cx={(i % cols) + 0.5}
            cy={Math.floor(i / cols) + 0.5}
            r={0.08}
            className="fill-muted-foreground"
          />
        ))}
        <polyline
          points={shape.map(([c, r]) => `${c + 0.5},${r + 0.5}`).join(" ")}
          className="fill-none stroke-foreground"
          strokeWidth={0.1}
          strokeLinejoin="round"
        />
        <circle cx={a![0] + 0.5} cy={a![1] + 0.5} r={0.22} className="fill-primary" />
        <path
          d="M-0.18 -0.24L0.22 0L-0.18 0.24Z"
          transform={`translate(${mid.join(" ")}) rotate(${angle})`}
          className="fill-primary"
        />
      </svg>
    </div>
  );
}

/** The moves, in order: a way and how many steps of it. */
function Moves({ response, set, off }: Part) {
  const moves = response.moves ?? [];
  const change = (next: typeof moves) => set({ ...response, moves: next });
  return (
    <>
      <p className="type-caption">Add each move in turn, then set how many steps it goes.</p>
      {moves.length > 0 && (
        <ol aria-label="Your moves" className="grid gap-1">
          {moves.map((m, i) => {
            const [Arrow, name] = ARROWS[m.way];
            const step = (n: number) =>
              change(moves.map((x, k) => (k === i ? { ...x, n: Math.max(1, Math.min(100, n)) } : x)));
            return (
              <li key={i} className="flex items-center justify-center gap-2">
                <Arrow aria-hidden className="size-6" />
                <span className="w-32 type-label">{name}</span>
                <Button
                  variant="outline"
                  disabled={off || m.n <= 1}
                  aria-label={`Move ${i + 1}, one fewer`}
                  onPress={() => step(m.n - 1)}
                >
                  −
                </Button>
                <output
                  aria-label={`Move ${i + 1}: ${m.n} ${name}`}
                  className="w-8 text-center type-title tabular-nums"
                >
                  {m.n}
                </output>
                <Button
                  variant="outline"
                  disabled={off}
                  aria-label={`Move ${i + 1}, one more`}
                  onPress={() => step(m.n + 1)}
                >
                  +
                </Button>
                <Button
                  variant="ghost"
                  disabled={off}
                  aria-label={`Remove move ${i + 1}`}
                  onPress={() => change(moves.filter((_, k) => k !== i))}
                >
                  <X aria-hidden />
                </Button>
              </li>
            );
          })}
        </ol>
      )}
      <div role="group" aria-label="Add a move" className="flex flex-wrap justify-center gap-2">
        {(Object.keys(ARROWS) as Way[]).map((way) => {
          const [Arrow, name] = ARROWS[way];
          return (
            <Button
              key={way}
              variant="outline"
              disabled={off || moves.length >= 100}
              aria-label={`Add a move ${name}`}
              onPress={() => change([...moves, { way, n: 1 }])}
            >
              <Arrow aria-hidden />
            </Button>
          );
        })}
      </div>
    </>
  );
}

/** A typed square's name (either label first) as the grid's `B3`, or null. */
function squareFor(stimulus: GridWorkStimulus, typed: string): string | null {
  const { col_labels: cols, row_labels: rows } = stimulus;
  if (!cols?.length || !rows?.length) return typed;
  const said = typed.replace(/\s+/g, "").toLowerCase();
  for (const [c, col] of cols.entries()) {
    for (const [r, row] of rows.entries()) {
      if (said === `${col}${row}`.toLowerCase() || said === `${row}${col}`.toLowerCase()) {
        return `${String.fromCharCode(65 + c)}${r + 1}`;
      }
    }
  }
  return null;
}

/** Numbers and choices asked beside the task. */
function Extras({ stimulus, response, set, off }: Part) {
  const values = response.values ?? {};
  const put = (id: string, v: string | string[]) => set({ ...response, values: { ...values, [id]: v } });
  return (
    <>
      {stimulus.boxes?.map((b, i) => (
        <label key={b.id} className="flex items-center gap-2 type-label">
          {b.label || `Answer ${i + 1}`}
          <Input
            maxLength={16}
            disabled={off}
            value={(values[b.id] as string | undefined) ?? ""}
            onChange={(e) => put(b.id, e.target.value)}
            className="w-28 text-center tabular-nums"
          />
        </label>
      ))}
      {stimulus.choices?.map((c, i) => {
        const name = c.label || `Question ${i + 1}`;
        const picked = [values[c.id] ?? []].flat();
        return (
          <div key={c.id} role="group" aria-label={name} className="grid justify-items-center gap-1">
            <p className="type-label">{name}</p>
            <div className="flex flex-wrap justify-center gap-2">
              {c.options.map((o) => (
                <Chip
                  key={o}
                  on={picked.includes(o)}
                  disabled={off}
                  label={o}
                  onPress={() => put(c.id, toggled(picked, o))}
                >
                  {o}
                </Chip>
              ))}
            </div>
          </div>
        );
      })}
    </>
  );
}

function Pieces({ stimulus, response, set, off, art }: Part & { art?: (id: string) => string | undefined }) {
  const { cols = 1, rows = 1, pieces = [] } = stimulus;
  const written = response.pieces ?? {};
  const labelled = !!stimulus.col_labels?.length;
  const placed: Record<string, string> = Object.fromEntries(
    Object.entries(written).flatMap(([id, v]) => {
      const square = squareFor(stimulus, v);
      return square ? [[id, square]] : [];
    }),
  );
  /** A square as the answer names it: its two labels where the grid has them. */
  const nameOf = (square: string) =>
    labelled
      ? `${stimulus.col_labels![square.charCodeAt(0) - 65]}${stimulus.row_labels![Number(square.slice(1)) - 1]}`
      : square;
  const [back, setBack] = React.useState<DragReturn | null>(null);
  // A piece put down is a new button: the one that was pressed is gone, and focus must not go with it.
  const landed = React.useRef<string | null>(null);
  const take = (id: string, square: string | null) => {
    // One square holds one piece: what was there goes back.
    const rest = Object.entries(written).filter(([p]) => p !== id && !(square && placed[p] === square));
    set({ ...response, pieces: Object.fromEntries(square ? [...rest, [id, nameOf(square)]] : rest) });
  };
  const pick = usePickPlace({
    locked: off,
    onDrop: (id, square) => {
      landed.current = id;
      take(id, square);
    },
    onMiss: (id, at, from) => (placed[id] ? take(id, null) : setBack(dragReturn(id, at, from))),
  });
  const picture = (id: string) => {
    const i = pieces.findIndex((p) => p.id === id);
    const href = art?.(pieces[i]?.art ?? "");
    return href ? (
      <img src={href} alt={`Piece ${i + 1}`} draggable={false} className="size-12 object-contain" />
    ) : (
      <span className="type-heading">Piece {i + 1}</span>
    );
  };
  const piece = (id: string) => (
    <AriaButton
      key={id}
      ref={(el: HTMLButtonElement | null) => {
        if (!el || landed.current !== id) return;
        landed.current = null;
        el.focus();
      }}
      isDisabled={off}
      aria-pressed={pick.held === id}
      className={cn(PICK, "enter-moment size-16 min-w-16 p-1")}
      {...pick.source(id)}
    >
      {picture(id)}
    </AriaButton>
  );
  const letters = Array.from({ length: cols }, (_, c) => String.fromCharCode(65 + c));
  return (
    <>
      <p className="type-caption">Drag each piece to its square, or tap the piece and then the square.</p>
      <div role="group" aria-label="Pieces" className="flex min-h-16 flex-wrap justify-center gap-2">
        {pieces.filter((p) => !placed[p.id]).map((p) => piece(p.id))}
      </div>
      <div className="max-w-full overflow-auto p-1">
        <div
          role="group"
          aria-label="Squares"
          className="grid w-max items-center justify-items-center"
          style={{ gridTemplateColumns: `2rem repeat(${cols}, 4rem)` }}
        >
          <span />
          {letters.map((l, c) => (
            <span key={l} className="type-label">
              {stimulus.col_labels?.[c] ?? l}
            </span>
          ))}
          {Array.from({ length: rows }, (_, r) => (
            <React.Fragment key={r}>
              <span className="type-label">{stimulus.row_labels?.[r] ?? r + 1}</span>
              {letters.map((l) => {
                const square = `${l}${r + 1}`;
                const there = pieces.find((p) => placed[p.id] === square)?.id;
                if (there && pick.held !== null && pick.held !== there)
                  return (
                    <AriaButton
                      key={square}
                      aria-label={`Square ${nameOf(square)}, taken`}
                      {...pick.target(square)}
                      className="size-16 cursor-pointer border border-border p-1 data-[over]:bg-muted"
                    >
                      {picture(there)}
                    </AriaButton>
                  );
                return there ? (
                  <div key={square} ref={pick.target(square).ref} data-square={square} className="size-16">
                    {piece(there)}
                  </div>
                ) : (
                  <AriaButton
                    key={square}
                    isDisabled={off}
                    aria-label={`Square ${nameOf(square)}`}
                    {...pick.target(square)}
                    className="size-16 cursor-pointer border border-border data-[over]:bg-muted data-[open]:border-dashed"
                  />
                );
              })}
            </React.Fragment>
          ))}
        </div>
      </div>
      {labelled && (
        <div role="group" aria-label="Type the squares" className="flex flex-wrap justify-center gap-2">
          {pieces.map((p, i) => (
            <label key={p.id} className="flex items-center gap-2 type-label">
              Piece {i + 1}
              <Input
                maxLength={12}
                autoCapitalize="off"
                disabled={off}
                value={written[p.id] ?? ""}
                onChange={(e) => {
                  const typed = e.target.value;
                  // As when tapped, a square holds one piece: typing it takes it from whichever had it.
                  const square = squareFor(stimulus, typed);
                  const rest = Object.entries(written).filter(
                    ([id]) => id !== p.id && !(square && placed[id] === square),
                  );
                  set({ ...response, pieces: Object.fromEntries(typed ? [...rest, [p.id, typed]] : rest) });
                }}
                className="w-20 text-center"
              />
            </label>
          ))}
        </div>
      )}
      <DragGhost drag={pick.drag} back={back} onReturned={() => setBack(null)}>
        {picture}
      </DragGhost>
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
  label = "Grid question",
  className,
  art,
}: GridWorkBoardProps) {
  const [response, set] = useDraft<GridWorkResponse>(value, () => ({}), onChange);
  const off = disabled || isFinal(verdict);
  const part = { stimulus, response, set, off };
  let out: GridWorkResponse;
  let ready: boolean;
  const { task, write, own } = stimulus;
  if (isSheetTask(task)) {
    [out, ready] = sheetAnswer(task, stimulus, response);
  } else if (task === "find") {
    out = { placements: response.placements ?? [] };
    ready =
      out.placements!.length > 0 &&
      (!write || out.placements!.every((p) => p.written?.every((n) => n !== null))) &&
      (!stimulus.colour || out.placements!.every((p) => p.colour));
  } else if (task === "path" && write) {
    out = { moves: response.moves ?? [], ...(own ? { points: response.points ?? [] } : {}) };
    ready = out.moves!.length > 0 && (!own || out.points!.length > 1);
  } else if (task === "path") {
    out = { points: response.points ?? [[...(stimulus.start ?? [0, 0])] as [number, number]] };
    ready = out.points!.length > 1;
  } else {
    out = { pieces: response.pieces ?? {} };
    ready = Object.keys(out.pieces!).length === (stimulus.pieces?.length ?? 0);
  }
  if (stimulus.boxes?.length || stimulus.choices?.length) out = { ...out, values: response.values ?? {} };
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
      {isSheetTask(task) ? (
        <GridSheetTask task={task} stimulus={stimulus} response={response} set={set} off={off} />
      ) : task === "find" ? (
        pressable(stimulus) ? (
          <PressFind {...part} />
        ) : (
          <Find {...part} />
        )
      ) : task === "path" && write ? (
        <>
          {own ? (
            <Path {...part} />
          ) : (
            <ShapeDrawing cols={stimulus.cols ?? 1} rows={stimulus.rows ?? 1} shape={stimulus.shape ?? [[0, 0]]} />
          )}
          <Moves {...part} />
        </>
      ) : task === "path" ? (
        <Path {...part} />
      ) : (
        <Pieces {...part} art={art} />
      )}
      <Extras {...part} />
    </QuestionFrame>
  );
}

/** A grid question: lay shapes, follow or write arrows, place picture pieces, or work on a drawing sheet. */
export function GridWorkBoard(props: GridWorkBoardProps) {
  // Keyed by the question: what was laid or picked up must not carry into the next one.
  return <Question key={JSON.stringify(props.stimulus)} {...props} />;
}
