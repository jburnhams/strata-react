import * as React from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from "lucide-react";
import { ToggleButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { Button } from "./button";
import { WORLD_LAND } from "./world-land";

// An unlabelled globe the learner turns, to sail to an ocean, mark climate belts or draw a voyage (learning-research
// `globe_pilot`). Shaped that way because:
// - Places are `[latitude, longitude]`, the app's; strata-python `geography` judges them, the globe never does.
// - Dragging turns it, or, with "Draw" on, draws the route under the finger. A tap (a press that does not move) places.
//   By keys: arrows turn it and Enter places or adds a point at the crosshair in the middle.
// - Orthographic, as a ball looks. Land is cut at the horizon and closed round the rim; pressing the coast behind onto
//   the rim and joining it with straight lines painted sea as land, and land as sea, from some sides.
// - No names and no grid lines: they would answer the questions.

/** `[latitude, longitude]` in degrees. */
export type GlobePlace = readonly [number, number];

/** Where the middle of the face looks. */
export type GlobeView = { lat: number; lon: number };

/** A named pin on the globe. */
export type GlobeMarker = { id: string; label: string; at: GlobePlace };

/** Props of `Globe`. */
export type GlobeProps = {
  /** Names the globe ("Sail to the Indian Ocean"). */
  label: string;
  /** Which way it starts; give another to try again from a new side. */
  start?: GlobeView;
  markers?: readonly GlobeMarker[];
  /** A tap or Enter; absent, nothing is placed. */
  onPlace?: (at: GlobePlace) => void;
  /** The learner's voyage (the app's). */
  route?: readonly GlobePlace[];
  /** Given: a "Draw" switch, and dragging or Enter adds to the route. */
  onRouteChange?: (route: GlobePlace[]) => void;
  /** Points a voyage must pass, shown as rings. */
  waypoints?: readonly GlobePlace[];
  locked?: boolean;
  /** Rings of `[longitude, latitude]`; the world's by default. */
  land?: readonly (readonly (readonly number[])[])[];
  className?: string;
};

const R = 100;
// Half the view box, in radii: the drawing and the pointer maths both come from it.
const PAD = 1.1;
const RAD = Math.PI / 180;

/** A place on the face: `x`, `y` in globe radii (y down) and `z` towards the viewer (negative: behind). */
export function projectPlace([lat, lon]: GlobePlace, view: GlobeView) {
  const p = lat * RAD;
  const c = view.lat * RAD;
  const d = (lon - view.lon) * RAD;
  return {
    x: Math.cos(p) * Math.sin(d),
    y: -(Math.cos(c) * Math.sin(p) - Math.sin(c) * Math.cos(p) * Math.cos(d)),
    z: Math.sin(c) * Math.sin(p) + Math.cos(c) * Math.cos(p) * Math.cos(d),
  };
}

/** The place under a point of the face (radii from the middle, y down), or `null` off the globe. */
export function placeAt(x: number, y: number, view: GlobeView): GlobePlace | null {
  const rr = x * x + y * y;
  if (rr > 1) return null;
  const z = Math.sqrt(1 - rr);
  const c = view.lat * RAD;
  const up = -y;
  const lat = Math.asin(Math.max(-1, Math.min(1, up * Math.cos(c) + z * Math.sin(c))));
  const lon = view.lon + Math.atan2(x, z * Math.cos(c) - up * Math.sin(c)) / RAD;
  return [lat / RAD, ((((lon + 180) % 360) + 360) % 360) - 180];
}

// Extra points along long edges, so an edge bends with the ball.
function dense(ring: readonly (readonly number[])[]): GlobePlace[] {
  const out: GlobePlace[] = [];
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]!;
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(b[0]! - a[0]!), Math.abs(b[1]! - a[1]!)) / 4));
    for (let k = 0; k < n; k++) out.push([a[1]! + ((b[1]! - a[1]!) * k) / n, a[0]! + ((b[0]! - a[0]!) * k) / n]);
  });
  return out;
}

