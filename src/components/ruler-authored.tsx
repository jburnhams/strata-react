import * as React from "react";
import { Lock } from "lucide-react";
import { Button } from "./button";
import { Input, NativeSelect } from "./field";
import {
  distance,
  GeoFrame,
  type GeoEvent,
  type GeoPoint,
  INK_HEX,
  marked,
  PRINT,
  project,
  Sheet,
  strokeEvent,
  strokePath,
  svgPoints,
  useGeoLog,
} from "./geo-sheet";
import { useRuler } from "./ruler-art";
import type { RulerBoardProps } from "./ruler-board";
import { ToggleGroup } from "./toggle";
import { cn } from "../lib/utils";
import { isUnjudged } from "../lib/verdict";

// The authored questions of `strata.maths.ruler@1`: measure a figure, draw several stated lines, mark points. Shaped
// that way because:
// - The stimulus carries only what is on the paper, so the board never knows a length, a target or a right choice.
// - A box that has a place (`at`) sits there on the paper, as an HTML field over it, so it stays a usable size.
// - What is typed is sent as typed ("43 mm", "12 km 800 m"): the server reads the units.
// - An estimate is locked into the log before the ruler shows, and nothing here takes it back.
// - Ticks snap to a figure's line so a finger can land on it; joins snap to the dots they run between.

/** The drawn figure of an authored question. */
export type RulerFigure = {
  paths?: readonly {
    id: string;
    points: readonly GeoPoint[];
    closed?: boolean;
    style?: "solid" | "dashed" | "dotted" | "none";
  }[];
  labels?: readonly { text: string; at: GeoPoint }[];
  picture?: string;
  alt?: string;
};

/** One answer box. */
export type RulerBox = {
  id: string;
  label?: string;
  at?: GeoPoint;
  unit?: string;
  type_unit?: boolean;
  estimate?: boolean;
  choices?: readonly string[];
};

/** One line to draw (or, `printed`, to colour) in its own band of the sheet. */
export type RulerDrawLine = {
  id: string;
  zone: readonly [number, number];
  label?: string;
  printed?: { a: GeoPoint; b: GeoPoint };
  written?: "mm" | "cm";
  ticks?: boolean;
};

const BLUE = "#1f5fbf";
const WRONG = INK_HEX.red!;
/** How near a tap or a line's end must be to take hold. */
const NEAR = 20;
const UNITS: Record<string, string> = { mm2: "mm²", cm2: "cm²", m2: "m²" };
const unitWords = (unit?: string) => (unit ? (UNITS[unit] ?? unit) : "");
const whole = ([x, y]: GeoPoint): GeoPoint => [
  Math.round(Math.max(0, Math.min(1000, x))),
  Math.round(Math.max(0, Math.min(700, y))),
];
const sides = (points: readonly GeoPoint[], closed?: boolean): [GeoPoint, GeoPoint][] =>
  points.slice(0, closed ? points.length : -1).map((p, i) => [p, points[(i + 1) % points.length]!]);

type Stamp = GeoEvent & { object: string; at: GeoPoint };

