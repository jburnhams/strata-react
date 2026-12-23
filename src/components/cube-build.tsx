import { Box, Check, Eraser, RotateCcw, Undo2 } from "lucide-react";
import * as React from "react";
import { Button as AriaButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { verdictSentence } from "../lib/verdict";
import { Button } from "./button";
import type { ExerciseVerdict } from "./exercise-board";
import { DragGhost } from "./drag-ghost";
import { DigitBox } from "./rule-parts";
import { useAdopt } from "./use-draft";
import { usePalmGuard, usePickPlace } from "./use-pick-place";

// Unit cubes (`strata.maths.manipulatives@1`, `variant="cubes"`, `strata_python.building`): copy a drawn solid, count
// its cubes, build from a numbered top view or build any solid of so many cubes. It reports the height grid (or, for
// `count`, the number) and never judges. Shaped that way because:
// - The building is a grid seen from above, with a live picture of the solid beside it drawn the way the server draws
//   its own (`cube_picture`), so what is built looks like what is asked for.
// - A tap on a square adds a cube; the Remove tool, a long press, Delete or dragging the top cube away takes one off.
//   A cube can be dragged from the supply onto a square, or from one square to another.
// - A `count` picture is drawn from the server's polygons and carries no heights, so nothing on the page is the total.
// - Columns stop at four cubes (the server's limit). One pointer at a time; a finger is a palm while a pen is down.

type Point = readonly [number, number];
type Face = { side: "top" | "left" | "right"; points: readonly Point[] };
/** A drawing of a solid, in units of a cube's edge. */
export type CubePicture = { faces: readonly Face[]; width: number; height: number };

/** `manipulatives` stimulus with `mode: "cubes"`. */
export type CubesStimulus = {
  kind: "manipulatives";
  mode: "cubes";
  task: "copy" | "count" | "from_top_view" | "any_with_total";
  grid: { cols: number; rows: number };
  picture?: CubePicture;
  top_view?: readonly (readonly number[])[];
  total?: number;
};
/** One thing done. */
export type CubeEvent = {
  seq: number;
  t_ms: number;
  pointer: "touch" | "pen" | "mouse" | "key";
  action: "drop" | "remove" | "input" | "undo" | "reset" | "check";
  target?: { cell: [number, number] };
  value?: number | null;
};
/** The response `grade_cubes` reads: `count` sends only `total`. */
export type CubesResponse = { heights?: number[][]; total?: number; events?: CubeEvent[] };

/** Props of `CubeBuildBoard`. */
export type CubeBuildBoardProps = {
  stimulus: CubesStimulus;
  value?: CubesResponse;
  onChange?: (next: CubesResponse) => void;
  onSubmit?: (response: CubesResponse) => void;
  verdict?: ExerciseVerdict | null;
  disabled?: boolean;
  label?: string;
  className?: string;
};

const TALL = 4;
const MAX_EVENTS = 500;
const HOLD_MS = 500;

/** The open faces of a height grid, far to near, as `strata_python.building.cube_picture` draws them. */
export function cubePicture(heights: readonly (readonly number[])[]): CubePicture {
  const cubes: [number, number, number][] = [];
  heights.forEach((row, r) => row.forEach((h, c) => Array.from({ length: h }, (_, z) => cubes.push([c, r, z]))));
  const has = new Set(cubes.map((k) => k.join()));
  cubes.sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2]) || a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  const raw: Face[] = [];
  for (const [c, r, z] of cubes) {
    const x = c - r;
    const y = c + r - 2 * z;
    if (!has.has(`${c},${r},${z + 1}`))
      raw.push({
        side: "top",
        points: [
          [x, y],
          [x + 1, y + 1],
          [x, y + 2],
          [x - 1, y + 1],
        ],
      });
    if (!has.has(`${c},${r + 1},${z}`))
      raw.push({
        side: "left",
        points: [
          [x - 1, y + 1],
          [x, y + 2],
          [x, y + 4],
          [x - 1, y + 3],
        ],
      });
    if (!has.has(`${c + 1},${r},${z}`))
      raw.push({
        side: "right",
        points: [
          [x + 1, y + 1],
          [x, y + 2],
          [x, y + 4],
          [x + 1, y + 3],
        ],
      });
  }
  if (!raw.length) return { faces: [], width: 0, height: 0 };
  const left = Math.min(...raw.flatMap((f) => f.points.map((p) => p[0])));
  const top = Math.min(...raw.flatMap((f) => f.points.map((p) => p[1])));
  const faces = raw.map((f) => ({
    side: f.side,
    points: f.points.map(([x, y]) => [Math.round((x - left) * 866) / 1000, (y - top) / 2] as Point),
  }));
  return {
    faces,
    width: Math.max(...faces.flatMap((f) => f.points.map((p) => p[0]))),
    height: Math.max(...faces.flatMap((f) => f.points.map((p) => p[1]))),
  };
}

