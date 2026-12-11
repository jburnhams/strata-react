import * as React from "react";
import { Check } from "lucide-react";
import { Button as AriaButton, ToggleButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { Button } from "./button";
import { usePickPlace } from "./use-pick-place";

// A token taken along a route between named places (issue #536, Flashtap's story rounds: follow the route, water on the
// move, a story map). Checked first: `Hotspots` has regions to tap but no thing that travels, and a tap there is an
// answer; `GridWorld` moves a robot over a grid of squares, where here the places are named spots on a picture; `SceneBoard`
// puts pieces at targets with no route or order between them. The gesture is `usePickPlace`'s, the same two taps or drag
// every board here uses, so a child who has used one has used this. Shaped that way because:
// - The route is the app's: `visited` (the places the token has been taken to, after its `start`) in, `onVisit` out, as
//   `SceneBoard`'s log, so the app's own state is the answer and a half-done round can be restored. The token is at the
//   last place visited, or `start`.
// - `paths` say which places connect. With `strict` a hop to a place that is not connected is refused (it is not lit and a
//   drop there does nothing); without it any hop is allowed and the route is judged at the end by `routeResult`, so a wrong
//   turn is something to notice rather than a wall. Without `paths` every place connects.
// - Arrow keys move the token to the nearest connected place in that direction, because "the next place on" is how a
//   keyboard walks a route; Tab to a place and Enter also goes there. The words for a direction ("left", "up") are in each
//   place's name relative to where the token is, so a screen reader hears "the bridge, right" and the layer of
//   directions in a story is there without the picture.
// - `routeResult` reports `right`, `out-of-order` (the places are the expected ones but not in that order) or `incomplete`
//   (not all of them), with the index of the first stop that is wrong, so a hint can name the stop and not the answer.
//   `anyOrder` accepts the expected places in any order, for "visit all of these".
// - `showTrail` draws the path taken as a line with its turns, so a still screenshot shows where the token has been;
//   motion is the token moving to its place, which reduced motion makes a jump.

/** A named place on the board, at a spot in fractions of the board (0 to 1 across and down). */
export type RoutePlace = {
  id: string;
  /** Its name: "the bridge". */
  label: string;
  /** What is said for it; default `label`. */
  say?: string;
  /** Keep spots within 0.05 and 0.95, so a place at the edge is not cut off by the board. */
  x: number;
  y: number;
};

/** How a route went. */
export type RouteResult = {
  result: "right" | "out-of-order" | "incomplete";
  /** The index in `visited` of the first stop that is wrong (the first place not expected there); absent when `right` or when the places visited are all fine but too few. */
  wrongAt?: number;
};

/** Judges a route: the places visited (after the start) against the places expected, in order or, with `anyOrder`, in any. */
export function routeResult(visited: readonly string[], expected: readonly string[], anyOrder = false): RouteResult {
  if (anyOrder) {
    const missing = expected.some((e) => !visited.includes(e));
    const wrong = visited.findIndex((v) => !expected.includes(v));
    if (wrong >= 0) return { result: "out-of-order", wrongAt: wrong };
    return { result: missing ? "incomplete" : "right" };
  }
  const wrong = visited.findIndex((v, i) => expected[i] !== v);
  if (wrong >= 0) return { result: "out-of-order", wrongAt: wrong };
  return { result: visited.length < expected.length ? "incomplete" : "right" };
}

/** The word for where `to` is from `from`: the direction of the bigger of the two differences. */
export function directionWord(
  from: { x: number; y: number },
  to: { x: number; y: number },
): "left" | "right" | "up" | "down" {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  return Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? "left" : "right") : dy < 0 ? "up" : "down";
}

/** Props of `RouteBoard`. */
export type RouteBoardProps = {
  /** Names the board: "Take the duck to the pond". */
  label: string;
  places: readonly RoutePlace[];
  /** Pairs of place ids that connect, either way round. Without it every place connects. */
  paths?: readonly (readonly [string, string])[];
  /** The token: its name and picture. */
  token: { label: string; picture: React.ReactNode };
  /** The place the token starts at. */
  start: string;
  /** The places it has been taken to since, in order: the app's. */
  visited: readonly string[];
  /** The token was taken to a place (a tap then a tap, a drop, an arrow key). The app adds it. */
  onVisit: (place: string) => void;
  /** Refuse a hop to a place that is not connected to where the token is. */
  strict?: boolean;
  /** Draw the path taken. */
  showTrail?: boolean;
  /** A place should be said: when the token is put there. */
  onSay?: (say: string) => void;
  /** Words for the state: `{ held: "Picked up", at: "here" }`. */
  marks: { held: string; at: string };
  /** The Check, drawn big under the board: reports `routeResult` against `expected`. */
  check?: {
    label: string;
    expected: readonly string[];
    anyOrder?: boolean;
    onCheck: (result: RouteResult) => void;
    disabled?: boolean;
  };
  /** The board's width over its height; default 4 / 3. */
  aspect?: number;
  /** The art under the places, an `<svg>` or `<img alt="">`. */
  children?: React.ReactNode;
  /** The round is over: nothing moves. */
  locked?: boolean;
  className?: string;
};

const TOKEN = "~token";
const KEYS: Record<string, "left" | "right" | "up" | "down"> = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  ArrowDown: "down",
};

