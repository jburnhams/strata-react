import * as React from "react";
import { Lock } from "lucide-react";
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
  strokeEvent,
  strokePath,
  svgPoints,
  useGeoLog,
} from "./geo-sheet";
import { ToggleGroup } from "./toggle";
import { isUnjudged } from "../lib/verdict";

// A centimetre ruler over the sheet (`strata.maths.ruler@1`). Shaped that way because:
// - A scene centimetre is `units_per_cm` of the sheet, so the ruler reads true at any width; the sheet pages sideways
//   below 32 CSS px to the centimetre rather than shrink.
// - The body drags, the round end turns it, and it takes on the angle of a line within 3 degrees. A line drawn beside
//   its edge comes out straight on the edge. The ruler's place is not part of the answer.
// - With `estimate_measure` there is no ruler until every estimate is written and locked.
// - No length, count or place is ever worked out here.

/** `strata.maths.ruler@1` stimulus, in the sheet's 1000 by 700. */
export type RulerStimulus = {
  kind: "ruler";
  task: "estimate_measure" | "perimeter" | "draw" | "ink_part" | "place";
  prompt: string;
  instruction?: string;
  units_per_cm: number;
  lines?: readonly { id: string; a: GeoPoint; b: GeoPoint }[];
  shapes?: readonly { id: string; outline: readonly GeoPoint[] }[];
  ruler_after?: "estimates";
  part_box?: boolean;
  ink?: string;
  inks?: readonly string[];
  origin?: GeoPoint;
  name?: string;
  rows?: readonly { id: string; y: number }[];
  objects?: readonly string[];
  ask?: readonly ("nearest" | "furthest")[];
};

/** Props of `RulerBoard`. */
export type RulerBoardProps = {
  stimulus: RulerStimulus;
  value?: GeoResponse;
  onChange?: (response: GeoResponse) => void;
  onSubmit?: (response: GeoResponse) => void;
  verdict?: ExerciseVerdict | null;
  disabled?: boolean;
  label?: string;
  className?: string;
};