const xy = (x: number, y: number) => `${(x * R).toFixed(1)} ${(y * R).toFixed(1)}`;

type Flat = { x: number; y: number };

/** Where the edge from `a` to `b` passes the horizon. */
function horizon(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): Flat {
  const t = a.z / (a.z - b.z);
  const x = a.x + (b.x - a.x) * t;
  const y = a.y + (b.y - a.y) * t;
  const n = Math.hypot(x, y) || 1;
  return { x: x / n, y: y / n };
}

const turned = (from: Flat, to: Flat) =>
  (Math.atan2(to.y, to.x) - Math.atan2(from.y, from.x) + 4 * Math.PI) % (2 * Math.PI);

/**
 * The part of a ring on the near side, as closed outlines. The ring has its land on the right (clockwise, on a map), so
 * where it goes behind, the outline runs clockwise round the horizon to the next place a piece of it comes back.
 */
function nearSide(ring: readonly GlobePlace[], view: GlobeView): Flat[][] {
  const at = ring.map((p) => projectPlace(p, view));
  const behind = at.findIndex((p) => p.z <= 0);
  if (behind < 0) return [at];
  const pieces: Flat[][] = [];
  let piece: Flat[] | null = null;
  for (let k = 0; k < at.length; k++) {
    const a = at[(behind + k) % at.length];
    const b = at[(behind + k + 1) % at.length];
    if (a.z <= 0 && b.z > 0) piece = [horizon(a, b)];
    if (piece && b.z > 0) piece.push(b);
    if (piece && b.z <= 0) {
      piece.push(horizon(a, b));
      pieces.push(piece);
      piece = null;
    }
  }
  const outlines: Flat[][] = [];
  const left = new Set(pieces);
  for (const first of pieces) {
    if (!left.has(first)) continue;
    const outline: Flat[] = [];
    let now = first;
    do {
      left.delete(now);
      outline.push(...now);
      const end = now[now.length - 1];
      const next = pieces.reduce((best, p) => (turned(end, p[0]) < turned(end, best[0]) ? p : best));
      const from = Math.atan2(end.y, end.x);
      const sweep = turned(end, next[0]);
      for (let a = 0.1; a < sweep; a += 0.1) outline.push({ x: Math.cos(from + a), y: Math.sin(from + a) });
      now = next;
    } while (left.has(now));
    outlines.push(outline);
  }
  return outlines;
}

function landPath(rings: readonly GlobePlace[][], view: GlobeView): string {
  return rings
    .flatMap((ring) => {
      // A lake is wound the other way: it is cut as the shape of its water, then turned back so it stays a hole.
      const lake =
        ring.reduce((sum, [lat, lon], i) => {
          const [lat2, lon2] = ring[(i + 1) % ring.length]!;
          return sum + lon * lat2 - lon2 * lat;
        }, 0) > 0;
      const outlines = nearSide(lake ? [...ring].reverse() : ring, view);
      return lake ? outlines.map((o) => o.reverse()) : outlines;
    })
    .map((outline) => `M${outline.map((p) => xy(p.x, p.y)).join("L")}Z`)
    .join("");
}

// The front parts of a line through places.
function linePath(places: readonly GlobePlace[], view: GlobeView) {
  let d = "";
  let pen = false;
  for (const place of places) {
    const p = projectPlace(place, view);
    if (p.z <= 0) pen = false;
    else {
      d += `${pen ? "L" : "M"}${xy(p.x, p.y)}`;
      pen = true;
    }
  }
  return d;
}

const spoken = ([lat, lon]: GlobePlace) =>
  `${Math.abs(Math.round(lat))}° ${lat >= 0 ? "north" : "south"}, ${Math.abs(Math.round(lon))}° ${lon >= 0 ? "east" : "west"}`;

