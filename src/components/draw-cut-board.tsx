import * as React from "react";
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

// Draw and cut (`strata.maths.draw_cut@1`): straight sides between dots, straight cuts across a shape, and edges gone
// over in an ink. Shaped that way because:
// - A side is a `segment` with its ends already on dots: drag from dot to dot, or tap one dot and then the next.
// - A cut is sent as the stroke that was drawn, so the server can tell a bent one; the pieces drawn here (to colour one,
//   and to drift apart once right) are only a picture of it.
// - Edges are pencilled by hand; each also has a button for the keyboard, since a curved one cannot be drawn with it.

type Segment = readonly [GeoPoint, GeoPoint];

/** `strata.maths.draw_cut@1` stimulus, in the sheet's 1000 by 700. */
export type DrawCutStimulus = {
  kind: "draw_cut";
  task: "shape" | "cut" | "edges";
  prompt: string;
  instruction?: string;
  inks?: readonly string[];
  snap?: number;
  grid?: { cols: number; rows: number; kind: "dots" | "squares"; origin: GeoPoint; step: number };
  items?: readonly {
    id: string;
    colour?: string;
    given?: readonly Segment[];
    outline?: readonly GeoPoint[];
    circle?: { center: GeoPoint; r: number };
    boxes?: readonly string[];
  }[];
  edges?: readonly { id: string; shape: string; path: readonly GeoPoint[] }[];
  max_cuts?: number;
  shade?: "none" | "square" | "triangle";
};

/** Props of `DrawCutBoard`. */
export type DrawCutBoardProps = {
  stimulus: DrawCutStimulus;
  value?: GeoResponse;
  onChange?: (response: GeoResponse) => void;
  onSubmit?: (response: GeoResponse) => void;
  verdict?: ExerciseVerdict | null;
  disabled?: boolean;
  label?: string;
  className?: string;
};

type Item = NonNullable<DrawCutStimulus["items"]>[number];
type Line = { seq: number; item?: string; path: GeoPoint[] };

function outlineOf(item: Item): GeoPoint[] {
  if (item.outline) return [...item.outline];
  const { center, r } = item.circle!;
  return Array.from({ length: 90 }, (_, i) => [
    center[0] + r * Math.cos((i * Math.PI) / 45),
    center[1] + r * Math.sin((i * Math.PI) / 45),
  ]);
}

function inside([x, y]: GeoPoint, poly: readonly GeoPoint[]): boolean {
  let found = false;
  poly.forEach(([x1, y1], i) => {
    const [x2, y2] = poly[(i + 1) % poly.length]!;
    if (y1 > y !== y2 > y && x < x1 + ((x2 - x1) * (y - y1)) / (y2 - y1)) found = !found;
  });
  return found;
}

/** Whether a stroke cuts a shape: it ends up mostly inside, or crosses it from side to side. */
function cuts([a, b]: Segment, outline: readonly GeoPoint[]): boolean {
  const side = (p: GeoPoint, q: GeoPoint, r: GeoPoint) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const crossed = outline.filter((c, i) => {
    const d = outline[(i + 1) % outline.length]!;
    return side(a, b, c) * side(a, b, d) <= 0 && side(c, d, a) * side(c, d, b) <= 0;
  });
  return crossed.length >= 2 || inside(middle([a, b]), outline);
}

/** A convex shape cut along the lines through each cut's ends. */
export function cutPieces(outline: readonly GeoPoint[], cuts: readonly Segment[]): GeoPoint[][] {
  let pieces: GeoPoint[][] = [[...outline]];
  for (const [a, b] of cuts) {
    const side = (p: GeoPoint) => ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / distance(a, b);
    pieces = pieces.flatMap((piece) => {
      const sides = piece.map(side);
      if (Math.max(...sides) <= 1 || Math.min(...sides) >= -1) return [piece];
      const halves: GeoPoint[][] = [[], []];
      piece.forEach((p, i) => {
        const q = piece[(i + 1) % piece.length]!;
        const s = sides[i]!;
        const t = sides[(i + 1) % piece.length]!;
        if (s >= 0) halves[0]!.push(p);
        if (s <= 0) halves[1]!.push(p);
        if (s * t < 0) {
          const hit: GeoPoint = [p[0] + ((q[0] - p[0]) * s) / (s - t), p[1] + ((q[1] - p[1]) * s) / (s - t)];
          halves[0]!.push(hit);
          halves[1]!.push(hit);
        }
      });
      return halves;
    });
  }
  return pieces;
}

