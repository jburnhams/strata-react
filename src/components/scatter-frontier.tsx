import * as React from "react";
import { VisuallyHidden } from "react-aria";
import { chartColour, niceScale, paretoFrontier, useContainerWidth, type AxisDirection } from "../lib/eval-charts";
import { cn } from "../lib/utils";
import { Status, type Tone } from "./status";

// 2D trade-off scatter plot with an automatic Pareto non-dominated frontier.
// Designed for quality-vs-cost, quality-vs-latency, ink-fidelity-vs-SVG-size and similar
// multi-objective comparisons. Categories are encoded with both shape and chart token colour
// (never colour alone); non-dominated points are labelled directly on the plot and every point
// is keyboard-focusable and mirrored in a screen-reader table.

export type ScatterAxisOption = {
  id: string;
  label: string;
  direction: AxisDirection;
  format: (value: number) => string;
};

export type ScatterPoint = {
  id: string;
  label: string;
  /** Values keyed by axis id (or use `x` / `y` when only one pair of axes is supplied). */
  values?: Readonly<Record<string, number | null | undefined>>;
  x?: number;
  y?: number;
  /** Optional confidence intervals for the active axes. */
  xLow?: number;
  xHigh?: number;
  yLow?: number;
  yHigh?: number;
  /** Optional grouping/cohort key (e.g. "Local GPU", "Cloud API", "Classical"). Encoded by shape + colour. */
  group?: string;
  /** Sample size shown in the detail card and table. */
  n?: number;
  /** Short technical note (e.g. hardware, quantisation, config). */
  note?: string;
  /** Optional status badge (e.g. "Default", "Adopt", "Guard failed"). */
  status?: { label: string; tone: Tone };
};

export type ScatterQuadrants = {
  xSplit: number;
  ySplit: number;
  labels?: {
    topLeft?: string;
    topRight?: string;
    bottomLeft?: string;
    bottomRight?: string;
  };
  /** Optional quadrant shaded subtly with `--primary` (e.g. `"topRight"` for Leaders). */
  highlight?: "topLeft" | "topRight" | "bottomLeft" | "bottomRight";
};

export type ScatterFrontierProps = {
  /** Accessible name and caption. */
  label: string;
  points: readonly ScatterPoint[];
  /** X-axis definition, or multiple selectable X axes. */
  xAxis: ScatterAxisOption | readonly ScatterAxisOption[];
  /** Y-axis definition, or multiple selectable Y axes. */
  yAxis: ScatterAxisOption | readonly ScatterAxisOption[];
  /** Draw the Pareto non-dominated frontier line (default `true`). */
  showFrontier?: boolean;
  /** Optional 2x2 quadrant split lines, shading, and corner labels (Gartner-style executive view). */
  quadrants?: ScatterQuadrants;
  /** Always render error crosshairs when interval bounds are present (default: on hover/selection). */
  showIntervals?: boolean;
  /** Plot height in pixels (default `300`). */
  height?: number;
  /** Methodological caveat shown beneath the plot (e.g. uncertainty or cohort warning). */
  caveat?: string;
  selectedId?: string | null;
  onSelect?: (point: ScatterPoint | null) => void;
  className?: string;
};

const PAD = { top: 22, right: 24, bottom: 44, left: 64 };

type ShapeKind = "circle" | "square" | "diamond" | "triangle";
const SHAPES: readonly ShapeKind[] = ["circle", "square", "diamond", "triangle"];

function renderShape(
  shape: ShapeKind,
  cx: number,
  cy: number,
  r: number,
  fill: string,
  stroke: string,
  strokeWidth: number,
) {
  switch (shape) {
    case "square":
      return (
        <rect
          x={cx - r}
          y={cy - r}
          width={r * 2}
          height={r * 2}
          rx={1.5}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
      );
    case "diamond":
      return (
        <polygon
          points={`${cx},${cy - r * 1.25} ${cx + r * 1.25},${cy} ${cx},${cy + r * 1.25} ${cx - r * 1.25},${cy}`}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
      );
    case "triangle":
      return (
        <polygon
          points={`${cx},${cy - r * 1.25} ${cx + r * 1.2},${cy + r} ${cx - r * 1.2},${cy + r}`}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
      );
    default:
      return <circle cx={cx} cy={cy} r={r} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />;
  }
}