/** Turn an unlabelled globe to place markers or draw a voyage; the app judges the places. */
export function Globe({
  label,
  start = { lat: 20, lon: 0 },
  markers = [],
  onPlace,
  route = [],
  onRouteChange,
  waypoints = [],
  locked = false,
  land = WORLD_LAND,
  className,
}: GlobeProps) {
  const [view, setView] = React.useState(start);
  const [drawing, setDrawing] = React.useState(false);
  const startKey = `${start.lat} ${start.lon}`;
  const [seen, setSeen] = React.useState(startKey);
  if (seen !== startKey) {
    setSeen(startKey);
    setView(start);
  }
  const svg = React.useRef<SVGSVGElement>(null);
  const press = React.useRef<{ id: number; x: number; y: number; view: GlobeView; moved: boolean } | null>(null);
  // The route as it was when the finger went down, and what has been drawn since.
  const line = React.useRef<{ before: readonly GlobePlace[]; drawn: GlobePlace[] }>({ before: [], drawn: [] });
  const rings = React.useMemo(() => land.map(dense), [land]);
  const draws = drawing && !locked && onRouteChange !== undefined;
  const turn = (lat: number, lon: number) => {
    // A locked board is a finished answer: it holds still, as `DaylightModel` does.
    if (locked) return;
    setView((v) => ({ lat: Math.max(-90, Math.min(90, v.lat + lat)), lon: ((v.lon + lon + 540) % 360) - 180 }));
  };
  const under = (e: React.PointerEvent) => {
    const box = svg.current!.getBoundingClientRect();
    const scale = box.width / (2 * PAD) || 1;
    return placeAt((e.clientX - box.left) / scale - PAD, (e.clientY - box.top) / scale - PAD, view);
  };
  const put = (at: GlobePlace) => {
    if (locked) return;
    if (draws) onRouteChange([...route, at]);
    else onPlace?.(at);
  };
  return (
    <section aria-label={label} className={cn("grid min-w-0 justify-items-center gap-2", className)}>
      <svg
        ref={svg}
        viewBox={`${-PAD * R} ${-PAD * R} ${2 * PAD * R} ${2 * PAD * R}`}
        tabIndex={0}
        role="application"
        aria-label={`Globe, facing ${spoken([view.lat, view.lon])}.${
          locked ? "" : ` Arrow keys turn it${onPlace || onRouteChange ? "; Enter marks the middle" : ""}.`
        }`}
        className={cn(
          "aspect-square w-full max-w-96 outline-offset-2 select-none",
          !locked && "cursor-grab touch-none",
        )}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 5 : 15;
          if (e.key === "ArrowLeft") turn(0, -step);
          else if (e.key === "ArrowRight") turn(0, step);
          else if (e.key === "ArrowUp") turn(step, 0);
          else if (e.key === "ArrowDown") turn(-step, 0);
          else if (e.key === "Enter" || e.key === " ") put([view.lat, view.lon]);
          else return;
          e.preventDefault();
        }}
        onPointerDown={(e) => {
          if (locked || e.button !== 0 || press.current) return;
          e.currentTarget.setPointerCapture?.(e.pointerId);
          press.current = { id: e.pointerId, x: e.clientX, y: e.clientY, view, moved: false };
          const at = draws ? under(e) : null;
          line.current = { before: route, drawn: at ? [at] : [] };
        }}
        onPointerMove={(e) => {
          const p = press.current;
          if (locked || !p || p.id !== e.pointerId) return;
          const dx = e.clientX - p.x;
          const dy = e.clientY - p.y;
          if (!p.moved && Math.hypot(dx, dy) < 6) return;
          p.moved = true;
          if (draws) {
            const at = under(e);
            const { before, drawn } = line.current;
            const last = drawn[drawn.length - 1];
            // A point every few degrees is as fine as the marking looks.
            if (at && (!last || Math.hypot(at[0] - last[0], at[1] - last[1]) >= 3)) {
              drawn.push(at);
              onRouteChange([...before, ...drawn]);
            }
            return;
          }
          const degrees = 180 / (svg.current!.getBoundingClientRect().width || 360);
          setView({
            lat: Math.max(-90, Math.min(90, p.view.lat + dy * degrees)),
            lon: ((p.view.lon - dx * degrees + 540) % 360) - 180,
          });
        }}
        onPointerUp={(e) => {
          const p = press.current;
          if (!p || p.id !== e.pointerId) return;
          press.current = null;
          if (p.moved) return;
          const at = under(e);
          if (at) put(at);
        }}
        onPointerCancel={() => (press.current = null)}
      >
        <circle r={R} className="fill-info-subtle stroke-border" strokeWidth={1.5} />
        <path data-land d={landPath(rings, view)} className="fill-muted stroke-muted-foreground" strokeWidth={0.6} />
        <path
          data-route
          d={linePath(route, view)}
          fill="none"
          className="stroke-info"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {waypoints.map((w, i) => {
          const p = projectPlace(w, view);
          return (
            p.z > 0 && (
              <circle
                key={i}
                data-waypoint={i}
                cx={p.x * R}
                cy={p.y * R}
                r={6}
                fill="none"
                className="stroke-foreground"
                strokeWidth={2}
                strokeDasharray="3 2"
              />
            )
          );
        })}
        {markers.map((m) => {
          const p = projectPlace(m.at, view);
          return (
            p.z > 0 && (
              <g key={m.id} data-marker={m.id} transform={`translate(${xy(p.x, p.y)})`}>
                <circle r={4.5} className="fill-warning stroke-foreground" strokeWidth={1.5} />
                <text y={-8} textAnchor="middle" className="type-caption fill-foreground">
                  {m.label}
                </text>
              </g>
            )
          );
        })}
        {(onPlace || onRouteChange) && !locked && (
          <path d="M-6 0H6M0 -6V6" className="stroke-foreground opacity-50" strokeWidth={1} />
        )}
      </svg>
      <div className="flex flex-wrap justify-center gap-2">
        <Button variant="outline" size="sm" aria-label="Turn left" disabled={locked} onClick={() => turn(0, -30)}>
          <ArrowLeft aria-hidden className="size-4" />
        </Button>
        <Button variant="outline" size="sm" aria-label="Turn right" disabled={locked} onClick={() => turn(0, 30)}>
          <ArrowRight aria-hidden className="size-4" />
        </Button>
        <Button variant="outline" size="sm" aria-label="Tip up" disabled={locked} onClick={() => turn(30, 0)}>
          <ArrowUp aria-hidden className="size-4" />
        </Button>
        <Button variant="outline" size="sm" aria-label="Tip down" disabled={locked} onClick={() => turn(-30, 0)}>
          <ArrowDown aria-hidden className="size-4" />
        </Button>
        {onRouteChange && (
          <>
            <ToggleButton
              isSelected={drawing}
              isDisabled={locked}
              onChange={setDrawing}
              className="cursor-pointer rounded-control border border-border px-4 outline-offset-2 transition-state press selected:border-info selected:bg-info-subtle"
            >
              Draw
            </ToggleButton>
            <Button variant="ghost" size="sm" disabled={locked || route.length === 0} onClick={() => onRouteChange([])}>
              Clear route
            </Button>
          </>
        )}
      </div>
      {/* The pins and the route are drawing only; they are said here too. */}
      {(markers.length > 0 || route.length > 0) && (
        <ul aria-label="On the globe" className="sr-only">
          {markers.map((m) => (
            <li key={m.id}>
              {m.label} at {spoken(m.at)}
            </li>
          ))}
          {route.length > 0 && (
            <li>
              Route of {route.length} points, from {spoken(route[0]!)} to {spoken(route[route.length - 1]!)}
            </li>
          )}
        </ul>
      )}
    </section>
  );
}
