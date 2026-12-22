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
  Undo2,
} from "lucide-react";
import { Button as AriaButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { Act, NumberKeys } from "./answer-chips";
import { Button } from "./button";
import { DragGhost, type DragReturn, dragReturn } from "./drag-ghost";
import { QuestionFrame, type QuestionBoardProps } from "./question-frame";
import { useDraft } from "./use-draft";
import { usePickPlace } from "./use-pick-place";

// Grid questions (`strata.maths.grid_work@1`, the MEP grid-and-shapes spec): lay printed shapes on a number grid or an
// outline, follow arrows from a dot, and say where cut picture pieces belong. Shaped that way because:
// - Cells and dots are 48px buttons, so a finger hits one; a grid wider than the screen scrolls.
// - A shape or piece is dragged, or tapped and then its square tapped (`usePickPlace`), which is the keyboard's way.
//   A shape goes down by its first cell (topmost, then leftmost).
// - No running total and no preview of the path: working them out is the question.
// - It reports what was laid and never judges.

/** A cell or dot: column and row from the top left. */
export type GridAt = readonly [number, number];

/** `strata.maths.grid_work@1` stimulus. */
export type GridWorkStimulus = {
  kind: "grid_work";
  task: "find" | "path" | "pieces";
  prompt: string;
  instruction: string;
  /** `find`: rows of digits, `.` for no cell. An `outline` prints no digits. */
  grid?: readonly string[];
  templates?: readonly { id: string; cells: readonly GridAt[]; colour?: string }[];
  outline?: boolean;
  total?: number | null;
  need?: number;
  write?: boolean;
  /** `path` and `pieces`. */
  cols?: number;
  rows?: number;
  start?: GridAt;
  steps?: readonly Way[];
  pieces?: readonly { id: string; art: string }[];
};

type Way = "N" | "NE" | "E" | "SE" | "S" | "SW" | "W" | "NW";

/** A shape laid on the grid; `written` holds the numbers in its outline, in the template's cell order. */
export type GridPlacement = { template: string; at: [number, number]; written?: (number | null)[] };

/** `strata.maths.grid_work@1` response: the field of the task. */
export type GridWorkResponse = {
  placements?: GridPlacement[];
  points?: [number, number][];
  pieces?: Record<string, string>;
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
  const grid = stimulus.grid ?? [];
  const cols = Math.max(0, ...grid.map((row) => row.length));
  const placements = response.placements ?? [];
  const [back, setBack] = React.useState<DragReturn | null>(null);
  const [writing, setWriting] = React.useState<readonly [number, number] | null>(null);
  const templateOf = (source: string) =>
    templates.find(
      (t) => t.id === (source.startsWith("at:") ? placements[+source.slice(3)]?.template : source.slice(4)),
    );
  const exists = ([c, r]: GridAt) => !!grid[r]?.[c] && grid[r]![c] !== ".";
  /** Where the template's own origin lands when its first cell goes on `cell`, or `null` if it would hang off. */
  const origin = (source: string, cell: string): [number, number] | null => {
    const t = templateOf(source);
    if (!t) return null;
    const [c, r] = cell.split(":").map(Number) as [number, number];
    const first = anchor(t.cells);
    const at: [number, number] = [c - first[0], r - first[1]];
    return covered(t.cells, at).every(exists) ? at : null;
  };
  const remove = (i: number) => {
    setWriting(null);
    // What was held is named by its place in the list, which now means another shape.
    pick.hold(null);
    set({ placements: placements.filter((_, k) => k !== i) });
  };
  const pick = usePickPlace({
    locked: off,
    accepts: (source, cell) => origin(source, cell) !== null,
    onDrop: (source, cell) => {
      const at = origin(source, cell)!;
      const template = templateOf(source)!.id;
      const moved = source.startsWith("at:") ? +source.slice(3) : null;
      // What was written belongs to the numbers underneath, so a moved shape starts blank.
      const next: GridPlacement = {
        template,
        at,
        ...(stimulus.write ? { written: templateOf(source)!.cells.map(() => null) } : {}),
      };
      setWriting(null);
      set({
        placements: moved === null ? [...placements, next] : placements.map((p, k) => (k === moved ? next : p)),
      });
    },
    // Dragged off the grid: a laid shape is taken up, an unlaid one flies home.
    onMiss: (source, at, from) => {
      if (source.startsWith("at:")) remove(+source.slice(3));
      else setBack(dragReturn(source, at, from));
    },
  });
  const cellsOf = (p: GridPlacement) => covered(templates.find((t) => t.id === p.template)?.cells ?? [], p.at);
  const colourOf = (id: string) => templates.find((t) => t.id === id)?.colour;
  return (
    <>
      <p className="type-caption">Drag a shape onto the grid, or tap it and then the square for its first corner.</p>
      <div role="group" aria-label="Shapes to use" className="flex flex-wrap justify-center gap-2">
        {templates.map((t, i) => (
          <AriaButton
            key={t.id}
            isDisabled={off}
            aria-label={`Shape ${i + 1}, ${t.cells.length} squares`}
            aria-pressed={pick.held === `new:${t.id}`}
            className={PICK}
            {...pick.source(`new:${t.id}`)}
          >
            <Outline cells={t.cells} colour={t.colour} />
          </AriaButton>
        ))}
      </div>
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
                    "size-12 cursor-pointer border border-border type-heading data-[over]:bg-muted",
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
                <Shape cells={cellsOf(p)} colour={colourOf(p.template)} />
              </g>
            ))}
          </svg>
        </div>
      </div>
      {placements.length > 0 && (
        <ol aria-label="Your shapes" className="grid gap-2">
          {placements.map((p, i) => {
            const t = templates.find((x) => x.id === p.template)!;
            const where = `Shape at column ${p.at[0] + anchor(t.cells)[0] + 1}, row ${p.at[1] + anchor(t.cells)[1] + 1}`;
            return (
              <li key={i} className="grid justify-items-center gap-1">
                <div className="flex items-center gap-2">
                  {stimulus.write ? (
                    <div
                      role="group"
                      aria-label={`${where}: numbers`}
                      className="grid gap-px"
                      style={{ gridAutoColumns: "3rem", gridAutoRows: "3rem" }}
                    >
                      {t.cells.map(([c, r], k) => (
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
                      ))}
                    </div>
                  ) : (
                    <Outline cells={t.cells} colour={t.colour} />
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
                    onValue={(n) =>
                      set({
                        placements: placements.map((q, k) =>
                          k === i
                            ? {
                                ...q,
                                written: t.cells.map((_, j) => (j === writing[1] ? n : (q.written?.[j] ?? null))),
                              }
                            : q,
                        ),
                      })
                    }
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
          return t ? <Outline cells={t.cells} colour={t.colour} /> : null;
        }}
      </DragGhost>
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
  const { cols = 1, rows = 1, start = [0, 0], steps = [] } = stimulus;
  const points = response.points ?? [[start[0], start[1]] as [number, number]];
  // Several moves can arrive before a render, so the drag reads the line from here.
  const line = React.useRef(points);
  line.current = points;
  const drawing = React.useRef<number | null>(null);
  const board = React.useRef<HTMLDivElement>(null);
  const extend = (to: [number, number]) => {
    const tip = line.current.at(-1)!;
    if (off || !next(tip, to) || line.current.length >= MAX_POINTS) return;
    line.current = [...line.current, to];
    set({ points: line.current });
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
  const tip = points.at(-1)!;
  return (
    <>
      <p className="type-caption">Drag from the end of your line, or tap the next dot.</p>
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
            const isStart = at[0] === start[0] && at[1] === start[1];
            const isTip = at[0] === tip[0] && at[1] === tip[1];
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
        disabled={off || points.length < 2}
        onPress={() => set({ points: points.slice(0, -1) })}
        aria-label="Undo one step"
      >
        <Undo2 aria-hidden />
        Undo
      </Button>
    </>
  );
}

function Pieces({ stimulus, response, set, off, art }: Part & { art?: (id: string) => string | undefined }) {
  const { cols = 1, rows = 1, pieces = [] } = stimulus;
  const placed = response.pieces ?? {};
  const [back, setBack] = React.useState<DragReturn | null>(null);
  // A piece put down is a new button: the one that was pressed is gone, and focus must not go with it.
  const landed = React.useRef<string | null>(null);
  const take = (id: string, square: string | null) => {
    // One square holds one piece: what was there goes back.
    const rest = Object.entries(placed).filter(([p, s]) => p !== id && s !== square);
    set({ pieces: Object.fromEntries(square ? [...rest, [id, square]] : rest) });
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
          {letters.map((l) => (
            <span key={l} className="type-label">
              {l}
            </span>
          ))}
          {Array.from({ length: rows }, (_, r) => (
            <React.Fragment key={r}>
              <span className="type-label">{r + 1}</span>
              {letters.map((l) => {
                const square = `${l}${r + 1}`;
                const there = pieces.find((p) => placed[p.id] === square)?.id;
                if (there && pick.held !== null && pick.held !== there)
                  return (
                    <AriaButton
                      key={square}
                      aria-label={`Square ${square}, taken`}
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
                    aria-label={`Square ${square}`}
                    {...pick.target(square)}
                    className="size-16 cursor-pointer border border-border data-[over]:bg-muted data-[open]:border-dashed"
                  />
                );
              })}
            </React.Fragment>
          ))}
        </div>
      </div>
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
  const off = disabled || !!verdict;
  const part = { stimulus, response, set, off };
  let out: GridWorkResponse;
  let ready: boolean;
  if (stimulus.task === "find") {
    out = { placements: response.placements ?? [] };
    ready =
      out.placements!.length > 0 &&
      (!stimulus.write || out.placements!.every((p) => p.written?.every((n) => n !== null)));
  } else if (stimulus.task === "path") {
    out = { points: response.points ?? [[...(stimulus.start ?? [0, 0])] as [number, number]] };
    ready = out.points!.length > 1;
  } else {
    out = { pieces: response.pieces ?? {} };
    ready = Object.keys(out.pieces!).length === (stimulus.pieces?.length ?? 0);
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
      {stimulus.task === "find" ? (
        <Find {...part} />
      ) : stimulus.task === "path" ? (
        <Path {...part} />
      ) : (
        <Pieces {...part} art={art} />
      )}
    </QuestionFrame>
  );
}

/** A grid question: lay shapes, follow arrows, or place picture pieces. */
export function GridWorkBoard(props: GridWorkBoardProps) {
  // Keyed by the question: what was laid or picked up must not carry into the next one.
  return <Question key={JSON.stringify(props.stimulus)} {...props} />;
}