/** Interactive 2D scatter plot with automatic Pareto frontier, switchable axes, category shapes and detail readout. */
export function ScatterFrontier({
  label,
  points,
  xAxis,
  yAxis,
  showFrontier = true,
  quadrants,
  showIntervals = false,
  height = 300,
  caveat,
  selectedId: controlledSelectedId,
  onSelect,
  className,
}: ScatterFrontierProps) {
  const xAxes = Array.isArray(xAxis) ? xAxis : [xAxis];
  const yAxes = Array.isArray(yAxis) ? yAxis : [yAxis];

  const [xAxisId, setXAxisId] = React.useState(xAxes[0]!.id);
  const [yAxisId, setYAxisId] = React.useState(yAxes[0]!.id);
  const [internalSelected, setInternalSelected] = React.useState<string | null>(null);
  const [hoveredId, setHoveredId] = React.useState<string | null>(null);

  const activeX = xAxes.find((a) => a.id === xAxisId) ?? xAxes[0]!;
  const activeY = yAxes.find((a) => a.id === yAxisId) ?? yAxes[0]!;
  const selectedId = controlledSelectedId !== undefined ? controlledSelectedId : internalSelected;

  const [containerRef, width] = useContainerWidth(560);

  const resolved = React.useMemo(() => {
    return points
      .map((p) => {
        const xv = p.values ? p.values[activeX.id] : p.x;
        const yv = p.values ? p.values[activeY.id] : p.y;
        if (typeof xv !== "number" || !Number.isFinite(xv) || typeof yv !== "number" || !Number.isFinite(yv)) {
          return null;
        }
        return { point: p, id: p.id, x: xv, y: yv };
      })
      .filter((item): item is { point: ScatterPoint; id: string; x: number; y: number } => item !== null);
  }, [points, activeX.id, activeY.id]);

  const groups = React.useMemo(() => {
    const seen: string[] = [];
    for (const r of resolved) {
      const g = r.point.group;
      if (g && !seen.includes(g)) seen.push(g);
    }
    return seen;
  }, [resolved]);

  const frontier = React.useMemo(
    () => paretoFrontier(resolved, activeX.direction, activeY.direction),
    [resolved, activeX.direction, activeY.direction],
  );

  const xScale = React.useMemo(() => {
    const vals: number[] = [];
    for (const r of resolved) {
      vals.push(r.x);
      if (r.point.xLow !== undefined && Number.isFinite(r.point.xLow)) vals.push(r.point.xLow);
      if (r.point.xHigh !== undefined && Number.isFinite(r.point.xHigh)) vals.push(r.point.xHigh);
    }
    return vals.length ? niceScale(Math.min(...vals), Math.max(...vals), 5) : niceScale(0, 1, 5);
  }, [resolved]);

  const yScale = React.useMemo(() => {
    const vals: number[] = [];
    for (const r of resolved) {
      vals.push(r.y);
      if (r.point.yLow !== undefined && Number.isFinite(r.point.yLow)) vals.push(r.point.yLow);
      if (r.point.yHigh !== undefined && Number.isFinite(r.point.yHigh)) vals.push(r.point.yHigh);
    }
    return vals.length ? niceScale(Math.min(...vals), Math.max(...vals), 5) : niceScale(0, 1, 5);
  }, [resolved]);

  const innerW = Math.max(160, width - PAD.left - PAD.right);
  const innerH = Math.max(120, height - PAD.top - PAD.bottom);
  const xSpan = xScale.max - xScale.min || 1;
  const ySpan = yScale.max - yScale.min || 1;

  const px = (v: number) => PAD.left + ((v - xScale.min) / xSpan) * innerW;
  const py = (v: number) => PAD.top + (1 - (v - yScale.min) / ySpan) * innerH;

  const activeDetailId = selectedId ?? hoveredId;
  const activeDetail = resolved.find((r) => r.id === activeDetailId) ?? null;

  const handleSelect = (p: ScatterPoint) => {
    const next = selectedId === p.id ? null : p;
    if (controlledSelectedId === undefined) setInternalSelected(next?.id ?? null);
    onSelect?.(next);
  };

  const betterCornerX = activeX.direction === "higher" ? PAD.left + innerW - 6 : PAD.left + 6;
  const betterCornerY = activeY.direction === "higher" ? PAD.top + 12 : PAD.top + innerH - 8;
  const betterAnchor = activeX.direction === "higher" ? "end" : "start";

  const frontierPath =
    showFrontier && frontier.ordered.length > 1
      ? frontier.ordered.map((p, i) => `${i === 0 ? "M" : "L"}${px(p.x).toFixed(1)},${py(p.y).toFixed(1)}`).join(" ")
      : null;

  return (
    <figure className={cn("rounded-surface border border-border bg-card text-card-foreground", className)}>
      <figcaption className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-2.5">
        <span className="type-label text-foreground">{label}</span>
        {(xAxes.length > 1 || yAxes.length > 1) && (
          <div className="flex flex-wrap items-center gap-2">
            {yAxes.length > 1 && (
              <label className="inline-flex items-center gap-1.5 type-caption text-muted-foreground">
                <span>Y:</span>
                <select
                  aria-label="Y axis metric"
                  value={activeY.id}
                  onChange={(e) => setYAxisId(e.target.value)}
                  className="rounded-control border border-border bg-background px-2 py-0.5 type-caption text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                >
                  {yAxes.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {xAxes.length > 1 && (
              <label className="inline-flex items-center gap-1.5 type-caption text-muted-foreground">
                <span>X:</span>
                <select
                  aria-label="X axis metric"
                  value={activeX.id}
                  onChange={(e) => setXAxisId(e.target.value)}
                  className="rounded-control border border-border bg-background px-2 py-0.5 type-caption text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                >
                  {xAxes.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        )}
      </figcaption>

      {/* Legend */}
      {(groups.length > 0 || showFrontier) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-border bg-surface-sunken px-4 py-1.5 type-caption text-muted-foreground">
          {groups.map((g, idx) => (
            <span key={g} className="inline-flex items-center gap-1.5">
              <svg width={12} height={12} aria-hidden="true">
                {renderShape(SHAPES[idx % SHAPES.length]!, 6, 6, 4, chartColour(idx), "var(--card)", 1)}
              </svg>
              <span>{g}</span>
            </span>
          ))}
          {showFrontier && (
            <span className="inline-flex items-center gap-1.5">
              <svg width={18} height={10} aria-hidden="true">
                <line x1={0} x2={18} y1={5} y2={5} stroke="var(--primary)" strokeWidth={1.75} strokeDasharray="4 3" />
              </svg>
              <span>Pareto frontier</span>
            </span>
          )}
        </div>
      )}

      {/* Plot canvas */}
      <div ref={containerRef} className="px-2 pt-2">
        <svg
          width={width}
          height={height}
          className="block w-full select-none overflow-visible"
          role="img"
          aria-label={label}
        >
          {/* Horizontal gridlines + Y ticks */}
          {yScale.ticks.map((t) => {
            const y = py(t);
            return (
              <g key={`y-${t}`}>
                <line x1={PAD.left} x2={PAD.left + innerW} y1={y} y2={y} stroke="var(--border)" strokeOpacity={0.6} />
                <text
                  x={PAD.left - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fill="var(--muted-foreground)"
                  fontSize={11}
                  fontFamily="var(--font-mono)"
                >
                  {activeY.format(t)}
                </text>
              </g>
            );
          })}

          {/* Vertical gridlines + X ticks */}
          {xScale.ticks.map((t) => {
            const x = px(t);
            return (
              <g key={`x-${t}`}>
                <line x1={x} x2={x} y1={PAD.top} y2={PAD.top + innerH} stroke="var(--border)" strokeOpacity={0.45} />
                <text
                  x={x}
                  y={PAD.top + innerH + 16}
                  textAnchor="middle"
                  fill="var(--muted-foreground)"
                  fontSize={11}
                  fontFamily="var(--font-mono)"
                >
                  {activeX.format(t)}
                </text>
              </g>
            );
          })}

          {/* Axis labels */}
          <text
            x={PAD.left + innerW / 2}
            y={height - 6}
            textAnchor="middle"
            fill="var(--muted-foreground)"
            fontSize={12}
          >
            {activeX.label} {activeX.direction === "higher" ? "(higher is better)" : "(lower is better)"}
          </text>
          <text
            x={14}
            y={PAD.top + innerH / 2}
            textAnchor="middle"
            fill="var(--muted-foreground)"
            fontSize={12}
            transform={`rotate(-90, 14, ${PAD.top + innerH / 2})`}
          >
            {activeY.label} {activeY.direction === "higher" ? "(higher is better)" : "(lower is better)"}
          </text>

          {/* Optional 2x2 quadrant shading, split lines and labels */}
          {quadrants &&
            (() => {
              const sx = Math.max(PAD.left, Math.min(PAD.left + innerW, px(quadrants.xSplit)));
              const sy = Math.max(PAD.top, Math.min(PAD.top + innerH, py(quadrants.ySplit)));
              const hl = quadrants.highlight;
              const hlRect =
                hl === "topRight"
                  ? { x: sx, y: PAD.top, w: PAD.left + innerW - sx, h: sy - PAD.top }
                  : hl === "topLeft"
                    ? { x: PAD.left, y: PAD.top, w: sx - PAD.left, h: sy - PAD.top }
                    : hl === "bottomRight"
                      ? { x: sx, y: sy, w: PAD.left + innerW - sx, h: PAD.top + innerH - sy }
                      : hl === "bottomLeft"
                        ? { x: PAD.left, y: sy, w: sx - PAD.left, h: PAD.top + innerH - sy }
                        : null;
              return (
                <g aria-hidden="true">
                  {hlRect && hlRect.w > 0 && hlRect.h > 0 && (
                    <rect
                      x={hlRect.x}
                      y={hlRect.y}
                      width={hlRect.w}
                      height={hlRect.h}
                      fill="var(--primary)"
                      fillOpacity={0.07}
                    />
                  )}
                  <line
                    x1={sx}
                    x2={sx}
                    y1={PAD.top}
                    y2={PAD.top + innerH}
                    stroke="var(--muted-foreground)"
                    strokeOpacity={0.5}
                    strokeDasharray="4 4"
                    strokeWidth={1.2}
                  />
                  <line
                    x1={PAD.left}
                    x2={PAD.left + innerW}
                    y1={sy}
                    y2={sy}
                    stroke="var(--muted-foreground)"
                    strokeOpacity={0.5}
                    strokeDasharray="4 4"
                    strokeWidth={1.2}
                  />
                  {quadrants.labels?.topLeft && (
                    <text
                      x={PAD.left + 8}
                      y={PAD.top + 14}
                      fill="var(--muted-foreground)"
                      fontSize={10}
                      fontWeight={600}
                    >
                      {quadrants.labels.topLeft}
                    </text>
                  )}
                  {quadrants.labels?.topRight && (
                    <text
                      x={PAD.left + innerW - 8}
                      y={PAD.top + 14}
                      textAnchor="end"
                      fill={hl === "topRight" ? "var(--primary)" : "var(--muted-foreground)"}
                      fontSize={10}
                      fontWeight={600}
                    >
                      {quadrants.labels.topRight}
                    </text>
                  )}
                  {quadrants.labels?.bottomLeft && (
                    <text x={PAD.left + 8} y={PAD.top + innerH - 8} fill="var(--muted-foreground)" fontSize={10}>
                      {quadrants.labels.bottomLeft}
                    </text>
                  )}
                  {quadrants.labels?.bottomRight && (
                    <text
                      x={PAD.left + innerW - 8}
                      y={PAD.top + innerH - 8}
                      textAnchor="end"
                      fill="var(--muted-foreground)"
                      fontSize={10}
                    >
                      {quadrants.labels.bottomRight}
                    </text>
                  )}
                </g>
              );
            })()}

          {/* Better corner cue (omitted when quadrant labels already occupy corners) */}
          {!quadrants && (
            <text
              x={betterCornerX}
              y={betterCornerY}
              textAnchor={betterAnchor}
              fill="var(--primary)"
              fillOpacity={0.8}
              fontSize={11}
              fontWeight={500}
            >
              Better corner
            </text>
          )}

          {/* Frontier line */}
          {frontierPath && (
            <path
              d={frontierPath}
              fill="none"
              stroke="var(--primary)"
              strokeWidth={1.75}
              strokeDasharray="5 4"
              strokeOpacity={0.8}
            />
          )}

          {/* Points */}
          {resolved.map(({ point, id, x, y }) => {
            const cx = px(x);
            const cy = py(y);
            const isFrontier = frontier.ids.has(id);
            const isSelected = selectedId === id;
            const isHovered = hoveredId === id;
            const groupIdx = point.group ? groups.indexOf(point.group) : 0;
            const shape = SHAPES[Math.max(0, groupIdx) % SHAPES.length]!;
            const colour = point.group
              ? chartColour(Math.max(0, groupIdx))
              : isFrontier
                ? "var(--primary)"
                : "var(--muted-foreground)";
            const showCrosshair = showIntervals || isSelected || isHovered;
            const labelRight = cx < PAD.left + innerW * 0.72;

            return (
              <g
                key={id}
                role="button"
                tabIndex={0}
                aria-label={`${point.label}: ${activeX.label} ${activeX.format(x)}, ${activeY.label} ${activeY.format(y)}${isFrontier ? ", on Pareto frontier" : ""}`}
                aria-pressed={isSelected}
                onClick={() => handleSelect(point)}
                onMouseEnter={() => setHoveredId(id)}
                onMouseLeave={() => setHoveredId((prev) => (prev === id ? null : prev))}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleSelect(point);
                  }
                }}
                className="cursor-pointer outline-none focus-visible:opacity-100"
              >
                {/* Error bars */}
                {showCrosshair && point.xLow !== undefined && point.xHigh !== undefined && (
                  <line
                    x1={px(point.xLow)}
                    x2={px(point.xHigh)}
                    y1={cy}
                    y2={cy}
                    stroke={colour}
                    strokeWidth={1.5}
                    strokeOpacity={0.7}
                  />
                )}
                {showCrosshair && point.yLow !== undefined && point.yHigh !== undefined && (
                  <line
                    x1={cx}
                    x2={cx}
                    y1={py(point.yLow)}
                    y2={py(point.yHigh)}
                    stroke={colour}
                    strokeWidth={1.5}
                    strokeOpacity={0.7}
                  />
                )}

                {/* Selection ring */}
                {(isSelected || isHovered) && (
                  <circle cx={cx} cy={cy} r={10} fill={colour} fillOpacity={0.16} stroke={colour} strokeWidth={1.5} />
                )}

                {/* Point glyph */}
                {renderShape(
                  shape,
                  cx,
                  cy,
                  isSelected ? 6 : isFrontier ? 5.5 : 4.5,
                  isFrontier || isSelected ? colour : "var(--card)",
                  isFrontier || isSelected ? "var(--card)" : colour,
                  isFrontier || isSelected ? 1.5 : 2,
                )}

                {/* Direct label for frontier / selected / hovered points */}
                {(isFrontier || isSelected || isHovered) && (
                  <text
                    x={labelRight ? cx + 9 : cx - 9}
                    y={cy + 3.5}
                    textAnchor={labelRight ? "start" : "end"}
                    fill="var(--foreground)"
                    fontSize={11}
                    fontWeight={isSelected ? 600 : 500}
                  >
                    {point.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Interactive detail bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-surface-sunken px-4 py-2 type-caption">
        {activeDetail ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-foreground">{activeDetail.point.label}</span>
              {activeDetail.point.group && <span className="text-muted-foreground">({activeDetail.point.group})</span>}
              {frontier.ids.has(activeDetail.id) && <Status tone="info">Frontier</Status>}
              {activeDetail.point.status && (
                <Status tone={activeDetail.point.status.tone}>{activeDetail.point.status.label}</Status>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums text-foreground">
              <span>
                {activeX.label}: <strong>{activeX.format(activeDetail.x)}</strong>
              </span>
              <span>
                {activeY.label}: <strong>{activeY.format(activeDetail.y)}</strong>
              </span>
              {activeDetail.point.n !== undefined && (
                <span className="text-muted-foreground">N={activeDetail.point.n}</span>
              )}
            </div>
            {activeDetail.point.note && <div className="w-full text-muted-foreground">{activeDetail.point.note}</div>}
          </>
        ) : (
          <span className="text-muted-foreground">
            {caveat ?? "Select or hover a candidate to inspect its metrics and configuration."}
          </span>
        )}
      </div>

      {caveat && activeDetail && (
        <div className="border-t border-border px-4 py-1.5 type-caption text-muted-foreground">{caveat}</div>
      )}

      {/* Screen-reader table */}
      <VisuallyHidden>
        <table>
          <caption>{label}</caption>
          <thead>
            <tr>
              <th>Candidate</th>
              <th>Group</th>
              <th>{activeX.label}</th>
              <th>{activeY.label}</th>
              <th>Pareto frontier</th>
            </tr>
          </thead>
          <tbody>
            {resolved.map(({ point, id, x, y }) => (
              <tr key={id}>
                <td>{point.label}</td>
                <td>{point.group ?? ""}</td>
                <td>{activeX.format(x)}</td>
                <td>{activeY.format(y)}</td>
                <td>{frontier.ids.has(id) ? "Yes" : "No"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </VisuallyHidden>
    </figure>
  );
}
