import * as React from "react";
import { chartColour } from "../lib/eval-charts";
import { format } from "../lib/format";
import { cn } from "../lib/utils";
import { DataTable, type Column } from "./data-table";

// A radar of shares (0..1) across named axes, several series, with the numbers as a table beside it (issue #465,
// from an app comparing profiles that each add up on a few shared dimensions; prototype in agent-design).
// Shaped that way because a radar is easy to make misleading and the fixes are in the drawing:
// - Straight-line polygons, never smoothed: a curve invents values between the axes that nobody measured.
// - Every share sits on one 0..1 scale from the centre, with rings at 25, 50, 75 and 100%, so two series (and two
//   radars on a page) compare by eye. Values outside 0..1 throw; this is for shares, not for raw readings.
// - A series is told apart by colour (`--chart-*`, in order) *and* by dash (`6 3`, `2 3`…), never colour alone,
//   and the legend draws each series' line so the key is the mark.
// - The number is never only in the drawing: hover or focus an axis (they are focusable) and its values read out
//   beneath, and the same figures are a `DataTable` beside the chart (`table="below"` or `"hidden"` to move it; hidden
//   still leaves it to a screen reader).
// - Not a React Aria part: nothing in react-aria draws a chart. The table is `DataTable` (React Aria's Table); the
//   focus and hover are plain events on the axes.

/** One series: a name and its share on each axis, keyed by axis id. */
export type RadarSeries = {
  id: string;
  label: string;
  /** Share from 0 to 1 on each axis id; every axis needs one. */
  values: Readonly<Record<string, number>>;
};

/** Props of `Radar`. */
export type RadarProps = {
  /** Names the chart and its table. */
  label: string;
  /** The axes, in order clockwise from the top (three or more). */
  axes: readonly { id: string; label: string }[];
  /** The series drawn; each needs a share on every axis. */
  series: readonly RadarSeries[];
  /** Where the table goes: beside the chart (stacked on a phone), below it, or for screen readers only. */
  table?: "beside" | "below" | "hidden";
  /** Width and height of the drawing in px; 360 by default. */
  size?: number;
  className?: string;
};

/** The dash of the nth series: solid, then patterns a person can tell apart without colour. */
export const RADAR_DASHES = ["", "7 4", "2 4", "9 3 2 3", "1 5"] as const;

const RINGS = [0.25, 0.5, 0.75, 1] as const;

const point = (cx: number, cy: number, r: number, i: number, n: number) => {
  const angle = (i / n) * Math.PI * 2 - Math.PI / 2;
  return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)] as const;
};
const path = (pts: readonly (readonly [number, number])[]) =>
  pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