function Question({
  stimulus,
  value,
  onChange,
  onSubmit,
  verdict,
  disabled = false,
  label = "Drawing sheet",
  className,
}: DrawCutBoardProps) {
  const { task, items = [], edges = [], grid } = stimulus;
  const log = useGeoLog(value, onChange);
  const locked = disabled || !!verdict?.correct || isUnjudged(verdict);
  const inks = stimulus.inks ?? ["black"];
  const [ink, setInk] = React.useState(inks[0]!);
  const [figure, setFigure] = React.useState(items[0]?.id ?? "");
  const [mode, setMode] = React.useState("cut");
  const [from, setFrom] = React.useState<GeoPoint | null>(null);
  const [chosen, setChosen] = React.useState<number | null>(null);
  const flagged = marked(verdict);
  const shade = !!stimulus.shade && stimulus.shade !== "none";

  const segments = log.of("segment") as (GeoEvent & { item?: string; a: GeoPoint; b: GeoPoint })[];
  const strokes = log.of("stroke") as (GeoEvent & { ink: string; points: [number, number][] })[];
  const fills = log.of("fill") as (GeoEvent & { item: string; at: GeoPoint })[];
  const lines: Line[] = [
    ...segments.map((s) => ({ seq: s.seq, item: s.item, path: [s.a, s.b] })),
    ...(task === "cut" ? strokes.map((s) => ({ seq: s.seq, path: strokePath(s.points) })) : []),
  ];
  const cutsOf = (item: Item, outline: GeoPoint[]) =>
    lines
      .filter((l) => l.item === item.id || (!l.item && cuts([l.path[0]!, l.path.at(-1)!], outline)))
      .map((l): Segment => [l.path[0]!, l.path.at(-1)!]);

  const dot = (p: GeoPoint): GeoPoint => {
    const { origin, step, cols, rows } = grid!;
    const near = (v: number, o: number, n: number) => o + Math.max(0, Math.min(n, Math.round((v - o) / step))) * step;
    return [near(p[0], origin[0], cols), near(p[1], origin[1], rows)];
  };
  const join = (a: GeoPoint, b: GeoPoint) => {
    setFrom(null);
    if (distance(a, b) < 1) return;
    log.add({ type: "segment", item: figure, a, b });
  };
  const select = (at: GeoPoint) => {
    const hit = lines.find((l) => project(at, l.path[0]!, l.path.at(-1)!).away <= 16 && between(at, l.path));
    setChosen(hit ? hit.seq : null);
    return !!hit;
  };
  const between = (at: GeoPoint, path: GeoPoint[]) => {
    const { t } = project(at, path[0]!, path.at(-1)!);
    return t >= 0 && t <= 1;
  };

  const onLine = (path: GeoPoint[], pointer: string) => {
    setChosen(null);
    if (task === "shape") join(dot(path[0]!), dot(path.at(-1)!));
    else if (task === "cut") {
      if (mode === "cut" && distance(path[0]!, path.at(-1)!) >= 20) log.add(strokeEvent(path, "black", pointer));
    } else log.add(strokeEvent(path, ink, pointer));
  };
  const onTap = (at: GeoPoint) => {
    setChosen(null);
    if (task === "shape") {
      const near = dot(at);
      // Between dots, a tap on a side picks it.
      if (distance(at, near) > grid!.step * 0.3 && select(at)) return setFrom(null);
      if (from) join(from, near);
      else setFrom(near);
    } else if (task === "cut") {
      if (mode === "cut") return void select(at);
      for (const item of items) {
        const outline = outlineOf(item);
        if (!inside(at, outline)) continue;
        const piece = cutPieces(outline, cutsOf(item, outline)).find((p) => inside(at, p)) ?? outline;
        const same = fills.find((f) => f.item === item.id && inside(f.at, piece));
        const point: GeoPoint = [Math.round(at[0]), Math.round(at[1])];
        if (same) log.remove((e) => e.seq === same.seq);
        else log.add({ type: "fill", item: item.id, at: point }, (e) => e.type === "fill" && e.item === item.id);
      }
    }
  };
  const step = task === "shape" ? grid!.step : 20;
  const start: GeoPoint = task === "shape" ? grid!.origin : [500, 350];
  const minWidth = task === "shape" ? Math.min(1400, Math.ceil(32000 / grid!.step)) : 480;

  return (
    <GeoFrame
      prompt={stimulus.prompt}
      verdict={verdict}
      disabled={disabled}
      className={className}
      onSubmit={onSubmit && (() => onSubmit(log.now()))}
      onUndo={log.undo}
      canUndo={log.canUndo}
      onClear={() => {
        setFrom(null);
        setChosen(null);
        log.clear();
      }}
      hint={log.full}
      onRemove={
        chosen === null
          ? undefined
          : () => {
              log.remove((e) => e.seq === chosen);
              setChosen(null);
            }
      }
      removeLabel="Remove the line"
      tools={
        task === "shape" && items.length > 1 ? (
          <ToggleGroup
            label="Shape being drawn"
            options={items.map((i) => ({ value: i.id, label: `Shape ${i.id}` }))}
            value={figure}
            onChange={(v) => {
              setFigure(v);
              setFrom(null);
            }}
          />
        ) : task === "cut" && shade ? (
          <ToggleGroup
            label="Tool"
            options={[
              { value: "cut", label: "Cut" },
              { value: "colour", label: "Colour a piece" },
            ]}
            value={mode}
            onChange={setMode}
          />
        ) : task === "edges" ? (
          <ToggleGroup
            label="Colour"
            options={inks.map((v) => ({ value: v, label: v }))}
            value={ink}
            onChange={setInk}
          />
        ) : undefined
      }
    >
      <Sheet
        label={label}
        epoch={log.cleared}
        disabled={locked}
        minWidth={minWidth}
        step={step}
        start={start}
        ink={task === "edges" ? INK_HEX[ink] : PRINT}
        onLine={onLine}
        onTap={onTap}
      >
        {task === "shape" && (
          <g data-grid>
            {grid!.kind === "squares" &&
              Array.from({ length: grid!.cols + 1 }, (_, c) => (
                <line
                  key={`c${c}`}
                  x1={grid!.origin[0] + c * grid!.step}
                  x2={grid!.origin[0] + c * grid!.step}
                  y1={grid!.origin[1]}
                  y2={grid!.origin[1] + grid!.rows * grid!.step}
                  stroke="#c7cbd1"
                />
              ))}
            {grid!.kind === "squares" &&
              Array.from({ length: grid!.rows + 1 }, (_, r) => (
                <line
                  key={`r${r}`}
                  y1={grid!.origin[1] + r * grid!.step}
                  y2={grid!.origin[1] + r * grid!.step}
                  x1={grid!.origin[0]}
                  x2={grid!.origin[0] + grid!.cols * grid!.step}
                  stroke="#c7cbd1"
                />
              ))}
            {Array.from({ length: (grid!.cols + 1) * (grid!.rows + 1) }, (_, i) => (
              <circle
                key={i}
                cx={grid!.origin[0] + (i % (grid!.cols + 1)) * grid!.step}
                cy={grid!.origin[1] + Math.floor(i / (grid!.cols + 1)) * grid!.step}
                r={4}
                fill="#6b7280"
              />
            ))}
          </g>
        )}
        {task === "shape" &&
          items.flatMap((item) =>
            (item.given ?? []).map(([a, b], i) => (
              <line
                key={`${item.id}-${i}`}
                data-given
                x1={a[0]}
                y1={a[1]}
                x2={b[0]}
                y2={b[1]}
                stroke={PRINT}
                strokeWidth={8}
                strokeLinecap="round"
              />
            )),
          )}
        {task === "cut" &&
          items.map((item) => {
            const outline = outlineOf(item);
            const pieces = cutPieces(outline, cutsOf(item, outline));
            const centre = middle(outline);
            const coloured = fills.filter((f) => f.item === item.id).map((f) => f.at);
            return (
              <g key={item.id} data-item={item.id} className={flagged.has(item.id) ? "beckon" : undefined}>
                {pieces.map((piece, i) => {
                  const c = middle(piece);
                  const apart = verdict?.correct ? 40 / (distance(c, centre) || 40) : 0;
                  const dx = (c[0] - centre[0]) * apart;
                  const dy = (c[1] - centre[1]) * apart;
                  return (
                    <polygon
                      key={i}
                      data-piece
                      data-coloured={coloured.some((p) => inside(p, piece)) || undefined}
                      points={svgPoints(piece.map(([x, y]) => [x + dx, y + dy]))}
                      fill={coloured.some((p) => inside(p, piece)) ? "#93c5fd" : "#fef9ee"}
                      stroke={flagged.has(item.id) ? "#d92d20" : PRINT}
                      strokeWidth={4}
                      strokeLinejoin="round"
                      className={apart ? "slide-home" : undefined}
                      style={
                        apart ? ({ "--from-x": `${-dx}px`, "--from-y": `${-dy}px` } as React.CSSProperties) : undefined
                      }
                    />
                  );
                })}
              </g>
            );
          })}
        {edges.map((edge) => (
          <polyline
            key={edge.id}
            data-edge={edge.id}
            points={svgPoints(edge.path)}
            fill="none"
            stroke="#9ca3af"
            strokeWidth={flagged.has(edge.shape) ? 9 : 5}
            strokeLinecap="round"
          />
        ))}
        {task === "edges" &&
          !locked &&
          edges.map((edge, i) => (
            <polyline
              key={edge.id}
              role="button"
              tabIndex={0}
              aria-label={`Colour side ${edges.slice(0, i).filter((e) => e.shape === edge.shape).length + 1} of shape ${edge.shape} ${ink}`}
              points={svgPoints(edge.path)}
              fill="none"
              stroke="transparent"
              strokeWidth={10}
              pointerEvents="none"
              className="focus-visible:stroke-ring focus-visible:outline-none"
              onClick={(e) => e.detail === 0 && log.add(strokeEvent(edge.path, ink, "mouse"))}
              onKeyDown={(e) => {
                if (e.key !== "Enter" && e.key !== " ") return;
                e.preventDefault();
                log.add(strokeEvent(edge.path, ink, "mouse"));
              }}
            />
          ))}
        {(task === "cut" ? [] : strokes).map((s) => (
          <polyline
            key={s.seq}
            data-drawn
            points={svgPoints(strokePath(s.points))}
            fill="none"
            stroke={INK_HEX[s.ink] ?? PRINT}
            strokeWidth={8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
        {lines.map((l) => (
          <polyline
            key={l.seq}
            data-drawn
            points={svgPoints(l.path)}
            fill="none"
            stroke={chosen === l.seq ? "#1f5fbf" : PRINT}
            strokeWidth={chosen === l.seq ? 10 : 5}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={task === "cut" && verdict?.correct ? 0 : 1}
          />
        ))}
        {from && <circle data-from cx={from[0]} cy={from[1]} r={12} fill="none" stroke="#1f5fbf" strokeWidth={4} />}
      </Sheet>
      {items.some((i) => i.boxes) && (
        <div className="flex flex-wrap justify-center gap-3">
          {items.flatMap((item) =>
            (item.boxes ?? []).map((id, n) => (
              <AnswerBox
                key={id}
                label={`${items.length > 1 ? `Shape ${item.id}, piece` : "Piece"} ${n + 1}, in cm`}
                value={log.inputs[id]}
                disabled={locked}
                wrong={flagged.has(item.id)}
                onChange={(text) => log.setInput(id, text)}
              />
            )),
          )}
        </div>
      )}
    </GeoFrame>
  );
}

/** Dots to join, shapes to cut and edges to colour; it reports a `canvas` response and never marks it. */
export function DrawCutBoard(props: DrawCutBoardProps) {
  return <Question key={JSON.stringify(props.stimulus)} {...props} />;
}