/** A token taken along a route between named places by two taps, by keyboard or by dragging; the app owns the route. */
export function RouteBoard({
  label,
  places,
  paths,
  token,
  start,
  visited,
  onVisit,
  strict = false,
  showTrail = false,
  onSay,
  marks,
  check,
  aspect = 4 / 3,
  children,
  locked = false,
  className,
}: RouteBoardProps) {
  const at = visited.length > 0 ? visited[visited.length - 1]! : start;
  const place = (id: string) => places.find((p) => p.id === id);
  const here = place(at);
  if (here === undefined) throw new RangeError(`no place ${at}`);
  const joined = (a: string, b: string) =>
    a !== b && (paths === undefined || paths.some(([p, q]) => (p === a && q === b) || (p === b && q === a)));
  const go = (id: string) => {
    onSay?.(place(id)?.say ?? place(id)?.label ?? "");
    onVisit(id);
  };
  const pp = usePickPlace({
    locked,
    accepts: (_, to) => to !== at && (!strict || joined(at, to)),
    onDrop: (_, to) => go(to),
  });
  const trail = [start, ...visited].map(place).filter((p): p is RoutePlace => p !== undefined);
  const tokenSource = pp.source(TOKEN);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const dir = KEYS[e.key];
    if (dir === undefined || locked) return;
    const next = places
      .filter((p) => joined(at, p.id) && directionWord(here, p) === dir)
      .sort((a, b) => Math.hypot(a.x - here.x, a.y - here.y) - Math.hypot(b.x - here.x, b.y - here.y))[0];
    if (next === undefined) return;
    e.preventDefault();
    go(next.id);
  };

  return (
    <section aria-label={label} onKeyDown={onKeyDown} className={cn("grid min-w-0 gap-4", className)}>
      <div
        className="relative min-w-0 overflow-hidden rounded-overlay border border-border bg-surface-sunken"
        style={{ aspectRatio: String(aspect) }}
      >
        <div aria-hidden className="absolute inset-0">
          {children}
        </div>
        <svg aria-hidden className="absolute inset-0 size-full" viewBox="0 0 100 100" preserveAspectRatio="none">
          {(paths ?? []).map(([a, b]) => {
            const p = place(a);
            const q = place(b);
            return p && q ? (
              <line
                key={`${a}-${b}`}
                x1={p.x * 100}
                y1={p.y * 100}
                x2={q.x * 100}
                y2={q.y * 100}
                className="stroke-border"
                strokeWidth={3}
                strokeDasharray="2 2"
                vectorEffect="non-scaling-stroke"
              />
            ) : null;
          })}
          {showTrail && trail.length > 1 && (
            <polyline
              data-trail
              points={trail.map((p) => `${p.x * 100},${p.y * 100}`).join(" ")}
              fill="none"
              className="stroke-primary"
              strokeWidth={4}
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
        {places.map((p) => {
          const t = pp.target(p.id);
          const dir = p.id === at ? null : directionWord(here, p);
          return (
            <AriaButton
              key={p.id}
              aria-label={p.id === at ? `${p.label}, ${marks.at}` : `${p.label}${dir ? `, ${dir}` : ""}`}
              isDisabled={locked || p.id === at || (strict && !joined(at, p.id))}
              data-open={t["data-open"]}
              data-over={t["data-over"]}
              onClick={() => (pp.held !== null ? t.onClick() : go(p.id))}
              ref={t.ref as unknown as React.Ref<HTMLButtonElement>}
              style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
              className="absolute grid min-h-12 min-w-12 -translate-x-1/2 -translate-y-1/2 cursor-pointer place-items-center rounded-pill border-2 border-border bg-card px-2 text-card-foreground outline-offset-2 transition-state press hover:border-primary focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-default data-[open]:border-info data-[open]:bg-info-subtle data-[over]:border-primary data-[over]:ring-4 data-[over]:ring-primary"
            >
              <span className="type-caption whitespace-nowrap">{p.label}</span>
            </AriaButton>
          );
        })}
        <ToggleButton
          aria-label={token.label}
          isSelected={pp.held === TOKEN}
          isDisabled={locked}
          data-held={tokenSource["data-held"]}
          data-dragging={tokenSource["data-dragging"]}
          onPointerDown={tokenSource.onPointerDown}
          onClick={tokenSource.onClick}
          style={{ left: `${here.x * 100}%`, top: `${here.y * 100 - 7}%` }}
          className="absolute grid size-14 -translate-x-1/2 -translate-y-1/2 cursor-pointer touch-none place-items-center rounded-pill bg-primary text-primary-foreground outline-offset-2 motion-safe:transition-[left,top] motion-safe:duration-300 focus-visible:outline-2 focus-visible:outline-ring data-[held]:ring-4 data-[held]:ring-ring data-[dragging]:opacity-70"
        >
          <span aria-hidden className="grid size-10 place-items-center">
            {token.picture}
          </span>
        </ToggleButton>
      </div>
      <p role="status" className="sr-only">
        {`${token.label}: ${here.label}, ${marks.at}`}
      </p>
      {pp.held === TOKEN && (
        <p role="status" className="type-caption text-center text-primary">
          {marks.held}
        </p>
      )}
      {check && (
        <div className="flex justify-center">
          <Button
            variant="default"
            size="lg"
            disabled={check.disabled || locked}
            onClick={() => check.onCheck(routeResult(visited, check.expected, check.anyOrder))}
          >
            <Check aria-hidden strokeWidth={3} />
            {check.label}
            <Check aria-hidden strokeWidth={3} />
          </Button>
        </div>
      )}
    </section>
  );
}
