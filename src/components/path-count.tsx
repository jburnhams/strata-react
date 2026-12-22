import { Check, Flag } from "lucide-react";
import * as React from "react";
import { Button as AriaButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { verdictSentence } from "../lib/verdict";
import { Button } from "./button";
import type { ExerciseVerdict } from "./exercise-board";
import { SayAgain } from "./say-again";
import { useAdopt, useDraft } from "./use-draft";

// Routes on a map (`strata.maths.path_count@1`): tap or trace roads, choose a route or a place, count. It reports node
// ids and choices and never judges; lengths and counts are not in the stimulus. Considered first: `RouteBoard` moves a
// token between named spots along straight paths and judges the route itself; `GridWorld` runs a robot over squares.
// Neither draws weighted nodes, bent roads, several drawn routes or a finger trace. Shaped that way because:
// - Every junction is a real button (48 px), so tapping adjacent ones in turn, or Tab and Enter, does what a drag does.
// - A drag joins a junction only within `SNAP_RADIUS` px of it and next to the last one, so a wobbly finger along a
//   road gives that road's junctions only; dragging back takes the last one away (`snapTrace`, pure and tested).
// - A junction not next to the last, or already on the route, is ignored and said so, never an error.
// - For "find every way", a finished route is kept and a fresh blank map appears: no count of grids gives the answer away.

/** A junction of the map, at a spot from 0 to 1 across and down. */
export type PathNode = { id: string; x: number; y: number; value?: number; crossing?: boolean; label?: string };
/** A road between two junctions, maybe bent through `points`. */
export type PathEdge = { a: string; b: string; points?: readonly (readonly [number, number])[]; directed?: boolean };

/** `strata.maths.path_count@1` stimulus payload. */
export type PathCountStimulus = {
  kind: "path_count";
  task: "extreme" | "compare" | "reach" | "crossings" | "rank" | "all-routes" | "sum-route";
  prompt: string;
  monotone: boolean;
  trace: boolean;
  nodes: readonly PathNode[];
  edges: readonly PathEdge[];
  starts: readonly string[];
  goals: readonly string[];
  routes: readonly { id: string; path: readonly string[] }[];
  target_sum?: number;
};

/** `strata.maths.path_count@1` response: the fields a task uses. */
export type PathCountResponse = {
  choice?: string[];
  reach?: Record<string, boolean>;
  count?: number | null;
  paths?: string[][];
  total?: number | null;
};

/** How near, in px, a dragging finger must be to a junction to join it. */
export const SNAP_RADIUS = 24;
const MAX_ROUTES = 24;

/** The part of a path map that says which junctions join. */
export type PathRoads = Pick<PathCountStimulus, "nodes" | "edges" | "monotone">;

/** Whether a road goes from `from` to `to` (one-way roads, and only right or up on a monotone map). */
export function pathJoined(map: PathRoads, from: string, to: string): boolean {
  const at = (id: string) => map.nodes.find((n) => n.id === id);
  const a = at(from);
  const b = at(to);
  if (!a || !b) return false;
  if (map.monotone && !(b.x >= a.x - 1e-9 && b.y <= a.y + 1e-9)) return false;
  return map.edges.some((e) => (e.a === from && e.b === to) || (!e.directed && e.a === to && e.b === from));
}

/** The route after touching `node`: back one if it is the last but one, on if it is next, else unchanged. */
export function traceStep(map: PathRoads, path: readonly string[], node: string): string[] {
  if (path.length === 0) return [node];
  const last = path[path.length - 1]!;
  if (node === last) return [...path];
  if (path.length > 1 && node === path[path.length - 2]) return path.slice(0, -1);
  if (path.includes(node) || !pathJoined(map, last, node)) return [...path];
  return [...path, node];
}

/** The junctions a dragged line passes, in pixels on a map `width` by `height`, starting from `path`. */
export function snapTrace(
  map: PathRoads,
  points: readonly (readonly [number, number])[],
  width: number,
  height: number,
  path: readonly string[] = [],
  radius = SNAP_RADIUS,
): string[] {
  let route = [...path];
  for (const [px, py] of points) {
    let near: PathNode | undefined;
    let best = radius;
    for (const n of map.nodes) {
      const d = Math.hypot(n.x * width - px, n.y * height - py);
      if (d <= best) {
        best = d;
        near = n;
      }
    }
    if (near) route = traceStep(map, route, near.id);
  }
  return route;
}

/** Props of `PathMap`. */
export type PathMapProps = {
  map: Pick<PathCountStimulus, "nodes" | "edges" | "monotone" | "starts" | "goals" | "routes">;
  /** The route drawn so far. */
  path?: readonly string[];
  /** Called with the new route. Omit for a picture. */
  onPath?: (next: string[]) => void;
  label: string;
  className?: string;
};

function points(map: PathMapProps["map"], a: string, b: string): [number, number][] {
  const at = new Map(map.nodes.map((n) => [n.id, n]));
  const edge = map.edges.find((e) => (e.a === a && e.b === b) || (e.a === b && e.b === a));
  const bends = [...(edge?.points ?? [])];
  if (edge && edge.a !== a) bends.reverse();
  return [[at.get(a)!.x, at.get(a)!.y], ...bends.map((p) => [...p] as [number, number]), [at.get(b)!.x, at.get(b)!.y]];
}

function line(map: PathMapProps["map"], path: readonly string[]): string {
  return path
    .slice(1)
    .flatMap((b, i) => points(map, path[i]!, b))
    .map(([x, y]) => `${x * 100},${y * 100}`)
    .join(" ");
}

const ROUTE_TONES = ["stroke-tag-5", "stroke-tag-0", "stroke-tag-3", "stroke-tag-6", "stroke-tag-1", "stroke-tag-4"];

/** A map of junctions and roads that can be traced by dragging or by tapping the next junction. */
export function PathMap({ map, path = [], onPath, label, className }: PathMapProps) {
  const [refused, setRefused] = React.useState<string | null>(null);
  const dragging = React.useRef<string[] | null>(null);
  const moved = React.useRef(false);
  const name = (n: PathNode, i: number) =>
    [
      n.label ?? `junction ${i + 1}`,
      n.value !== undefined ? `number ${n.value}` : "",
      n.crossing ? "crossing" : "",
      map.starts.includes(n.id) ? "start" : "",
      map.goals.includes(n.id) ? "flag" : "",
    ]
      .filter(Boolean)
      .join(", ");
  const tap = (id: string) => {
    if (!onPath) return;
    if (path.length && path[path.length - 1] === id) {
      setRefused(null);
      onPath(path.slice(0, -1));
      return;
    }
    const next = traceStep(map, path, id);
    setRefused(next.length === path.length && next.every((v, i) => v === path[i]) ? id : null);
    onPath(next);
  };
  const follow = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!onPath || dragging.current === null) return;
    const box = e.currentTarget.getBoundingClientRect();
    const next = snapTrace(map, [[e.clientX - box.left, e.clientY - box.top]], box.width, box.height, dragging.current);
    if (next.join() !== dragging.current.join()) {
      dragging.current = next;
      moved.current = true;
      onPath(next);
    }
  };
  return (
    <div
      role="group"
      aria-label={label}
      className={cn("relative aspect-square w-full max-w-sm touch-none", className)}
      onPointerDown={(e) => {
        if (e.isPrimary === false) return; // a palm beside the pen is not a second trace
        dragging.current = [...path];
        moved.current = false;
      }}
      onPointerMove={follow}
      onPointerUp={() => (dragging.current = null)}
      onPointerCancel={() => (dragging.current = null)}
    >
      <svg aria-hidden viewBox="0 0 100 100" className="absolute inset-0 size-full overflow-visible">
        {map.edges.map((e, i) => (
          <polyline
            key={i}
            points={points(map, e.a, e.b)
              .map(([x, y]) => `${x * 100},${y * 100}`)
              .join(" ")}
            fill="none"
            className="stroke-border"
            strokeWidth={4}
            strokeLinecap="round"
          />
        ))}
        {map.routes.map((r, i) => (
          <polyline
            key={r.id}
            data-route={r.id}
            points={line(map, r.path)}
            fill="none"
            className={ROUTE_TONES[i % ROUTE_TONES.length]}
            strokeWidth={2.5}
            strokeDasharray={i === 0 ? undefined : `${i * 2 + 2} 2`}
          />
        ))}
        {path.length > 1 && (
          <polyline
            data-trail
            points={line(map, path)}
            fill="none"
            className="stroke-primary"
            strokeWidth={3}
            strokeLinecap="round"
          />
        )}
      </svg>
      {map.routes.map((r, i) => {
        // Named half way along the first edge no other route takes: at a junction the label hides under the dot.
        const edges = r.path.slice(1).map((to, k) => [r.path[k]!, to] as const);
        const [from, to] =
          edges.find(([a, b]) =>
            map.routes.every((o) => o === r || !o.path.some((n, k) => n === a && o.path[k + 1] === b)),
          ) ?? edges[0]!;
        const line = points(map, from, to);
        const [ax, ay] = line[Math.floor((line.length - 1) / 2)]!;
        const [bx, by] = line[Math.ceil(line.length / 2)]!;
        const [x, y] = [(ax + bx) / 2, (ay + by) / 2];
        return (
          <span
            key={r.id}
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2 rounded-pill border border-border bg-card px-2 type-caption"
            style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
          >
            {i + 1}
          </span>
        );
      })}
      {map.nodes.map((n, i) => {
        const on = path.includes(n.id);
        const body = (
          <>
            {map.goals.includes(n.id) && <Flag aria-hidden className="size-4" />}
            {map.starts.includes(n.id) && (
              <span aria-hidden className="type-caption">
                start
              </span>
            )}
            {n.label && (
              <span aria-hidden className="type-caption">
                {n.label}
              </span>
            )}
            {n.value !== undefined && (
              <span aria-hidden className="type-heading tabular-nums">
                {n.value}
              </span>
            )}
            {n.crossing && (
              <span aria-hidden className="type-heading">
                +
              </span>
            )}
          </>
        );
        const cls = cn(
          "absolute flex size-12 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-pill border-2 border-border bg-card leading-none",
          on && "border-primary bg-info-subtle",
          refused === n.id && "border-danger",
        );
        const style = { left: `${n.x * 100}%`, top: `${n.y * 100}%` };
        return onPath ? (
          <AriaButton
            key={n.id}
            data-node={n.id}
            aria-label={name(n, i)}
            aria-pressed={on}
            onClick={() => {
              if (moved.current) {
                moved.current = false;
                return;
              }
              tap(n.id);
            }}
            className={cn(cls, "press cursor-pointer")}
            style={style}
          >
            {body}
          </AriaButton>
        ) : (
          <span key={n.id} data-node={n.id} role="img" aria-label={name(n, i)} className={cls} style={style}>
            {body}
          </span>
        );
      })}
      <p role="status" className="sr-only">
        {refused ? "You cannot go there from here." : ""}
      </p>
    </div>
  );
}

