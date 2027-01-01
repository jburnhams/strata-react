import { BoardPrompt } from "./board-prompt";
import { Check, Flag } from "lucide-react";
import { penIsDown } from "./use-pick-place";
import * as React from "react";
import { Button as AriaButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { isFinal, verdictSentence } from "../lib/verdict";
import { Button } from "./button";
import type { ExerciseVerdict } from "./exercise-board";
import { RoadMap, type RoadMapScenery } from "./road-map";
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
// - For "find every way", a finished route is kept and a fresh blank map appears. The blank copies shown are the
//   question's `grids` (a fixed number for made-up questions), never the number of routes.
// - While a pen is in use a finger is a resting palm. Each action is reported in the shared pointer event record
//   (`onEvent`); the finger's raw line is not kept.
// - "Where does each one come out?" (`exits`) gives each start a colour and a route of its own; touching a start takes
//   up its route, and reaching a way out fills that start's choice, which can be changed. "Different ways" (`sum-route`
//   with `min_routes`) keeps finished routes like "every way", without a total.
// - Page art (`background`) lies under the map; with `draw_roads: false` its paths are the roads, and the map's own are
//   not drawn though they still steer the trace.
// - Where a place has a `picture` and the question is to choose (`extreme`, `compare`, `reach`), it is drawn as a real
//   map (`RoadMap`): a road is pressed, and for "can you get there?" the place you would set off from. One road is the
//   whole answer, so the press gives it and there is no Check, as with any one of a few pictures to tap.
// - Once marked, the learner's route is walked junction by junction, counting aloud what the question counts, and
//   the drawn routes are pulled straight side by side so their lengths can be seen.

/** A junction of the map, at a spot from 0 to 1 across and down. */
export type PathNode = {
  id: string;
  x: number;
  y: number;
  value?: number;
  crossing?: boolean;
  label?: string;
  picture?: string;
};
/** A road between two junctions, maybe bent through `points`. */
export type PathEdge = { a: string; b: string; points?: readonly (readonly [number, number])[]; directed?: boolean };

/** `strata.maths.path_count@1` stimulus payload. */
export type PathCountStimulus = {
  kind: "path_count";
  task: "extreme" | "compare" | "reach" | "crossings" | "rank" | "all-routes" | "sum-route" | "exits";
  prompt: string;
  monotone: boolean;
  trace: boolean;
  nodes: readonly PathNode[];
  edges: readonly PathEdge[];
  starts: readonly string[];
  goals: readonly string[];
  routes: readonly { id: string; path: readonly string[] }[];
  target_sum?: number;
  /** How many small empty maps to offer for "find every way". */
  grids?: number;
  /** `sum-route`: how many different ways are asked for, when more than one. */
  min_routes?: number;
  /** The app's `art` id of page art to draw under the map. */
  background?: string;
  draw_roads?: boolean;
  /** Pictures to look at round the roads, where a place has its own `picture` (`RoadMap`). */
  scenery?: readonly RoadMapScenery[];
  /** One per route or start, for the learner's lines. */
  colours?: readonly string[];
};

/** One action on a path map, in the shared pointer event record of the manipulatives spec. */
export type PathCountEvent = {
  seq: number;
  t_ms: number;
  pointer: "touch" | "pen" | "mouse" | "key";
  action: "visit" | "back" | "select" | "input" | "clear" | "check";
  target?: { node?: string; grid?: number };
  item?: string;
};

/** `strata.maths.path_count@1` response: the fields a task uses. */
export type PathCountResponse = {
  choice?: string[];
  reach?: Record<string, boolean>;
  count?: number | null;
  paths?: string[][];
  total?: number | null;
  /** `exits`: the way out chosen for each start. */
  exits?: Record<string, string>;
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
  map: Pick<
    PathCountStimulus,
    "nodes" | "edges" | "monotone" | "starts" | "goals" | "routes" | "background" | "draw_roads"
  >;
  /** The app's picture for the map's `background`. */
  art?: (id: string) => string | undefined;
  /** The colour of the route being drawn. */
  tone?: string;
  /** Other routes to keep on the map, each in its colour. */
  trails?: readonly { path: readonly string[]; tone: string }[];
  /** A finger came down on a start: the route to carry on from there (`exits`, one route per start). */
  onGrab?: (start: string) => readonly string[] | undefined;
  /** The route drawn so far. */
  path?: readonly string[];
  /** What a tap or a drag adds to, when `path` shows something else (a route being walked as feedback). */
  editing?: readonly string[];
  /** Called with the new route. Omit for a picture. */
  onPath?: (next: string[], pointer: PathCountEvent["pointer"]) => void;
  /** Called with a drawn route, or a flag, as it is pressed: the line itself is the answer, not a button about it. */
  onChoose?: (id: string) => void;
  /** The routes and flags chosen. */
  chosen?: readonly string[];
  /** Which can be chosen: the drawn routes, or the flags. */
  choosing?: "routes" | "goals";
  /** Walk the drawn route again, junction by junction, with these counts at each step. */
  walk?: readonly (string | number | null)[];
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

/** A route's points, each place once. */
const routePoints = (map: PathMapProps["map"], path: readonly string[]) =>
  path.slice(1).flatMap((b, i) => points(map, path[i]!, b).slice(i ? 1 : 0));

function line(map: PathMapProps["map"], path: readonly string[]): string {
  return path
    .slice(1)
    .flatMap((b, i) => points(map, path[i]!, b))
    .map(([x, y]) => `${x * 100},${y * 100}`)
    .join(" ");
}

// A colour named by the question to its tag role.
const COLOUR_TONES: Record<string, string> = {
  red: "stroke-tag-0",
  orange: "stroke-tag-1",
  yellow: "stroke-tag-2",
  green: "stroke-tag-3",
  blue: "stroke-tag-5",
  purple: "stroke-tag-6",
  pink: "stroke-tag-7",
};

const ROUTE_TONES = ["stroke-tag-5", "stroke-tag-0", "stroke-tag-3", "stroke-tag-6", "stroke-tag-1", "stroke-tag-7"];
/** A drawn route is called by its colour: a number on a line was read as its length (Flashtap's owner, 2027-01-01). */
const ROUTE_NAMES = ["blue", "red", "green", "purple", "orange", "pink"];
const routeName = (i: number) =>
  `${ROUTE_NAMES[i % ROUTE_NAMES.length]} way${i < ROUTE_NAMES.length ? "" : `, ${i + 1}`}`;

/** A map of junctions and roads that can be traced by dragging or by tapping the next junction. */
export function PathMap({
  map,
  path: seen = [],
  editing,
  onPath,
  walk,
  label,
  className,
  art,
  tone,
  trails = [],
  onGrab,
  onChoose,
  chosen = [],
  choosing,
}: PathMapProps) {
  const [refused, setRefused] = React.useState<string | null>(null);
  const [shaking, setShaking] = React.useState<string | null>(null);
  const pen = React.useRef(-Infinity);
  const pointer = React.useRef<PathCountEvent["pointer"]>("mouse");
  const refuse = (id: string | null) => {
    setRefused(id);
    if (id) setShaking(id);
  };
  const dragging = React.useRef<string[] | null>(null);
  // The start this press picked up: its own click must not then take it off again.
  const grabbed = React.useRef<string | null>(null);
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
  const path = editing ?? seen;
  const tap = (id: string, by: PathCountEvent["pointer"]) => {
    if (!onPath) return;
    if (path.length && path[path.length - 1] === id) {
      refuse(null);
      onPath(path.slice(0, -1), by);
      return;
    }
    const next = traceStep(map, path, id);
    const same = next.length === path.length && next.every((v, i) => v === path[i]);
    refuse(same ? id : null);
    onPath(next, by);
  };
  const follow = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!onPath || dragging.current === null) return;
    const box = e.currentTarget.getBoundingClientRect();
    const point = [e.clientX - box.left, e.clientY - box.top] as const;
    let next = snapTrace(map, [point], box.width, box.height, dragging.current);
    // A trace begins at a start: a finger landing elsewhere first draws nothing.
    if (!dragging.current.length && map.starts.length && next.length && !map.starts.includes(next[0]!)) next = [];
    if (next.join() !== dragging.current.join()) {
      dragging.current = next;
      moved.current = true;
      refuse(null);
      onPath(next, pointer.current);
    } else if (dragging.current.length) {
      const near = map.nodes.find(
        (n) => Math.hypot(n.x * box.width - point[0], n.y * box.height - point[1]) <= SNAP_RADIUS,
      );
      if (near && !dragging.current.includes(near.id)) refuse(near.id);
    }
  };
  return (
    <div
      role="group"
      aria-label={label}
      className={cn("relative aspect-square w-full max-w-sm touch-none", className)}
      onPointerDownCapture={(e) => {
        if (e.pointerType === "pen") pen.current = e.timeStamp;
        // A palm is refused while the pen is down, however long the line, and for a moment after it lifts.
        else if (e.pointerType === "touch" && (penIsDown() || e.timeStamp - pen.current < 2000)) return;
        if (e.isPrimary === false) return; // a palm beside the pen is not a second trace
        pointer.current = e.pointerType === "pen" || e.pointerType === "touch" ? e.pointerType : "mouse";
        const box = e.currentTarget.getBoundingClientRect();
        const start = map.starts.find((id) => {
          const n = map.nodes.find((x) => x.id === id)!;
          return (
            Math.hypot(n.x * box.width + box.left - e.clientX, n.y * box.height + box.top - e.clientY) <= SNAP_RADIUS
          );
        });
        const taken = start ? onGrab?.(start) : undefined;
        grabbed.current = taken ? start! : null;
        dragging.current = [...(taken ?? path)];
        moved.current = false;
      }}
      onPointerMoveCapture={follow}
      onPointerUpCapture={() => (dragging.current = null)}
      onPointerCancelCapture={() => (dragging.current = null)}
    >
      <svg aria-hidden viewBox="0 0 100 100" className="absolute inset-0 size-full overflow-visible">
        {map.background && art?.(map.background) && (
          <image data-background href={art(map.background)} width={100} height={100} preserveAspectRatio="none" />
        )}
        {(map.draw_roads === false && map.background && art?.(map.background) ? [] : map.edges).map((e, i) => (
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
            strokeWidth={chosen.includes(r.id) ? 5 : 2.5}
            strokeDasharray={i === 0 ? undefined : `${i * 2 + 2} 2`}
          />
        ))}
        {trails.map((t, i) =>
          t.path.length > 1 ? (
            <polyline
              key={i}
              data-other-trail
              points={line(map, t.path)}
              fill="none"
              className={t.tone}
              strokeWidth={2.5}
              strokeLinecap="round"
            />
          ) : null,
        )}
        {seen.length > 1 && (
          <polyline
            data-trail
            points={line(map, seen)}
            fill="none"
            className={tone ?? "stroke-primary"}
            strokeWidth={3}
            strokeLinecap="round"
          />
        )}
        {walk && seen.length > 1 && (
          <polyline
            data-walk
            points={line(map, seen)}
            pathLength={1}
            fill="none"
            className="draw-on stroke-ring"
            style={{ animationDuration: `${(seen.length - 1) * 0.5}s` }}
            strokeWidth={5}
            strokeLinecap="round"
          />
        )}
      </svg>
      {choosing === "routes" && (
        // Wider than the line that is seen, so it is easy to hit; only the line takes the press, not the space round it.
        <svg
          role="group"
          aria-label="Ways"
          viewBox="0 0 100 100"
          className="pointer-events-none absolute inset-0 size-full overflow-visible"
        >
          {map.routes.map((r, i) => (
            <polyline
              key={r.id}
              role="button"
              tabIndex={onChoose ? 0 : -1}
              aria-label={routeName(i)}
              aria-pressed={chosen.includes(r.id)}
              aria-disabled={!onChoose || undefined}
              points={line(map, r.path)}
              fill="none"
              strokeWidth={12}
              strokeLinejoin="round"
              onClick={() => onChoose?.(r.id)}
              onKeyDown={(e) => {
                if (e.key !== "Enter" && e.key !== " ") return;
                e.preventDefault();
                onChoose?.(r.id);
              }}
              style={{ pointerEvents: onChoose ? "stroke" : "none" }}
              className="cursor-pointer stroke-transparent hover:stroke-ring/30 focus-visible:stroke-ring/40"
            />
          ))}
        </svg>
      )}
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
          shaking === n.id && "shake",
        );
        const style = { left: `${n.x * 100}%`, top: `${n.y * 100}%` };
        const flag = choosing === "goals" && map.goals.includes(n.id);
        if (flag)
          return (
            <AriaButton
              key={n.id}
              data-node={n.id}
              aria-label={name(n, i)}
              aria-pressed={chosen.includes(n.id)}
              isDisabled={!onChoose}
              onPress={() => onChoose?.(n.id)}
              className={cn(cls, "press cursor-pointer", chosen.includes(n.id) && "border-primary bg-info-subtle")}
              style={style}
            >
              {body}
            </AriaButton>
          );
        return onPath ? (
          <AriaButton
            key={n.id}
            data-node={n.id}
            aria-label={name(n, i)}
            aria-pressed={on}
            onAnimationEnd={() => setShaking(null)}
            onClick={(e) => {
              const held = grabbed.current === n.id && e.detail !== 0;
              grabbed.current = null;
              if (moved.current || held) {
                moved.current = false;
                return;
              }
              tap(n.id, e.detail === 0 ? "key" : pointer.current);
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
      {walk?.map((count, i) => {
        const n = map.nodes.find((x) => x.id === path[i]);
        return n && count !== null ? (
          <span
            key={i}
            data-walk-count
            aria-hidden
            style={{ left: `${n.x * 100}%`, top: `${n.y * 100}%`, animationDelay: `${i * 0.5}s` }}
            className="appear pointer-events-none absolute z-20 -translate-y-10 rounded-pill bg-primary px-2 type-label text-primary-foreground tabular-nums"
          >
            {count}
          </span>
        ) : null;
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
  /** Called with each action, for the event log. */
  onEvent?: (event: PathCountEvent) => void;
  /** The app's picture for the map's `background`. */
  art?: (id: string) => string | undefined;
};

/** What the walk counts at each junction: crossings passed, or the running total of the numbers. */
export function walkCounts(
  task: PathCountStimulus["task"],
  nodes: readonly PathNode[],
  path: readonly string[],
): (number | null)[] {
  let total = 0;
  return path.map((id, i) => {
    const n = nodes.find((x) => x.id === id);
    if (task === "sum-route") return (total += n?.value ?? 0);
    if (task === "crossings") return n?.crossing && i > 0 && i < path.length - 1 ? ++total : null;
    return null;
  });
}

/** Each drawn route pulled straight, so lengths can be compared by eye. */
function Strips({ map }: { map: PathCountStimulus }) {
  const lengths = map.routes.map((r) => {
    const points_ = r.path.slice(1).flatMap((b, i) => points(map, r.path[i]!, b));
    return points_.slice(1).reduce((t, p, i) => t + Math.hypot(p[0] - points_[i]![0], p[1] - points_[i]![1]), 0);
  });
  const longest = Math.max(...lengths) || 1;
  return (
    <svg
      role="img"
      aria-label={`The routes pulled straight: ${lengths
        .map(
          (l, i) => `${routeName(i)} ${l === longest ? "longest" : `${Math.round((l / longest) * 100)} parts in 100`}`,
        )
        .join(", ")}`}
      viewBox={`0 0 100 ${lengths.length * 10}`}
      data-strips
      className="w-full max-w-sm"
    >
      {lengths.map((l, i) => (
        <g key={map.routes[i]!.id}>
          <line
            x1={2}
            y1={i * 10 + 5}
            x2={2 + (96 * l) / longest}
            y2={i * 10 + 5}
            pathLength={1}
            strokeWidth={4}
            className={cn("draw-on", ROUTE_TONES[i % ROUTE_TONES.length])}
          />
        </g>
      ))}
    </svg>
  );
}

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
  stimulus: given,
  value,
  onChange,
  onSubmit,
  verdict,
  disabled = false,
  label = "Route question",
  className,
  onEvent,
  art,
}: PathCountBoardProps) {
  // Where a question asks about each start, the starts need names to be matched: they are numbered, and a maze's ways
  // out lettered, unless the map names them.
  const stimulus = React.useMemo(
    () =>
      given.task !== "exits" && given.task !== "reach"
        ? given
        : {
            ...given,
            nodes: given.nodes.map((n) => {
              const s = given.starts.indexOf(n.id);
              const g = given.goals.indexOf(n.id);
              const way = given.task === "exits" && g >= 0 ? String.fromCharCode(65 + g) : undefined;
              const mark = s >= 0 ? String(s + 1) : way;
              return n.label || !mark ? n : { ...n, label: mark };
            }),
          },
    [given],
  );
  // For one-route tasks the saved path is what is drawn on the map; kept routes are listed, not drawn.
  const many = stimulus.task === "all-routes" || (stimulus.task === "sum-route" && (stimulus.min_routes ?? 1) > 1);
  const [walker, setWalker] = React.useState(stimulus.starts[0] ?? "");
  const routeOf = (r: PathCountResponse | undefined, start: string) => [
    ...(r?.paths?.find((p) => p[0] === start) ?? []),
  ];
  const drawnIn = (r: PathCountResponse | undefined) =>
    many ? [] : stimulus.task === "exits" ? routeOf(r, walker) : [...(r?.paths?.[0] ?? [])];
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
  const [drawnSince, setDrawnSince] = React.useState<PathCountBoardProps["verdict"]>(null);
  const off = disabled || isFinal(verdict);
  const { task } = stimulus;
  const seq = React.useRef(0);
  const shown = React.useRef<number | null>(null);
  React.useEffect(() => {
    shown.current ??= performance.now();
  }, []);
  const report = (
    action: PathCountEvent["action"],
    pointer: PathCountEvent["pointer"] = "mouse",
    target?: PathCountEvent["target"],
    item?: string,
  ) =>
    onEvent?.({
      seq: ++seq.current,
      t_ms: Math.max(0, Math.round(performance.now() - (shown.current ?? performance.now()))),
      pointer,
      action,
      ...(target ? { target } : {}),
      ...(item === undefined ? {} : { item }),
    });
  // What the last press was made with, for the log; the map's junctions say their own.
  const via = React.useRef<PathCountEvent["pointer"]>("mouse");
  const nodeName = (id: string) => {
    const i = stimulus.nodes.findIndex((n) => n.id === id);
    const text = stimulus.nodes[i]?.label ?? `junction ${i + 1}`;
    if (stimulus.task !== "exits" || given.nodes[i]?.label) return text;
    return stimulus.starts.includes(id) ? `Start ${text}` : `Way out ${text}`;
  };
  const exiting = task === "exits";
  const tracing = exiting || task === "sum-route" || task === "all-routes" || task === "crossings" || stimulus.trace;
  const toneOf = (i: number) => {
    const named = stimulus.colours?.[i];
    return (named && COLOUR_TONES[named]) || ROUTE_TONES[i % ROUTE_TONES.length]!;
  };
  const grab = (start: string) => {
    setWalker(start);
    const route = routeOf(answer, start);
    const next = route.length ? route : [start];
    setDrawing(next);
    return next;
  };
  const finished = (route: string[]) =>
    route.length > 1 && stimulus.starts.includes(route[0]!) && stimulus.goals.includes(route.at(-1)!);
  const kept = answer.paths ?? [];
  const onPath = (next: string[], pointer: PathCountEvent["pointer"] = "mouse") => {
    if (exiting && next.length === 1 && stimulus.starts.includes(next[0]!) && next[0] !== walker) {
      report("select", pointer, { node: next[0]! });
      grab(next[0]!);
      return;
    }
    if (next.length === 1 && stimulus.starts.length && !stimulus.starts.includes(next[0]!)) {
      setNote("Begin at the start.");
      return;
    }
    setDrawnSince(verdict ?? null);
    const grid = many ? kept.length : 0;
    if (next.length === 0 && drawing.length) report("clear", pointer, { grid });
    else if (next.length < drawing.length) report("back", pointer, { node: drawing[next.length]!, grid });
    else next.slice(drawing.length).forEach((node) => report("visit", pointer, { node, grid }));
    setNote("");
    if (exiting) {
      setDrawing(next);
      const from = next[0] ?? walker;
      const paths = [...kept.filter((p) => p[0] !== from), ...(next.length > 1 ? [next] : [])];
      const end = next.at(-1);
      const out = next.length > 1 && end && stimulus.goals.includes(end) ? { ...answer.exits, [from]: end } : undefined;
      setAnswer({ ...answer, paths, ...(out ? { exits: out } : {}) });
      return;
    }
    if (many) {
      const sumOk =
        task === "all-routes" ||
        next.reduce((t, id) => t + (stimulus.nodes.find((n) => n.id === id)?.value ?? 0), 0) === stimulus.target_sum;
      // A sum-route way is kept only when it adds up, so reaching the flag with the wrong total stays on the map.
      if (finished(next) && sumOk) {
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
  // A start is the answer to `reach`, so each needs a picture to press; without one the plain map and its buttons stay.
  const pictured =
    task === "reach"
      ? stimulus.starts.every((s) => stimulus.nodes.find((n) => n.id === s)?.picture)
      : (task === "extreme" || task === "compare") && stimulus.nodes.some((n) => n.picture);
  const atOnce = pictured && task !== "reach";
  // On a picture map a place not pressed is one you cannot set off from, so none pressed is an answer too.
  const sent: PathCountResponse =
    pictured && task === "reach"
      ? { ...answer, reach: Object.fromEntries(stimulus.starts.map((s) => [s, answer.reach?.[s] ?? false])) }
      : answer;
  const complete =
    (pictured && task === "reach") ||
    (task === "extreme" || task === "rank" || task === "compare"
      ? (answer.choice?.length ?? 0) > 0
      : task === "reach"
        ? stimulus.starts.every((s) => answer.reach?.[s] !== undefined)
        : task === "crossings"
          ? answer.count !== undefined && answer.count !== null
          : exiting
            ? stimulus.starts.every((s) => answer.exits?.[s] !== undefined)
            : task === "sum-route"
              ? many
                ? kept.length > 0
                : finished(drawing)
              : kept.length > 0 && answer.total !== undefined && answer.total !== null);
  const chosen = answer.choice ?? [];
  const choose = (next: PathCountResponse, item: string) => {
    report("select", via.current, undefined, item);
    setAnswer(next);
    if (atOnce && onSubmit) {
      report("check", via.current);
      onSubmit(next);
    }
  };
  // Marked: walk the learner's own route, or the one the server shows after a second miss.
  const demo = (verdict?.demo as { path?: string[] } | undefined)?.path;
  // It ends at the next thing drawn, which starts from the draft and not from the route being shown.
  const walked =
    verdict && !exiting && drawnSince !== verdict
      ? (demo ?? (drawing.length > 1 ? drawing : (answer.paths?.[0] ?? [])))
      : [];
  const counts = walkCounts(task, stimulus.nodes, walked);
  const aloud = counts.filter((c) => c !== null).join(", ");
  const blanks = task === "all-routes" ? Math.max(0, (stimulus.grids ?? 0) - kept.length) : 0;
  // The picture a road sets off from walks it once it is right, or along the one the server shows.
  const road =
    pictured && verdict
      ? (demo ?? (verdict.correct && chosen.length === 1 && stimulus.routes.find((r) => r.id === chosen[0])?.path))
      : null;
  const setsOff = road ? stimulus.nodes.find((n) => n.id === road[0]) : undefined;
  const stroll =
    road && setsOff?.picture
      ? { picture: setsOff.picture, from: setsOff.id, points: routePoints(stimulus, road) }
      : null;
  const same = task === "compare" && chosen.length === stimulus.routes.length;

  return (
    <section
      aria-label={label}
      className={cn("grid min-w-0 justify-items-center gap-4", className)}
      onPointerDownCapture={(e) =>
        (via.current = e.pointerType === "pen" || e.pointerType === "touch" ? e.pointerType : "mouse")
      }
      onKeyDownCapture={() => (via.current = "key")}
    >
      <BoardPrompt text={stimulus.prompt} />
      {exiting && (
        <div role="group" aria-label="Who is walking" className="flex flex-wrap justify-center gap-2">
          {stimulus.starts.map((s, i) => (
            <AriaButton
              key={s}
              aria-pressed={walker === s}
              isDisabled={off}
              onClick={() => {
                report("select", via.current, { node: s });
                grab(s);
              }}
              className={cn(CHIP, "flex items-center gap-2", walker === s && ON)}
            >
              <svg aria-hidden viewBox="0 0 20 8" className="w-8">
                <line x1={1} y1={4} x2={19} y2={4} strokeWidth={4} className={toneOf(i)} />
              </svg>
              {nodeName(s)}
              {stimulus.colours?.[i] ? `, ${stimulus.colours[i]}` : ""}
            </AriaButton>
          ))}
        </div>
      )}
      {pictured ? (
        <RoadMap
          label="Map"
          art={art}
          // As given: a picture with no label is named for what it shows, not the number a plain map would write on it.
          places={given.nodes}
          scenery={stimulus.scenery}
          roads={
            stimulus.routes.length
              ? stimulus.routes.map((r, i) => ({
                  id: r.id,
                  points: routePoints(stimulus, r.path),
                  tone: verdict ? ROUTE_TONES[i % ROUTE_TONES.length] : undefined,
                }))
              : stimulus.edges.map((e) => ({ id: `${e.a}-${e.b}`, points: points(stimulus, e.a, e.b) }))
          }
          chosen={task === "reach" ? stimulus.starts.filter((s) => answer.reach?.[s]) : chosen}
          onRoad={off || task === "reach" ? undefined : (id) => choose({ ...answer, choice: [id] }, id)}
          pressable={task === "reach" ? stimulus.starts : undefined}
          onPlace={
            off
              ? undefined
              : (s) => choose({ ...sent, reach: { ...sent.reach, [s]: !sent.reach?.[s] } }, `${s}:${!sent.reach?.[s]}`)
          }
          walk={stroll}
        />
      ) : (
        <PathMap
          map={stimulus}
          art={art}
          label="Map"
          tone={exiting ? toneOf(stimulus.starts.indexOf(walker)) : many ? toneOf(kept.length) : undefined}
          trails={
            exiting
              ? kept
                  .filter((p) => p[0] !== walker)
                  .map((p) => ({ path: p, tone: toneOf(stimulus.starts.indexOf(p[0]!)) }))
              : many && task === "sum-route"
                ? kept.map((p, i) => ({ path: p, tone: toneOf(i) }))
                : undefined
          }
          onGrab={exiting && !off ? grab : undefined}
          path={walked.length > 1 ? walked : drawing}
          editing={drawing}
          walk={walked.length > 1 ? counts : undefined}
          onPath={tracing && !off ? onPath : undefined}
          choosing={task === "rank" ? "goals" : task === "extreme" || task === "compare" ? "routes" : undefined}
          chosen={chosen}
          onChoose={off ? undefined : (id) => choose({ ...answer, choice: [id] }, id)}
        />
      )}
      {aloud && (
        <div className="flex items-center gap-2">
          <SayAgain text={aloud} />
          <p className="type-label">Counting: {aloud}</p>
        </div>
      )}
      {verdict && stimulus.routes.length > 0 && <Strips map={stimulus} />}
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
            onClick={() => onPath(drawing.slice(0, -1), via.current)}
          >
            Undo
          </AriaButton>
          <AriaButton className={CHIP} isDisabled={off || drawing.length === 0} onClick={() => onPath([], via.current)}>
            Clear
          </AriaButton>
        </div>
      )}
      <p role="status" className="type-caption">
        {note}
      </p>
      {task === "compare" && (
        <AriaButton
          aria-pressed={same}
          isDisabled={off}
          onClick={() => choose({ ...answer, choice: stimulus.routes.map((r) => r.id) }, "same")}
          className={cn(CHIP, same && ON)}
        >
          They are the same
        </AriaButton>
      )}
      {task === "reach" &&
        !pictured &&
        stimulus.starts.map((s) => (
          <div key={s} role="group" aria-label={nodeName(s)} className="flex items-center gap-2">
            <span className="type-label">{nodeName(s)}</span>
            {([true, false] as const).map((can) => (
              <AriaButton
                key={String(can)}
                aria-pressed={answer.reach?.[s] === can}
                isDisabled={off}
                onClick={() => choose({ ...answer, reach: { ...answer.reach, [s]: can } }, `${s}:${can}`)}
                className={cn(CHIP, answer.reach?.[s] === can && ON)}
              >
                {can ? "Can" : "Cannot"}
              </AriaButton>
            ))}
          </div>
        ))}
      {exiting &&
        stimulus.starts.map((s) => (
          <div
            key={s}
            role="group"
            aria-label={`Where ${nodeName(s)} comes out`}
            className="flex flex-wrap items-center justify-center gap-2"
          >
            <span className="type-label">{nodeName(s)}</span>
            {stimulus.goals.map((g) => (
              <AriaButton
                key={g}
                aria-pressed={answer.exits?.[s] === g}
                isDisabled={off}
                onClick={() => choose({ ...answer, exits: { ...answer.exits, [s]: g } }, `${s}:${g}`)}
                className={cn(CHIP, answer.exits?.[s] === g && ON)}
              >
                {nodeName(g)}
              </AriaButton>
            ))}
          </div>
        ))}
      {task === "crossings" && (
        <Stepper
          label="Crossings"
          value={answer.count}
          disabled={off}
          onValue={(count) => {
            report("input", via.current, undefined, String(count));
            setAnswer({ ...answer, count });
          }}
        />
      )}
      {many && (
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
                  onClick={() => {
                    report("clear", via.current, { grid: i });
                    setAnswer({ ...answer, paths: kept.filter((_, k) => k !== i) });
                  }}
                >
                  Remove way {i + 1}
                </AriaButton>
              </li>
            ))}
            {Array.from({ length: blanks }, (_, i) => (
              <li key={`blank-${i}`} data-blank-grid className="grid justify-items-center">
                <PathMap
                  map={{ ...stimulus, routes: [] }}
                  label={`Empty map ${kept.length + i + 1}`}
                  className="pointer-events-none w-32 [&_[data-node]]:size-3 [&_[data-node]>*]:hidden"
                />
              </li>
            ))}
          </ul>
          {task === "all-routes" && (
            <Stepper
              label="Total ways"
              value={answer.total}
              disabled={off}
              onValue={(total) => {
                report("input", via.current, undefined, String(total));
                setAnswer({ ...answer, total });
              }}
            />
          )}
        </>
      )}
      {verdict && <p role="status">{verdictSentence(verdict)}</p>}
      {onSubmit && !atOnce && (
        <Button
          variant="default"
          size="lg"
          disabled={off || !complete}
          onPress={() => {
            report("check", via.current);
            onSubmit(sent);
          }}
        >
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