/** Where the ruler's 0 is, and which way it lies, in degrees. */
type Place = { x: number; y: number; angle: number };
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
function onEdge(path: readonly GeoPoint[], r: Place, length: number): [GeoPoint, GeoPoint] | null {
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
        {Array.from({ length: cm + 1 }, (_, n) => (
          <g key={n}>
            <line x1={n * unit} x2={n * unit} y1={4} y2={22} stroke={PRINT} strokeWidth={2} />
            {n < cm && <line x1={(n + 0.5) * unit} x2={(n + 0.5) * unit} y1={4} y2={14} stroke={PRINT} />}
            <text x={n * unit} y={48} textAnchor="middle" fontSize={22} fill={PRINT}>
              {n}
            </text>
          </g>
        ))}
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

function Question({
  stimulus,
  value,
  onChange,
  onSubmit,
  verdict,
  disabled = false,
  label = "Ruler sheet",
  className,
}: RulerBoardProps) {
  const { task, lines = [], shapes = [], rows = [], objects = [], units_per_cm: unit } = stimulus;
  const log = useGeoLog(value, onChange);
  const locked = disabled || !!verdict?.correct || isUnjudged(verdict);
  const cm = Math.max(2, Math.min(20, Math.floor(880 / unit)));
  const [ruler, setRuler] = React.useState<Place>({ x: 40, y: task === "place" ? 560 : 600, angle: 0 });
  const rule = React.useRef(ruler);
  const putRuler = (next: Place) => setRuler((rule.current = next));
  const [ink, setInk] = React.useState(stimulus.ink ?? "black");
  const [object, setObject] = React.useState(objects[0] ?? "");
  const [drag, setDrag] = React.useState<{ object: string; line: string; at: GeoPoint } | null>(null);
  const flagged = marked(verdict);

  const estimates = new Map(log.of("estimate").map((e) => [e.line as string, e.value as number]));
  const [typed, setTyped] = React.useState<Record<string, string>>({});
  const estimating = stimulus.ruler_after === "estimates" && lines.some((l) => !estimates.has(l.id));
  const ready = lines.every((l) => /^\d{1,3}(\.\d)?$/.test(typed[l.id] ?? "") && Number(typed[l.id]) <= 100);

  const segments = log.of("segment") as (GeoEvent & { a: GeoPoint; b: GeoPoint })[];
  const strokes = log.of("stroke") as (GeoEvent & { ink: string; points: [number, number][] })[];
  const drawn: [GeoPoint, GeoPoint][] = [
    ...segments.map((s): [GeoPoint, GeoPoint] => [s.a, s.b]),
    ...strokes.map((s): [GeoPoint, GeoPoint] => [strokePath(s.points)[0]!, strokePath(s.points).at(-1)!]),
  ];
  const ticks = log.of("tick") as (GeoEvent & { at: GeoPoint })[];
  const placed = new Map(
    (log.of("place") as (GeoEvent & { object: string; line: string; at: GeoPoint })[]).map((e) => [
      `${e.line} ${e.object}`,
      e,
    ]),
  );
  const measured: [GeoPoint, GeoPoint][] = [
    ...lines.map((l): [GeoPoint, GeoPoint] => [l.a, l.b]),
    ...shapes.flatMap((s) =>
      s.outline.map((p, i): [GeoPoint, GeoPoint] => [p, s.outline[(i + 1) % s.outline.length]!]),
    ),
    ...drawn,
  ];

  const onLine =
    locked || (task !== "draw" && task !== "ink_part")
      ? undefined
      : (path: GeoPoint[], pointer: string) => {
          const snapped = onEdge(path, rule.current, cm * unit);
          if (task === "draw")
            log.add(snapped ? { type: "segment", a: snapped[0], b: snapped[1] } : strokeEvent(path, "black", pointer));
          else log.add(strokeEvent(snapped ?? path, ink, pointer));
        };
  const place = (thing: string, at: GeoPoint) => {
    const row = rows.reduce((best, r) => (Math.abs(r.y - at[1]) < Math.abs(best.y - at[1]) ? r : best), rows[0]!);
    if (!row) return;
    log.add(
      { type: "place", object: thing, line: row.id, at: [Math.round(Math.max(0, Math.min(1000, at[0]))), row.y] },
      (e) => e.type === "place" && e.object === thing && e.line === row.id,
    );
  };
  const onTap = locked
    ? undefined
    : task === "draw"
      ? (at: GeoPoint) => {
          const old = ticks.find((t) => distance(t.at, at) <= 20);
          if (old) return log.remove((e) => e.seq === old.seq);
          const near = drawn.map(([a, b]) => project(at, a, b)).find((p) => p.away <= 25 && p.t >= 0 && p.t <= 1);
          if (near) log.add({ type: "tick", at: [Math.round(near.at[0]), Math.round(near.at[1])] });
        }
      : task === "place"
        ? (at: GeoPoint) => place(object, at)
        : undefined;

  const turn = (angle: number) => putRuler({ ...rule.current, angle: snapAngle(angle, measured) });
  const grab = (from: GeoPoint, target: Element) => {
    const token = target.closest("[data-token]")?.getAttribute("data-token");
    if (token && !locked) {
      const [line, thing] = token.split(" ") as [string, string];
      let moved = false;
      return (at: GeoPoint, done: boolean, cancelled?: boolean) => {
        moved ||= distance(from, at) > 12;
        if (!done) return setDrag({ object: thing, line, at });
        setDrag(null);
        if (moved && !cancelled) place(thing, at);
      };
    }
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
  };

  const box = (id: string, name: string) => (
    <AnswerBox
      key={id}
      label={name}
      value={log.inputs[id]}
      disabled={locked}
      wrong={flagged.has(id)}
      wide={id.startsWith("sum.")}
      onChange={(text) => log.setInput(id, text)}
    />
  );

  return (
    <GeoFrame
      prompt={stimulus.prompt}
      verdict={verdict}
      disabled={disabled}
      className={className}
      hint={log.full}
      onSubmit={onSubmit && !estimating ? () => onSubmit(log.now()) : undefined}
      onUndo={task === "draw" || task === "ink_part" || task === "place" ? log.undo : undefined}
      canUndo={log.canUndo}
      onClear={task === "draw" || task === "ink_part" || task === "place" ? log.clear : undefined}
      tools={
        task === "ink_part" ? (
          <ToggleGroup
            label="Colour"
            options={(stimulus.inks ?? ["black"]).map((v) => ({ value: v, label: v }))}
            value={ink}
            onChange={setInk}
          />
        ) : task === "place" ? (
          <ToggleGroup
            label="Thing to place"
            options={objects.map((v) => ({ value: v, label: v }))}
            value={object}
            onChange={setObject}
          />
        ) : undefined
      }
    >
      <Sheet
        label={label}
        epoch={log.cleared}
        minWidth={Math.min(1600, Math.ceil(32000 / unit))}
        disabled={locked}
        onLine={onLine}
        onTap={onTap}
        grab={estimating ? undefined : grab}
        ink={INK_HEX[ink]}
      >
        {lines.map((l) => (
          <g key={l.id} data-line={l.id}>
            <line
              x1={l.a[0]}
              y1={l.a[1]}
              x2={l.b[0]}
              y2={l.b[1]}
              stroke={PRINT}
              strokeWidth={flagged.has(l.id) ? 9 : 4}
              strokeLinecap="round"
              className={flagged.has(l.id) ? "beckon" : undefined}
            />
            <text x={l.a[0] - 24} y={l.a[1] + 9} textAnchor="middle" fontSize={26} fill={PRINT}>
              {l.id}
            </text>
          </g>
        ))}
        {shapes.map((s) => (
          <g key={s.id} data-shape={s.id}>
            <polygon points={svgPoints(s.outline)} fill="none" stroke={PRINT} strokeWidth={4} />
            <text x={middle(s.outline)[0]} y={middle(s.outline)[1] + 10} textAnchor="middle" fontSize={30} fill={PRINT}>
              {s.id.toUpperCase()}
            </text>
            {s.outline.map((p, i) => {
              const m = middle([p, s.outline[(i + 1) % s.outline.length]!]);
              const c = middle(s.outline);
              const out = 24 / (distance(m, c) || 1);
              return (
                <text
                  key={i}
                  x={m[0] + (m[0] - c[0]) * out}
                  y={m[1] + (m[1] - c[1]) * out + 8}
                  textAnchor="middle"
                  fontSize={22}
                  fill="#1f5fbf"
                >
                  {i + 1}
                </text>
              );
            })}
          </g>
        ))}
        {task === "place" &&
          rows.map((row) => (
            <g key={row.id} data-row={row.id} className={flagged.has(row.id) ? "beckon" : undefined}>
              <line x1={20} x2={980} y1={row.y} y2={row.y} stroke={PRINT} strokeWidth={flagged.has(row.id) ? 7 : 3} />
              <circle cx={stimulus.origin![0]} cy={row.y} r={8} fill={PRINT} />
              <text x={stimulus.origin![0]} y={row.y + 38} textAnchor="middle" fontSize={22} fill={PRINT}>
                {stimulus.name}
              </text>
              {objects.map((thing, i) => {
                const at =
                  drag?.line === row.id && drag.object === thing ? drag.at : placed.get(`${row.id} ${thing}`)?.at;
                if (!at) return null;
                const [x, y] = at;
                return (
                  <g key={thing} data-token={`${row.id} ${thing}`} className="cursor-grab">
                    <line x1={x} x2={x} y1={y - 16} y2={y + 16} stroke="#1f5fbf" strokeWidth={5} />
                    <circle cx={x} cy={y - 34 - (i % 2) * 40} r={20} fill="#dbeafe" stroke="#1f5fbf" strokeWidth={3} />
                    <text x={x} y={y - 27 - (i % 2) * 40} textAnchor="middle" fontSize={20} fill={PRINT}>
                      {thing[0]!.toUpperCase()}
                    </text>
                  </g>
                );
              })}
            </g>
          ))}
        {segments.map((s) => (
          <line
            key={s.seq}
            data-drawn
            x1={s.a[0]}
            y1={s.a[1]}
            x2={s.b[0]}
            y2={s.b[1]}
            stroke={PRINT}
            strokeWidth={5}
            strokeLinecap="round"
          />
        ))}
        {strokes.map((s) => (
          <polyline
            key={s.seq}
            data-drawn
            points={svgPoints(strokePath(s.points))}
            fill="none"
            stroke={INK_HEX[s.ink] ?? PRINT}
            strokeWidth={task === "ink_part" ? 10 : 5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
        {ticks.map((t) => (
          <circle key={t.seq} data-tick cx={t.at[0]} cy={t.at[1]} r={9} fill="#fff" stroke={PRINT} strokeWidth={4} />
        ))}
        {!estimating && (
          <RulerArt
            place={ruler}
            unit={unit}
            cm={cm}
            live={!locked}
            onMove={(dx, dy) => putRuler({ ...rule.current, x: rule.current.x + dx, y: rule.current.y + dy })}
            onTurn={(d) => turn(rule.current.angle + d)}
          />
        )}
      </Sheet>
      {task === "estimate_measure" && (
        <div className="grid justify-center gap-2">
          {lines.map((l) =>
            estimating ? (
              <AnswerBox
                key={l.id}
                label={`Estimate of line ${l.id}, in cm`}
                value={typed[l.id]}
                disabled={locked}
                onChange={(text) => setTyped((t) => ({ ...t, [l.id]: text }))}
              />
            ) : (
              <div key={l.id} className="flex flex-wrap items-center gap-3">
                <span className="type-body-sm tabular-nums">
                  Line {l.id}: estimate {estimates.get(l.id)} cm
                </span>
                {box(`len.${l.id}`, `Line ${l.id} measured`)}
                {box(`diff.${l.id}`, `Line ${l.id} difference`)}
              </div>
            ),
          )}
          {estimating && !locked && (
            <Button
              variant="default"
              disabled={!ready}
              onPress={() => log.add(lines.map((l) => ({ type: "estimate", line: l.id, value: Number(typed[l.id]) })))}
            >
              <Lock aria-hidden />
              Lock my estimates
            </Button>
          )}
        </div>
      )}
      {task === "perimeter" && (
        <div className="grid justify-center gap-2">
          {shapes.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center gap-3">
              {s.outline.map((_, i) => box(`len.${s.id}.${i + 1}`, `${s.id.toUpperCase()} side ${i + 1}`))}
              {box(`sum.${s.id}`, `${s.id.toUpperCase()} all the way round`)}
            </div>
          ))}
        </div>
      )}
      {stimulus.part_box && <div className="flex justify-center">{box("part", "Length of one part, in cm")}</div>}
      {task === "place" && (
        <div className="flex flex-wrap justify-center gap-3">
          {(stimulus.ask ?? []).map((k) => box(k, k === "nearest" ? "Nearest, in cm" : "Furthest, in cm"))}
        </div>
      )}
    </GeoFrame>
  );
}

/** A centimetre ruler to drag and turn over lines and shapes, to draw, tick, colour and place with; it never marks. */
export function RulerBoard(props: RulerBoardProps) {
  return <Question key={JSON.stringify(props.stimulus)} {...props} />;
}