export function RulerAuthored({
  stimulus,
  value,
  onChange,
  onSubmit,
  verdict,
  disabled = false,
  label = "Ruler sheet",
  className,
  art,
}: RulerBoardProps) {
  const { task, figure = {}, boxes = [], points = [], marks = [], units_per_cm: unit } = stimulus;
  const bands = stimulus.lines_to_draw ?? [];
  const paths = figure.paths ?? [];
  const log = useGeoLog(value, onChange);
  const locked = disabled || !!verdict?.correct || isUnjudged(verdict);
  const flagged = marked(verdict);

  const estimates = new Map(log.of("estimate").map((e) => [e.line as string, e.value as number]));
  const guesses = boxes.filter((b) => b.estimate);
  const [typed, setTyped] = React.useState<Record<string, string>>({});
  const estimating = stimulus.ruler_after === "estimates" && guesses.some((b) => !estimates.has(b.id));
  // A locked estimate cannot be corrected, so only a number as a whole is taken; a choice may name its unit.
  const guess = (b: RulerBox) => {
    const raw = (typed[b.id] ?? "").trim().replace(",", ".");
    if (b.choices?.length) return Number.parseFloat(raw);
    return /^\d+(\.\d+)?$/.test(raw) ? Number(raw) : Number.NaN;
  };
  const ready = guesses.every((b) => guess(b) >= 0 && guess(b) <= 1e6);

  const stamped = marks.filter((m) => m.label);
  const tools = [
    ...stamped.map((m) => ({ value: m.id, label: m.label! })),
    ...(stamped.length < marks.length ? [{ value: ".tick", label: "Tick" }] : []),
    ...(stimulus.join ? [{ value: ".line", label: "Line" }] : []),
  ];
  const [tool, setTool] = React.useState(tools[0]?.value ?? ".tick");
  // With every line printed there is nothing to draw, so no pencil is offered beside the colours.
  const colourOnly = bands.length > 0 && bands.every((b) => b.printed);
  const inks = bands.length ? (stimulus.inks ?? ["black"]).filter((v) => !colourOnly || v !== "black") : ["black"];
  const [ink, setInk] = React.useState(inks[0] ?? "black");

  const segments = log.of("segment") as (GeoEvent & { a: GeoPoint; b: GeoPoint })[];
  const strokes = log.of("stroke") as (GeoEvent & { ink: string; points: [number, number][] })[];
  const ticks = log.of("tick") as (GeoEvent & { at: GeoPoint })[];
  const stamps = new Map((log.of("place") as Stamp[]).map((e) => [e.object, e]));
  const [drag, setDrag] = React.useState<{ object: string; at: GeoPoint } | null>(null);

  const pencil: [GeoPoint, GeoPoint][] = [
    ...segments.map((s): [GeoPoint, GeoPoint] => [s.a, s.b]),
    ...strokes
      .filter((s) => s.ink === "black")
      .map((s): [GeoPoint, GeoPoint] => [strokePath(s.points)[0]!, strokePath(s.points).at(-1)!]),
  ];
  const figureSides = paths.flatMap((p) => sides(p.points, p.closed));
  const printed = bands.flatMap((b) => (b.printed ? [[b.printed.a, b.printed.b] as [GeoPoint, GeoPoint]] : []));
  const ruler = useRuler(unit, 600, [...figureSides, ...printed, ...pencil]);

  const dots = [...points.map((p) => p.at), ...[...stamps.values()].map((s) => s.at)];
  const dot = (at: GeoPoint) => dots.find((d) => distance(d, at) <= NEAR);
  const joining = task === "mark" && tool === ".line";
  const drawing = !locked && !estimating && (bands.length > 0 || joining);
  const onLine = drawing
    ? (path: GeoPoint[], pointer: string) => {
        if (ink !== "black") return log.add(strokeEvent(ruler.snap(path) ?? path, ink, pointer));
        const [a, b] = joining ? [dot(path[0]!), dot(path.at(-1)!)] : [];
        const ends = a && b && a !== b ? [a, b] : ruler.snap(path);
        log.add(ends ? { type: "segment", a: ends[0], b: ends[1] } : strokeEvent(path, "black", pointer));
      }
    : undefined;

  /** The nearest point of any of these lines, within reach. */
  const onto = (at: GeoPoint, lines: readonly (readonly [GeoPoint, GeoPoint])[]) =>
    lines
      .map(([a, b]) => project(at, a, b))
      .filter((p) => p.t >= 0 && p.t <= 1 && p.away <= NEAR)
      .sort((a, b) => a.away - b.away)[0]?.at;
  const tick = (at: GeoPoint) => {
    const old = ticks.find((t) => distance(t.at, at) <= NEAR);
    if (old) return log.remove((e) => e.seq === old.seq);
    if (task === "mark") return log.add({ type: "tick", at: whole(onto(at, figureSides) ?? at) });
    // On a band's line that is to be marked, and only there.
    const open = bands.filter((b) => b.ticks);
    const lines = [
      ...open.flatMap((b) => (b.printed ? [[b.printed.a, b.printed.b] as [GeoPoint, GeoPoint]] : [])),
      ...pencil.filter(([a, b]) => open.some((o) => (a[1] + b[1]) / 2 >= o.zone[0] && (a[1] + b[1]) / 2 < o.zone[1])),
    ];
    const found = onto(at, lines);
    if (found) log.add({ type: "tick", at: whole(found) });
  };
  const place = (object: string, at: GeoPoint) =>
    log.add({ type: "place", object, at: whole(at) }, (e) => e.type === "place" && e.object === object);
  const onTap =
    locked || estimating || joining || (task !== "mark" && !bands.some((b) => b.ticks))
      ? undefined
      : (at: GeoPoint) => (task === "mark" && tool !== ".tick" ? place(tool, at) : tick(at));

  const grab = (from: GeoPoint, target: Element) => {
    const object = target.closest("[data-stamp]")?.getAttribute("data-stamp");
    if (object && !locked && !joining) {
      let moved = false;
      return (at: GeoPoint, done: boolean, cancelled?: boolean) => {
        moved ||= distance(from, at) > 12;
        if (!done) return setDrag({ object, at });
        setDrag(null);
        if (moved && !cancelled) place(object, at);
      };
    }
    return ruler.grab(from, target);
  };

  const nameOf = (b: RulerBox) => b.label ?? (boxes.length > 1 ? `Answer ${boxes.indexOf(b) + 1}` : "Answer");
  const field = (b: RulerBox, onPaper: boolean) => {
    const guessing = b.estimate && estimating;
    const name = b.estimate ? `Estimate: ${nameOf(b)}` : nameOf(b);
    // Choices that already say their unit ("7 cm") are not given it twice.
    const unitText = b.choices?.some((c) => /[a-z]/i.test(c)) ? "" : unitWords(b.unit);
    const shown = onPaper ? b.label : name;
    const wrong = flagged.has(b.id) || undefined;
    const spoken = unitText ? `${name}, in ${unitText}` : name;
    // A locked estimate has no control for a label to name.
    const Wrap = b.estimate && !estimating ? "span" : "label";
    const current = guessing ? (typed[b.id] ?? "") : String(log.inputs[b.id] ?? "");
    const set = (text: string) =>
      guessing ? setTyped((t) => ({ ...t, [b.id]: text })) : log.setInput(b.id, text, true);
    return (
      <Wrap className="inline-flex items-center gap-2 type-label whitespace-nowrap">
        {shown}
        {b.estimate && !estimating ? (
          <span data-estimate className={cn("tabular-nums", wrong && "text-danger")}>
            {onPaper && "estimate "}
            {estimates.get(b.id) ?? "–"} {unitText}
          </span>
        ) : (
          <>
            {b.choices?.length ? (
              <NativeSelect
                size="sm"
                aria-label={spoken}
                aria-invalid={wrong}
                className="w-auto"
                disabled={locked}
                value={current}
                onChange={(e) => set(e.target.value)}
              >
                <option value="">Choose</option>
                {b.choices.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </NativeSelect>
            ) : (
              <Input
                size="sm"
                aria-label={spoken}
                aria-invalid={wrong}
                inputMode={b.unit && !b.type_unit ? "decimal" : "text"}
                autoComplete="off"
                className={b.unit ? "w-20" : "w-32"}
                maxLength={60}
                disabled={locked}
                value={current}
                onChange={(e) => set(e.target.value)}
              />
            )}
            {unitText}
          </>
        )}
      </Wrap>
    );
  };
  // Until the estimates are in there is nothing else to fill.
  const shownBoxes = estimating ? guesses : boxes;
  const overlay = shownBoxes
    .filter((b) => b.at)
    .map((b) => (
      <div
        key={b.id}
        data-box={b.id}
        className="absolute -translate-x-1/2 -translate-y-1/2 rounded-control border border-border bg-card px-2 py-1 text-card-foreground"
        style={{ left: `${b.at![0] / 10}%`, top: `${b.at![1] / 7}%` }}
      >
        {field(b, true)}
      </div>
    ));
  const below = shownBoxes.filter((b) => !b.at);
  const written = bands.filter((b) => b.written);
  const bandName = (b: RulerDrawLine) => b.label ?? (bands.length > 1 ? `Line ${bands.indexOf(b) + 1}` : undefined);

  const src = figure.picture ? art?.(figure.picture) : undefined;
  const hasDrawing = task === "mark" || bands.length > 0;
  return (
    <GeoFrame
      prompt={stimulus.prompt}
      verdict={verdict}
      disabled={disabled}
      className={className}
      hint={log.full}
      onSubmit={onSubmit && !estimating ? () => onSubmit(log.now()) : undefined}
      onUndo={hasDrawing && !estimating ? log.undo : undefined}
      canUndo={log.canUndo}
      onClear={hasDrawing && !estimating ? log.clear : undefined}
      tools={
        estimating ? undefined : (
          <>
            {task === "mark" && tools.length > 1 && (
              <ToggleGroup label="What to put down" options={tools} value={tool} onChange={setTool} />
            )}
            {bands.length > 0 && inks.length > 1 && (
              <ToggleGroup
                label="Colour"
                options={inks.map((v) => ({ value: v, label: v }))}
                value={ink}
                onChange={setInk}
              />
            )}
          </>
        )
      }
    >
      {figure.alt && <p className="sr-only">{figure.alt}</p>}
      <Sheet
        label={label}
        epoch={log.cleared}
        minWidth={Math.min(1600, Math.ceil(32000 / unit))}
        disabled={locked}
        onLine={onLine}
        onTap={onTap}
        grab={estimating ? undefined : grab}
        ink={INK_HEX[ink]}
        overlay={overlay}
      >
        {src && <image data-picture href={src} x={0} y={0} width={1000} height={700} />}
        {paths.map((p) => {
          // Without the app's art the lines it would have drawn are drawn here.
          if (p.style === "none" && src) return null;
          const Shape = p.closed ? "polygon" : "polyline";
          return (
            <Shape
              key={p.id}
              data-path={p.id}
              points={svgPoints(p.points)}
              fill="none"
              stroke={PRINT}
              strokeWidth={4}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={p.style === "dashed" ? "16 12" : p.style === "dotted" ? "1 12" : undefined}
            />
          );
        })}
        {figure.labels?.map((l, i) => (
          <text key={i} x={l.at[0]} y={l.at[1] + 9} textAnchor="middle" fontSize={26} fill={PRINT}>
            {l.text}
          </text>
        ))}
        {bands.map((b, i) => {
          const wrong =
            [b.id, `ticks.${b.id}`, `fill.${b.id}`].some((id) => flagged.has(id)) || flagged.has("distinct");
          return (
            <g key={b.id} data-band={b.id}>
              {i > 0 && <line x1={0} x2={1000} y1={b.zone[0]} y2={b.zone[0]} stroke="#b9b9c3" strokeDasharray="6 8" />}
              {wrong && (
                <rect
                  data-wrong
                  className="beckon"
                  x={6}
                  y={b.zone[0] + 6}
                  width={988}
                  height={b.zone[1] - b.zone[0] - 12}
                  rx={10}
                  fill="none"
                  stroke={WRONG}
                  strokeWidth={4}
                />
              )}
              <text x={20} y={b.zone[0] + 34} fontSize={24} fill={PRINT}>
                {bandName(b)}
              </text>
              {b.printed && (
                <line
                  x1={b.printed.a[0]}
                  y1={b.printed.a[1]}
                  x2={b.printed.b[0]}
                  y2={b.printed.b[1]}
                  stroke={PRINT}
                  strokeWidth={4}
                  strokeLinecap="round"
                />
              )}
            </g>
          );
        })}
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
            strokeWidth={s.ink === "black" ? 5 : 10}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
        {points.map((p) => {
          const wrong = [...flagged].some((id) => id.startsWith("join.") && id.split(".").includes(p.id));
          return (
            <g key={p.id} data-point={p.id}>
              <circle cx={p.at[0]} cy={p.at[1]} r={8} fill={wrong ? WRONG : PRINT} />
              <text x={p.at[0]} y={p.at[1] + 36} textAnchor="middle" fontSize={24} fill={PRINT}>
                {p.label}
              </text>
            </g>
          );
        })}
        {ticks.map((t) => (
          <circle key={t.seq} data-tick cx={t.at[0]} cy={t.at[1]} r={9} fill="#fff" stroke={PRINT} strokeWidth={4} />
        ))}
        {!estimating && ruler.art(!locked)}
        {/* Above the ruler, so a stamp beside it can still be taken hold of. */}
        {stamped.map((m) => {
          const at = drag?.object === m.id ? drag.at : stamps.get(m.id)?.at;
          if (!at) return null;
          const wrong =
            flagged.has(m.id) || [...flagged].some((id) => id.startsWith("join.") && id.split(".").includes(m.id));
          const colour = wrong ? WRONG : BLUE;
          return (
            <g key={m.id} data-stamp={m.id} className={cn("cursor-grab", wrong && "beckon")}>
              <line x1={at[0]} x2={at[0]} y1={at[1]} y2={at[1] - 26} stroke={colour} strokeWidth={4} />
              <circle cx={at[0]} cy={at[1]} r={8} fill={colour} />
              <text
                x={at[0]}
                y={at[1] - 34}
                textAnchor="middle"
                fontSize={24}
                fill={colour}
                stroke="#fff"
                strokeWidth={5}
                paintOrder="stroke"
              >
                {m.label}
              </text>
            </g>
          );
        })}
      </Sheet>
      {(below.length > 0 || (!estimating && written.length > 0)) && (
        <div className="flex flex-wrap justify-center gap-3">
          {below.map((b) => (
            <React.Fragment key={b.id}>{field(b, false)}</React.Fragment>
          ))}
          {!estimating &&
            written.map((b) => (
              <React.Fragment key={b.id}>
                {field({ id: `len.${b.id}`, label: `Length of ${bandName(b) ?? "your line"}`, unit: b.written }, false)}
              </React.Fragment>
            ))}
        </div>
      )}
      {estimating && !locked && (
        <div className="flex justify-center">
          <Button
            variant="default"
            disabled={!ready}
            onPress={() =>
              log.add(
                guesses.map((b) => ({ type: "estimate", line: b.id, value: guess(b) })),
                undefined,
                false,
              )
            }
          >
            <Lock aria-hidden />
            Lock my estimates
          </Button>
        </div>
      )}
    </GeoFrame>
  );
}