const SIDES = { top: "fill-card", left: "fill-muted", right: "fill-border" };

function Solid({ picture, label }: { picture: CubePicture; label: string }) {
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`-0.1 -0.1 ${picture.width + 0.2 || 1} ${picture.height + 0.2 || 1}`}
      className="h-40 w-full max-w-xs"
    >
      {picture.faces.map((f, i) => (
        <polygon
          key={i}
          data-face={f.side}
          points={f.points.map((p) => p.join(",")).join(" ")}
          className={cn("appear stroke-foreground", SIDES[f.side])}
          strokeWidth={0.05}
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}

function Question({
  stimulus,
  value,
  onChange,
  onSubmit,
  verdict,
  disabled = false,
  label = "Building with cubes",
  className,
}: CubeBuildBoardProps) {
  const { cols, rows } = stimulus.grid;
  const counting = stimulus.task === "count";
  const off = disabled || !!verdict?.correct;
  const empty = () => Array.from({ length: rows }, () => Array<number>(cols).fill(0));
  const [heights, setHeights] = React.useState<number[][]>(() => value?.heights ?? empty());
  const current = React.useRef(heights);
  const [total, setTotal] = React.useState<number | null>(value?.total ?? null);
  const [removing, setRemoving] = React.useState(false);
  const events = React.useRef<CubeEvent[]>([...(value?.events ?? [])]);
  // Each step of Undo, with how many log entries it took: the server's replay undoes one entry at a time.
  const history = React.useRef<{ grid: number[][]; entries: number }[]>([]);
  const seq = React.useRef(value?.events?.at(-1)?.seq ?? 0);
  const shown = React.useRef<number | null>(null);
  const pointer = React.useRef<CubeEvent["pointer"]>("mouse");
  const held = React.useRef<ReturnType<typeof setTimeout>>(undefined);
  const long = React.useRef(false);
  React.useEffect(() => {
    shown.current ??= performance.now();
    return () => clearTimeout(held.current);
  }, []);
  const adopted = useAdopt(value, (next) => {
    clearTimeout(held.current);
    current.current = next.heights ?? empty();
    setHeights(current.current);
    setTotal(next.total ?? null);
    events.current = [...(next.events ?? [])];
    seq.current = next.events?.at(-1)?.seq ?? 0;
    history.current = [];
  });
  const palm = usePalmGuard();
  // A press being held when the board locks must not take its cube afterwards.
  React.useEffect(() => {
    if (off) clearTimeout(held.current);
  }, [off]);
  const log = (event: Omit<CubeEvent, "seq" | "t_ms" | "pointer">) => {
    events.current = [
      ...events.current,
      {
        seq: ++seq.current,
        t_ms: Math.max(0, Math.round(performance.now() - (shown.current ?? performance.now()))),
        pointer: pointer.current,
        ...event,
      },
    ].slice(-MAX_EVENTS);
  };
  const emit = (made: CubesResponse) => {
    adopted(made);
    onChange?.(made);
  };
  const commit = (next: number[][], logged: Omit<CubeEvent, "seq" | "t_ms" | "pointer">[], remember = true) => {
    // One move is one step of Undo, though it is logged as a take and a put.
    if (remember) history.current.push({ grid: current.current, entries: logged.length });
    current.current = next;
    logged.forEach(log);
    setHeights(next);
    emit({ heights: next, total: next.flat().reduce((a, b) => a + b, 0), events: events.current });
  };
  const change = (grid: number[][], r: number, c: number, by: number) =>
    grid.map((row, i) => (i === r ? row.map((h, j) => (j === c ? h + by : h)) : row));
  const add = (r: number, c: number) => {
    if (off || current.current[r]![c]! >= TALL) return;
    commit(change(current.current, r, c, 1), [{ action: "drop", target: { cell: [r, c] } }]);
  };
  const take = (r: number, c: number) => {
    if (off || current.current[r]![c]! <= 0) return;
    commit(change(current.current, r, c, -1), [{ action: "remove", target: { cell: [r, c] } }]);
  };
  const cell = (id: string) => id.slice(5).split("-").map(Number) as [number, number];
  const pp = usePickPlace({
    locked: off,
    accepts: (source, target) => {
      if (!target.startsWith("cell:")) return false;
      const [r, c] = cell(target);
      return source !== target && current.current[r]![c]! < TALL;
    },
    onDrop: (source, target) => {
      const [r, c] = cell(target);
      if (source === "cube") return add(r, c);
      const [a, b] = cell(source);
      if (current.current[a]![b]! <= 0) return;
      // Two entries, as `replay_cubes` reads the log (the take, then the put), and one step of Undo.
      commit(change(change(current.current, a, b, -1), r, c, 1), [
        { action: "remove", target: { cell: [a, b] } },
        { action: "drop", target: { cell: [r, c] } },
      ]);
    },
    onMiss: (source) => {
      if (source !== "cube") take(...cell(source));
    },
  });

  return (
    <section
      aria-label={label}
      className={cn("grid min-w-0 justify-items-center gap-4", className)}
      onClickCapture={palm.onClickCapture}
      onPointerDownCapture={(e) => {
        if (palm.onPointerDownCapture(e)) return;
        pointer.current = e.pointerType === "pen" || e.pointerType === "touch" ? e.pointerType : "mouse";
      }}
      onKeyDownCapture={() => (pointer.current = "key")}
    >
      {stimulus.picture && (
        <figure className="grid w-full justify-items-center">
          <figcaption className="type-label">{counting ? "How many cubes?" : "Build this"}</figcaption>
          <Solid picture={stimulus.picture} label="A solid made of cubes" />
        </figure>
      )}
      {stimulus.top_view && (
        <table aria-label="Seen from above" className="border-collapse type-title tabular-nums">
          <caption className="type-label">Seen from above</caption>
          <tbody>
            {stimulus.top_view.map((row, r) => (
              <tr key={r}>
                {row.map((h, c) => (
                  <td key={c} className="size-12 border border-foreground text-center">
                    {h || ""}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {stimulus.total !== undefined && <p className="type-heading">Build a shape with {stimulus.total} cubes.</p>}
      {counting ? (
        <DigitBox
          label="Number of cubes"
          value={total}
          disabled={off}
          onValue={(n) => {
            setTotal(n);
            emit(n === null ? {} : { total: n });
          }}
        />
      ) : (
        <div className="grid w-full max-w-xl justify-items-center gap-3 sm:grid-cols-2">
          <div
            role="group"
            aria-label="Building mat, back row first"
            className="grid gap-1"
            style={{ gridTemplateColumns: `repeat(${cols}, 3.5rem)` }}
          >
            {heights.map((row, r) =>
              row.map((h, c) => {
                const id = `cell:${r}-${c}`;
                const t = pp.target(id);
                return (
                  <span
                    key={id}
                    className="touch-none"
                    onPointerDownCapture={(e) => {
                      long.current = false;
                      if (off || h === 0 || e.button > 0 || e.isPrimary === false) return;
                      pp.source(id).onPointerDown(e);
                      const { clientX: x, clientY: y } = e;
                      clearTimeout(held.current);
                      held.current = setTimeout(() => {
                        if (pp.dragged()) return;
                        long.current = true;
                        take(r, c);
                      }, HOLD_MS);
                      const moved = (ev: PointerEvent) => {
                        if (Math.hypot(ev.clientX - x, ev.clientY - y) > 8) clearTimeout(held.current);
                      };
                      const up = () => {
                        clearTimeout(held.current);
                        window.removeEventListener("pointermove", moved);
                        window.removeEventListener("pointerup", up);
                        window.removeEventListener("pointercancel", up);
                      };
                      window.addEventListener("pointermove", moved);
                      window.addEventListener("pointerup", up);
                      window.addEventListener("pointercancel", up);
                    }}
                  >
                    <AriaButton
                      ref={t.ref}
                      data-cell={`${r}-${c}`}
                      data-over={t["data-over"]}
                      isDisabled={off}
                      aria-label={`Row ${r + 1}, column ${c + 1}, ${h} ${h === 1 ? "cube" : "cubes"}`}
                      onKeyDown={(e) => {
                        if (e.key === "Delete" || e.key === "Backspace") take(r, c);
                        else e.continuePropagation();
                      }}
                      onClick={() => {
                        if (long.current || pp.dragged()) return;
                        if (pp.held === "cube") return add(r, c);
                        if (removing) take(r, c);
                        else add(r, c);
                      }}
                      className="press flex size-14 cursor-pointer items-center justify-center rounded-control border border-border bg-card type-title tabular-nums data-[over]:ring-4 data-[over]:ring-primary disabled:cursor-default"
                    >
                      {h || ""}
                    </AriaButton>
                  </span>
                );
              }),
            )}
          </div>
          <Solid picture={cubePicture(heights)} label="What you have built" />
        </div>
      )}
      {!counting && (
        <div className="flex flex-wrap justify-center gap-2">
          <span className="touch-none" onPointerDownCapture={pp.source("cube").onPointerDown}>
            <Button
              size="lg"
              variant={removing ? "outline" : "secondary"}
              aria-pressed={!removing}
              disabled={off}
              onPress={() => setRemoving(false)}
            >
              <Box aria-hidden />
              Cube
            </Button>
          </span>
          <Button
            size="lg"
            variant={removing ? "secondary" : "outline"}
            aria-pressed={removing}
            disabled={off}
            onPress={() => {
              pp.hold(null);
              setRemoving(true);
            }}
          >
            <Eraser aria-hidden />
            Remove
          </Button>
          <Button
            disabled={off}
            onPress={() => {
              const was = history.current.pop();
              if (was)
                commit(
                  was.grid,
                  Array.from({ length: was.entries }, () => ({ action: "undo" as const })),
                  false,
                );
            }}
          >
            <Undo2 aria-hidden />
            Undo
          </Button>
          <Button
            disabled={off || heights.flat().every((h) => !h)}
            onPress={() => commit(empty(), [{ action: "reset" }])}
          >
            <RotateCcw aria-hidden />
            Start again
          </Button>
        </div>
      )}
      {verdict && <p role="status">{verdictSentence(verdict)}</p>}
      {onSubmit && (
        <Button
          variant="default"
          size="lg"
          disabled={off || (counting ? total === null : heights.flat().every((h) => !h))}
          onPress={() => {
            if (counting) return onSubmit({ total: total! });
            log({ action: "check" });
            onSubmit({
              heights: current.current,
              total: current.current.flat().reduce((a, b) => a + b, 0),
              events: events.current,
            });
          }}
        >
          <Check aria-hidden />
          Check
        </Button>
      )}
      <DragGhost drag={pp.drag}>{() => <Box aria-hidden className="size-8" />}</DragGhost>
    </section>
  );
}

/** Unit cubes to build with or count. */
export function CubeBuildBoard(props: CubeBuildBoardProps) {
  return <Question key={JSON.stringify(props.stimulus)} {...props} />;
}