/** Props of `PathCountBoard`. */
export type PathCountBoardProps = {
  stimulus: PathCountStimulus;
  value?: PathCountResponse;
  onChange?: (next: PathCountResponse) => void;
  onSubmit?: (response: PathCountResponse) => void;
  verdict?: ExerciseVerdict | null;
  disabled?: boolean;
  label?: string;
  className?: string;
};

const CHIP =
  "press min-h-(--control-h-touch) min-w-(--control-h-touch) cursor-pointer rounded-control border border-border bg-card px-3 type-label disabled:cursor-default";
const ON = "border-2 border-primary bg-info-subtle";

function Stepper({
  value,
  onValue,
  label,
  disabled,
}: {
  value: number | null | undefined;
  onValue: (n: number) => void;
  label: string;
  disabled: boolean;
}) {
  const n = value ?? 0;
  return (
    <div role="group" aria-label={label} className="flex items-center gap-2">
      <span className="type-label">{label}</span>
      <AriaButton
        className={CHIP}
        aria-label={`One fewer ${label}`}
        // With nothing chosen yet, "−" says nought.
        isDisabled={disabled || (value !== null && value !== undefined && n <= 0)}
        onClick={() => onValue(value === null || value === undefined ? 0 : n - 1)}
      >
        −
      </AriaButton>
      <output aria-label={`${label} answer`} className="min-w-10 text-center type-title tabular-nums">
        {value ?? "?"}
      </output>
      <AriaButton
        className={CHIP}
        aria-label={`One more ${label}`}
        isDisabled={disabled || n >= 99}
        onClick={() => onValue(n + 1)}
      >
        +
      </AriaButton>
    </div>
  );
}