/** A radar chart of shares across named axes: straight polygons, a line style and colour per series, a value read-out on hover or focus, and the numbers as a table. */
export function Radar({ label, axes, series, table = "beside", size = 360, className }: RadarProps) {
  if (axes.length < 3) throw new RangeError("Radar needs at least three axes");
  for (const s of series)
    for (const a of axes) {
      const v = s.values[a.id];
      if (v === undefined || !Number.isFinite(v) || v < 0 || v > 1)
        throw new RangeError(`${s.label} needs a share from 0 to 1 on "${a.label}", not ${String(v)}`);
    }
  const [active, setActive] = React.useState<number | null>(null);
  const pad = 78; // room for the axis names
  const cx = size / 2 + pad;
  const cy = size / 2 + 28;
  const r = size / 2 - 16;
  const n = axes.length;
  const width = size + pad * 2;
  const bottom = Math.max(...axes.map((_, i) => point(cx, cy, r, i, n)[1]));
  const height = Math.ceil(bottom + 34);

  const columns: Column<(typeof axes)[number]>[] = [
    { key: "axis", header: "Axis", cell: (a) => a.label, sort: false },
    ...series.map((s) => ({
      key: s.id,
      header: s.label,
      numeric: true,
      value: (a: (typeof axes)[number]) => s.values[a.id] ?? null,
      cell: (a: (typeof axes)[number]) => format.percent(s.values[a.id]),
    })),
  ];
  const tableNode = (
    <DataTable caption={`${label}: shares by axis`} columns={columns} rows={[...axes]} rowKey={(a) => a.id} />
  );
  const readout = active === null ? null : axes[active];

  return (
    <figure
      className={cn("flex gap-6", table === "beside" ? "flex-col lg:flex-row lg:items-start" : "flex-col", className)}
    >
      <div className="min-w-0 shrink-0">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          width={width}
          height={height}
          role="group"
          aria-label={label}
          className="block h-auto max-w-full"
        >
          {RINGS.map((ring) => (
            <polygon
              key={ring}
              points={path(axes.map((_, i) => point(cx, cy, r * ring, i, n)))}
              className={cn("fill-none", ring === 1 ? "stroke-input" : "stroke-border")}
              strokeWidth={1}
            />
          ))}
          {RINGS.filter((ring) => ring < 1).map((ring) => (
            <text
              key={`t${ring}`}
              x={cx + 4}
              y={cy - r * ring - 2}
              className="type-caption fill-muted-foreground tabular-nums"
            >
              {format.percent(ring)}
            </text>
          ))}
          {axes.map((a, i) => {
            const [x, y] = point(cx, cy, r, i, n);
            return <line key={a.id} x1={cx} y1={cy} x2={x} y2={y} className="stroke-border" strokeWidth={1} />;
          })}
          {series.map((s, si) => {
            const pts = axes.map((a, i) => point(cx, cy, r * (s.values[a.id] ?? 0), i, n));
            const colour = chartColour(si);
            return (
              <g key={s.id} data-series={s.id}>
                <polygon points={path(pts)} fill={colour} fillOpacity={0.08} />
                <polygon
                  points={path(pts)}
                  fill="none"
                  stroke={colour}
                  strokeWidth={2.25}
                  strokeLinejoin="miter"
                  strokeDasharray={RADAR_DASHES[si % RADAR_DASHES.length] || undefined}
                />
                {pts.map(([x, y], i) => (
                  <circle key={i} cx={x} cy={y} r={active === i ? 4.5 : 3} fill={colour} />
                ))}
              </g>
            );
          })}
          {axes.map((a, i) => {
            const [lx, ly] = point(cx, cy, r + 14, i, n);
            const cos = Math.cos((i / n) * Math.PI * 2 - Math.PI / 2);
            const anchor = Math.abs(cos) < 0.2 ? "middle" : cos > 0 ? "start" : "end";
            const [hx, hy] = point(cx, cy, r, i, n);
            const said = `${a.label}: ${series.map((s) => `${s.label} ${format.percent(s.values[a.id])}`).join(", ")}`;
            return (
              <g
                key={a.id}
                tabIndex={0}
                role="img"
                aria-label={said}
                data-axis={a.id}
                className="cursor-default outline-none"
                onMouseEnter={() => setActive(i)}
                onMouseLeave={() => setActive((c) => (c === i ? null : c))}
                onFocus={() => setActive(i)}
                onBlur={() => setActive((c) => (c === i ? null : c))}
              >
                {/* A wide, invisible target on the spoke, so hovering near it is enough. */}
                <line x1={cx} y1={cy} x2={hx} y2={hy} stroke="transparent" strokeWidth={22} />
                <line
                  x1={cx}
                  y1={cy}
                  x2={hx}
                  y2={hy}
                  className={cn("focus-ring fill-none", active === i ? "stroke-foreground" : "stroke-transparent")}
                  strokeWidth={active === i ? 1.5 : 3}
                />
                <text
                  x={lx}
                  y={ly}
                  textAnchor={anchor}
                  dominantBaseline="middle"
                  className={cn("type-label", active === i ? "fill-foreground" : "fill-muted-foreground")}
                >
                  {a.label}
                </text>
              </g>
            );
          })}
        </svg>

        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1" aria-label="Series">
          {series.map((s, si) => (
            <li key={s.id} className="type-label flex items-center gap-2">
              <svg width={30} height={10} aria-hidden>
                <line
                  x1={1}
                  x2={29}
                  y1={5}
                  y2={5}
                  stroke={chartColour(si)}
                  strokeWidth={2.25}
                  strokeDasharray={RADAR_DASHES[si % RADAR_DASHES.length] || undefined}
                />
              </svg>
              {s.label}
            </li>
          ))}
        </ul>
        <p className="type-caption mt-2 min-h-[2.5em] text-muted-foreground" aria-hidden>
          {readout ? (
            <>
              <span className="text-foreground">{readout.label}</span>{" "}
              {series.map((s) => `${s.label} ${format.percent(s.values[readout.id])}`).join(" · ")}
            </>
          ) : (
            "The outer ring is 100%. Hover or focus an axis to read its values."
          )}
        </p>
      </div>
      {table === "hidden" ? (
        // Not the interactive `DataTable`: a grid nobody can see must not take focus or sort on a key.
        <table className="sr-only">
          <caption>{label}: shares by axis</caption>
          <thead>
            <tr>
              <th scope="col">Axis</th>
              {series.map((s) => (
                <th key={s.id} scope="col">
                  {s.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {axes.map((a) => (
              <tr key={a.id}>
                <th scope="row">{a.label}</th>
                {series.map((s) => (
                  <td key={s.id}>{format.percent(s.values[a.id])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="min-w-0 flex-1">{tableNode}</div>
      )}
    </figure>
  );
}
