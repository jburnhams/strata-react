import * as React from "react";
import { distance, type GeoPoint, PRINT, project } from "./geo-sheet";
import { RulerMarks } from "./ruler-marks";

// The ruler the sheet's tasks share: it lies on the paper, is dragged and turned, and a line drawn beside it comes out
// on its edge. Its place is never part of an answer.

/** Where the ruler's 0 is, and which way it lies, in degrees. */
export type Place = { x: number; y: number; angle: number };
/** How near the ruler's edge a line must run to be drawn along it. */
const ALONG = 30;

const along = (r: Place, d: number): GeoPoint => [
  r.x + d * Math.cos((r.angle * Math.PI) / 180),
  r.y + d * Math.sin((r.angle * Math.PI) / 180),
];

/** The angle, or that of a line on the sheet within 3 degrees of it. */
export function snapAngle(angle: number, lines: readonly (readonly [GeoPoint, GeoPoint])[]): number {
  for (const [a, b] of lines) {
    const line = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
    for (const turn of [line, line + 180, line - 180])
      if (Math.abs(((angle - turn + 540) % 360) - 180) <= 3) return turn;
  }
  return angle;
}

/** A path put on the ruler's edge, when both of its ends run beside it. */
export function onEdge(path: readonly GeoPoint[], r: Place, length: number): [GeoPoint, GeoPoint] | null {
  const ends = [path[0]!, path.at(-1)!].map((p) => project(p, along(r, 0), along(r, length)));
  if (ends.some((e) => e.away > ALONG || e.t < -0.05 || e.t > 1.05)) return null;
  const [a, b] = ends.map((e) => along(r, Math.max(0, Math.min(1, e.t)) * length));
  return distance(a!, b!) < 1 ? null : [a!, b!];
}

function RulerArt({
  place,
  unit,
  cm,
  live,
  onMove,
  onTurn,
}: {
  place: Place;
  unit: number;
  cm: number;
  live: boolean;
  onMove: (dx: number, dy: number) => void;
  onTurn: (degrees: number) => void;
}) {
  const keys = (act: Record<string, (fine: boolean) => void>) => (e: React.KeyboardEvent) => {
    const found = act[e.key];
    if (!found) return;
    e.preventDefault();
    e.stopPropagation();
    found(e.shiftKey);
  };
  const step = (fine: boolean) => (fine ? 2 : 10);
  const turn = (fine: boolean) => (fine ? 1 : 3);
  return (
    <g data-ruler transform={`translate(${place.x} ${place.y}) rotate(${place.angle})`} className="enter-moment">
      <g
        data-ruler-body
        role={live ? "button" : undefined}
        tabIndex={live ? 0 : undefined}
        aria-label={live ? "Ruler: drag it, or move it with the arrow keys" : undefined}
        className={live ? "cursor-grab focus-visible:outline-2 focus-visible:outline-ring" : undefined}
        onKeyDown={keys({
          ArrowLeft: (f) => onMove(-step(f), 0),
          ArrowRight: (f) => onMove(step(f), 0),
          ArrowUp: (f) => onMove(0, -step(f)),
          ArrowDown: (f) => onMove(0, step(f)),
        })}
      >
        {/* Starts below 0 so a tap on the edge reaches the line. */}
        <rect
          x={-14}
          y={4}
          width={cm * unit + 28}
          height={64}
          rx={8}
          fill="#fff3c4"
          fillOpacity={0.92}
          stroke="#8a6d1b"
        />
        <RulerMarks
          length={cm}
          per={unit}
          parts={2}
          y={4}
          tall={18}
          labelY={48}
          major={{ stroke: PRINT, strokeWidth: 2 }}
          minor={{ stroke: PRINT }}
          text={{ fontSize: 22, fill: PRINT }}
        />
      </g>
      <circle
        data-ruler-turn
        role={live ? "button" : undefined}
        tabIndex={live ? 0 : undefined}
        aria-label={live ? "Turn the ruler: drag, or use the arrow keys" : undefined}
        cx={cm * unit + 46}
        cy={36}
        r={28}
        fill="#fff3c4"
        stroke="#8a6d1b"
        strokeWidth={5}
        className="cursor-grab focus-visible:stroke-ring focus-visible:outline-none"
        onKeyDown={keys({
          ArrowLeft: (f) => onTurn(-turn(f)),
          ArrowUp: (f) => onTurn(-turn(f)),
          ArrowRight: (f) => onTurn(turn(f)),
          ArrowDown: (f) => onTurn(turn(f)),
        })}
      />
    </g>
  );
}

/** The ruler's place, its art and the presses it takes over. `measured` are the lines it squares up to. */
export function useRuler(unit: number, y: number, measured: readonly (readonly [GeoPoint, GeoPoint])[]) {
  const cm = Math.max(2, Math.min(20, Math.floor(880 / unit)));
  const [ruler, setRuler] = React.useState<Place>({ x: 40, y, angle: 0 });
  const rule = React.useRef(ruler);
  const putRuler = (next: Place) => setRuler((rule.current = next));
  const turn = (angle: number) => putRuler({ ...rule.current, angle: snapAngle(angle, measured) });
  return {
    /** A drawn path put on the ruler's edge, or null when it does not run beside it. */
    snap: (path: readonly GeoPoint[]) => onEdge(path, rule.current, cm * unit),
    grab: (from: GeoPoint, target: Element) => {
      if (target.closest("[data-ruler-turn]")) {
        return (at: GeoPoint) => turn((Math.atan2(at[1] - rule.current.y, at[0] - rule.current.x) * 180) / Math.PI);
      }
      if (target.closest("[data-ruler-body]")) {
        const start = rule.current;
        return (at: GeoPoint) =>
          putRuler({
            ...start,
            x: Math.max(0, Math.min(1000, start.x + at[0] - from[0])),
            y: Math.max(0, Math.min(690, start.y + at[1] - from[1])),
          });
      }
      return null;
    },
    art: (live: boolean) => (
      <RulerArt
        place={ruler}
        unit={unit}
        cm={cm}
        live={live}
        onMove={(dx, dy) => putRuler({ ...rule.current, x: rule.current.x + dx, y: rule.current.y + dy })}
        onTurn={(d) => turn(rule.current.angle + d)}
      />
    ),
  };
}