function Question({
  stimulus,
  value,
  onChange,
  onSubmit,
  verdict,
  disabled = false,
  label = "Route question",
  className,
}: PathCountBoardProps) {
  // For one-route tasks the saved path is what is drawn on the map; kept routes are listed, not drawn.
  const drawnIn = (r: PathCountResponse | undefined) =>
    stimulus.task === "all-routes" ? [] : [...(r?.paths?.[0] ?? [])];
  const [drawing, setDrawing] = React.useState<string[]>(() => drawnIn(value));
  const adopted = useAdopt(value, (next) => setDrawing(drawnIn(next)));
  const [answer, setAnswer] = useDraft<PathCountResponse>(
    value,
    () => ({}),
    (next) => {
      adopted(next);
      onChange?.(next);
    },
  );
  const [note, setNote] = React.useState("");
  const off = disabled || !!verdict;
  const { task } = stimulus;
  const nodeName = (id: string) => {
    const i = stimulus.nodes.findIndex((n) => n.id === id);
    return stimulus.nodes[i]?.label ?? `junction ${i + 1}`;
  };
  const tracing = task === "sum-route" || task === "all-routes" || task === "crossings" || stimulus.trace;
  const finished = (route: string[]) =>
    route.length > 1 && stimulus.starts.includes(route[0]!) && stimulus.goals.includes(route.at(-1)!);
  const kept = answer.paths ?? [];
  const onPath = (next: string[]) => {
    if (next.length === 1 && !stimulus.starts.includes(next[0]!)) {
      setNote("Begin at the start.");
      return;
    }
    setNote("");
    if (task === "all-routes") {
      if (finished(next)) {
        if (kept.some((k) => k.join() === next.join())) setNote("You drew that one already.");
        else if (kept.length < MAX_ROUTES) setAnswer({ ...answer, paths: [...kept, next] });
        setDrawing([]);
      } else setDrawing(next);
      return;
    }
    setDrawing(next);
    if (task === "sum-route" || stimulus.trace || task === "crossings")
      setAnswer({ ...answer, paths: next.length > 1 ? [next] : [] });
  };
  const sum = drawing.reduce((t, id) => t + (stimulus.nodes.find((n) => n.id === id)?.value ?? 0), 0);
  const complete =
    task === "extreme" || task === "rank" || task === "compare"
      ? (answer.choice?.length ?? 0) > 0
      : task === "reach"
        ? stimulus.starts.every((s) => answer.reach?.[s] !== undefined)
        : task === "crossings"
          ? answer.count !== undefined && answer.count !== null
          : task === "sum-route"
            ? finished(drawing)
            : kept.length > 0 && answer.total !== undefined && answer.total !== null;
  const choices =
    task === "rank"
      ? stimulus.goals.map((g) => ({ id: g, text: nodeName(g) }))
      : stimulus.routes.map((r, i) => ({ id: r.id, text: `Route ${i + 1}` }));
  const chosen = answer.choice ?? [];
  const same = task === "compare" && chosen.length === stimulus.routes.length;

  return (
    <section aria-label={label} className={cn("grid min-w-0 justify-items-center gap-4", className)}>
      <div className="flex items-center gap-2">
        <p className="type-heading">{stimulus.prompt}</p>
        <SayAgain text={stimulus.prompt} />
      </div>
      <PathMap map={stimulus} label="Map" path={drawing} onPath={tracing && !off ? onPath : undefined} />
      {tracing && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          {task === "sum-route" && (
            <p role="status" className="type-title tabular-nums">
              Total so far: {sum}
            </p>
          )}
          <AriaButton
            className={CHIP}
            isDisabled={off || drawing.length === 0}
            onClick={() => onPath(drawing.slice(0, -1))}
          >
            Undo
          </AriaButton>
          <AriaButton className={CHIP} isDisabled={off || drawing.length === 0} onClick={() => onPath([])}>
            Clear
          </AriaButton>
        </div>
      )}
      <p role="status" className="type-caption">
        {note}
      </p>
      {(task === "extreme" || task === "rank" || task === "compare") && (
        <div role="group" aria-label="Answer" className="flex flex-wrap justify-center gap-2">
          {choices.map((c) => (
            <AriaButton
              key={c.id}
              aria-pressed={!same && chosen.includes(c.id)}
              isDisabled={off}
              onClick={() => setAnswer({ ...answer, choice: [c.id] })}
              className={cn(CHIP, !same && chosen.includes(c.id) && ON)}
            >
              {c.text}
            </AriaButton>
          ))}
          {task === "compare" && (
            <AriaButton
              aria-pressed={same}
              isDisabled={off}
              onClick={() => setAnswer({ ...answer, choice: stimulus.routes.map((r) => r.id) })}
              className={cn(CHIP, same && ON)}
            >
              They are the same
            </AriaButton>
          )}
        </div>
      )}
      {task === "reach" &&
        stimulus.starts.map((s) => (
          <div key={s} role="group" aria-label={nodeName(s)} className="flex items-center gap-2">
            <span className="type-label">{nodeName(s)}</span>
            {([true, false] as const).map((can) => (
              <AriaButton
                key={String(can)}
                aria-pressed={answer.reach?.[s] === can}
                isDisabled={off}
                onClick={() => setAnswer({ ...answer, reach: { ...answer.reach, [s]: can } })}
                className={cn(CHIP, answer.reach?.[s] === can && ON)}
              >
                {can ? "Can" : "Cannot"}
              </AriaButton>
            ))}
          </div>
        ))}
      {task === "crossings" && (
        <Stepper
          label="Crossings"
          value={answer.count}
          disabled={off}
          onValue={(count) => setAnswer({ ...answer, count })}
        />
      )}
      {task === "all-routes" && (
        <>
          <ul aria-label="Your ways" className="flex flex-wrap justify-center gap-2">
            {kept.map((route, i) => (
              <li key={route.join()} className="grid justify-items-center gap-1">
                <PathMap
                  map={{ ...stimulus, routes: [] }}
                  path={route}
                  label={`Way ${i + 1}`}
                  className="pointer-events-none w-32 [&_[data-node]]:size-3 [&_[data-node]>*]:hidden"
                />
                <AriaButton
                  className={CHIP}
                  isDisabled={off}
                  onClick={() => setAnswer({ ...answer, paths: kept.filter((_, k) => k !== i) })}
                >
                  Remove way {i + 1}
                </AriaButton>
              </li>
            ))}
          </ul>
          <Stepper
            label="Total ways"
            value={answer.total}
            disabled={off}
            onValue={(total) => setAnswer({ ...answer, total })}
          />
        </>
      )}
      {verdict && <p role="status">{verdictSentence(verdict)}</p>}
      {onSubmit && (
        <Button variant="default" size="lg" disabled={off || !complete} onPress={() => onSubmit(answer)}>
          <Check aria-hidden />
          Check
        </Button>
      )}
    </section>
  );
}

/** A route question on a map: trace, choose, or count. */
export function PathCountBoard(props: PathCountBoardProps) {
  // Keyed by the question: the draft and what is picked up must not carry into the next one.
  return <Question key={JSON.stringify(props.stimulus)} {...props} />;
}
