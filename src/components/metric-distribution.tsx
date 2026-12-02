import * as React from "react";
import { VisuallyHidden } from "react-aria";
import { Button as AriaButton } from "react-aria-components";
import {
  chartColour,
  deterministicJitter,
  ecdfPoints,
  niceScale,
  summarizeDistribution,
  useContainerWidth,
} from "../lib/eval-charts";
import { cn } from "../lib/utils";
import { Status } from "./status";

// Per-item outcome distribution across candidates: horizontal strip + IQR box plot, with an
// optional ECDF overlay toggle. Never hides missing/failed items: every series can report a
// `missing` count shown explicitly beside N. Dots use deterministic jitter so visual baselines
// are reproducible, and clicking an item lets the reader jump straight to that example.

export type DistributionItem = {
  id: string;
  label?: string;
  value: number;
};

export type DistributionSeries = {
  id: string;
  label: string;
  subtitle?: string;
  items: readonly DistributionItem[];
  /** Number of missing, timed-out or failed items excluded from finite values (shown explicitly). */
  missing?: number;
  baseline?: boolean;
};

export type DistributionMode = "strip" | "ecdf";

export type MetricDistributionProps = {
  /** Accessible name and caption. */
  label: string;
  series: readonly DistributionSeries[];
  formatValue: (value: number) => string;
  /** Metric axis label (e.g. `"CER (%)"`, `"DER (%)"`, `"Latency (s)"`). */
  metricLabel: string;
  /** Initial view mode (default `"strip"`). */
  defaultMode?: DistributionMode;
  /** Allow switching between Strip/Box and ECDF views (default `true`). */
  allowModeSwitch?: boolean;
  /** Called when a reader clicks an individual observation dot in Strip mode. */
  onItemSelect?: (series: DistributionSeries, item: DistributionItem) => void;
  className?: string;
};

const PAD_X = 14;
const ROW_H = 44;
const ECDF_H = 240;
const ECDF_PAD = { top: 16, right: 20, bottom: 38, left: 48 };

/** Per-item outcome distribution (Strip + IQR box plot and ECDF toggle) with explicit missing counts. */
export function MetricDistribution({
  label,
  series,
  formatValue,
  metricLabel,
  defaultMode = "strip",
  allowModeSwitch = true,
  onItemSelect,
  className,
}: MetricDistributionProps) {
  const [mode, setMode] = React.useState<DistributionMode>(defaultMode);
  const [hoveredItem, setHoveredItem] = React.useState<{ seriesLabel: string; item: DistributionItem } | null>(null);

  const [trackRef, trackWidth] = useContainerWidth(360);
  const [ecdfRef, ecdfWidth] = useContainerWidth(560);

  const summaries = React.useMemo(
    () => series.map((s) => ({ series: s, summary: summarizeDistribution(s.items.map((i) => i.value)) })),
    [series],
  );

  const scale = React.useMemo(() => {
    const vals: number[] = [];
    for (const s of series) {
      for (const item of s.items) {
        if (Number.isFinite(item.value)) vals.push(item.value);
      }
    }
    return vals.length ? niceScale(Math.min(...vals), Math.max(...vals), 5) : niceScale(0, 1, 5);
  }, [series]);

  const span = scale.max - scale.min || 1;
  const innerStripW = Math.max(120, trackWidth - PAD_X * 2);
  const xStrip = (v: number) => PAD_X + ((v - scale.min) / span) * innerStripW;

  const innerEcdfW = Math.max(160, ecdfWidth - ECDF_PAD.left - ECDF_PAD.right);
  const innerEcdfH = ECDF_H - ECDF_PAD.top - ECDF_PAD.bottom;
  const xEcdf = (v: number) => ECDF_PAD.left + ((v - scale.min) / span) * innerEcdfW;
  const yEcdf = (p: number) => ECDF_PAD.top + (1 - p) * innerEcdfH;

  return (
    <figure className={cn("rounded-surface border border-border bg-card text-card-foreground", className)}>
      <figcaption className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="type-label text-foreground">{label}</span>
          <span className="type-caption text-muted-foreground">{metricLabel}</span>
        </div>
        {allowModeSwitch && (
          <div
            role="group"
            aria-label="Distribution view"
            className="inline-flex rounded-control border border-border bg-surface-sunken p-0.5"
          >
            <AriaButton
              aria-pressed={mode === "strip"}
              onPress={() => setMode("strip")}
              className={cn(
                "cursor-pointer rounded-control px-2 py-0.5 type-caption transition-state focus-visible:outline-2 focus-visible:outline-ring",
                mode === "strip"
                  ? "bg-card font-medium text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Strip + IQR
            </AriaButton>
            <AriaButton
              aria-pressed={mode === "ecdf"}
              onPress={() => setMode("ecdf")}
              className={cn(
                "cursor-pointer rounded-control px-2 py-0.5 type-caption transition-state focus-visible:outline-2 focus-visible:outline-ring",
                mode === "ecdf" ? "bg-card font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              ECDF
            </AriaButton>
          </div>
        )}
      </figcaption>

      {mode === "strip" ? (
        <div className="overflow-x-auto">
          <div className="min-w-145">
            <div
              className="grid items-center gap-3 border-b border-border bg-surface-sunken px-4 py-1.5 type-caption text-muted-foreground"
              style={{ gridTemplateColumns: "minmax(140px, 1.2fr) minmax(220px, 2.2fr) minmax(130px, 1fr) 72px" }}
            >
              <div>Candidate</div>
              <div ref={trackRef}>{metricLabel}</div>
              <div className="text-right">Median (IQR)</div>
              <div className="text-right">N</div>
            </div>

            <div className="divide-y divide-border">
              {summaries.map(({ series: s, summary }, idx) => {
                const colour = s.baseline ? "var(--muted-foreground)" : chartColour(idx);
                return (
                  <div
                    key={s.id}
                    style={{ gridTemplateColumns: "minmax(140px, 1.2fr) minmax(220px, 2.2fr) minmax(130px, 1fr) 72px" }}
                    className="grid items-center gap-3 px-4 py-1"
                  >
                    <div className="min-w-0">
                      <div className="truncate type-label text-foreground">{s.label}</div>
                      {s.subtitle && <div className="truncate type-caption text-muted-foreground">{s.subtitle}</div>}
                    </div>

                    <div className="relative h-11 w-full">
                      <svg
                        width={trackWidth}
                        height={ROW_H}
                        className="block h-full w-full overflow-visible"
                        aria-hidden="true"
                      >
                        {scale.ticks.map((t) => (
                          <line
                            key={t}
                            x1={xStrip(t)}
                            x2={xStrip(t)}
                            y1={0}
                            y2={ROW_H}
                            stroke="var(--border)"
                            strokeOpacity={0.5}
                          />
                        ))}

                        {summary && (
                          <>
                            {/* Min-max whisker */}
                            <line
                              x1={xStrip(summary.min)}
                              x2={xStrip(summary.max)}
                              y1={ROW_H / 2}
                              y2={ROW_H / 2}
                              stroke={colour}
                              strokeOpacity={0.45}
                              strokeWidth={1.5}
                            />
                            {/* IQR box */}
                            <rect
                              x={xStrip(summary.p25)}
                              y={ROW_H / 2 - 9}
                              width={Math.max(2, xStrip(summary.p75) - xStrip(summary.p25))}
                              height={18}
                              rx={2}
                              fill={colour}
                              fillOpacity={0.18}
                              stroke={colour}
                              strokeWidth={1.25}
                            />
                            {/* Median line */}
                            <line
                              x1={xStrip(summary.median)}
                              x2={xStrip(summary.median)}
                              y1={ROW_H / 2 - 11}
                              y2={ROW_H / 2 + 11}
                              stroke={colour}
                              strokeWidth={2.5}
                              strokeLinecap="round"
                            />
                          </>
                        )}

                        {/* Individual observation dots (visual layer) */}
                        {s.items.map((item) => {
                          if (!Number.isFinite(item.value)) return null;
                          const cx = xStrip(item.value);
                          const cy = ROW_H / 2 + deterministicJitter(`${s.id}:${item.id}`) * 11;
                          return (
                            <circle
                              key={item.id}
                              cx={cx}
                              cy={cy}
                              r={3}
                              fill={colour}
                              fillOpacity={0.78}
                              stroke="var(--card)"
                              strokeWidth={0.75}
                              onMouseEnter={
                                !onItemSelect ? () => setHoveredItem({ seriesLabel: s.label, item }) : undefined
                              }
                              onMouseLeave={!onItemSelect ? () => setHoveredItem(null) : undefined}
                            />
                          );
                        })}
                      </svg>

                      {/* Accessible React Aria controls for selectable observations */}
                      {onItemSelect &&
                        s.items.map((item) => {
                          if (!Number.isFinite(item.value)) return null;
                          const cx = xStrip(item.value);
                          const cy = ROW_H / 2 + deterministicJitter(`${s.id}:${item.id}`) * 11;
                          const leftPct = (cx / Math.max(1, trackWidth)) * 100;
                          const topPct = (cy / ROW_H) * 100;
                          const itemName = item.label ?? item.id;
                          return (
                            <AriaButton
                              key={item.id}
                              aria-label={`${s.label}, ${itemName}: ${formatValue(item.value)}`}
                              onPress={() => onItemSelect(s, item)}
                              onHoverStart={() => setHoveredItem({ seriesLabel: s.label, item })}
                              onHoverEnd={() => setHoveredItem((prev) => (prev?.item.id === item.id ? null : prev))}
                              onFocus={() => setHoveredItem({ seriesLabel: s.label, item })}
                              onBlur={() => setHoveredItem((prev) => (prev?.item.id === item.id ? null : prev))}
                              style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                              className="absolute size-3 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-pill bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-ring"
                            />
                          );
                        })}
                    </div>

                    <div className="text-right font-mono type-caption tabular-nums">
                      {summary ? (
                        <>
                          <div className="font-medium text-foreground">{formatValue(summary.median)}</div>
                          <div className="text-muted-foreground">
                            {formatValue(summary.p25)}–{formatValue(summary.p75)}
                          </div>
                        </>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </div>

                    <div className="flex flex-col items-end gap-0.5 font-mono type-caption tabular-nums">
                      <span className="text-foreground">{summary?.n ?? 0}</span>
                      {s.missing !== undefined && s.missing > 0 && <Status tone="danger">{`${s.missing} miss`}</Status>}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Axis footer */}
            <div
              className="grid items-center gap-3 border-t border-border bg-surface-sunken px-4 py-1"
              style={{ gridTemplateColumns: "minmax(140px, 1.2fr) minmax(220px, 2.2fr) minmax(130px, 1fr) 72px" }}
            >
              <div className="truncate type-caption text-muted-foreground">
                {hoveredItem
                  ? `${hoveredItem.seriesLabel} · ${hoveredItem.item.label ?? hoveredItem.item.id}: ${formatValue(hoveredItem.item.value)}`
                  : "Box = IQR · line = median"}
              </div>
              <svg width={trackWidth} height={24} className="block w-full overflow-visible" aria-hidden="true">
                {scale.ticks.map((t) => (
                  <g key={t} transform={`translate(${xStrip(t)}, 0)`}>
                    <line y1={0} y2={4} stroke="var(--border)" />
                    <text
                      y={16}
                      textAnchor="middle"
                      fill="var(--muted-foreground)"
                      fontSize={11}
                      fontFamily="var(--font-mono)"
                    >
                      {formatValue(t)}
                    </text>
                  </g>
                ))}
              </svg>
              <div />
              <div />
            </div>
          </div>
        </div>
      ) : (
        <div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-border bg-surface-sunken px-4 py-1.5 type-caption text-muted-foreground">
            {series.map((s, idx) => (
              <span key={s.id} className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden
                  className="inline-block h-0.5 w-4"
                  style={{ backgroundColor: s.baseline ? "var(--muted-foreground)" : chartColour(idx) }}
                />
                <span>{s.label}</span>
              </span>
            ))}
          </div>
          <div ref={ecdfRef} className="px-2 py-2">
            <svg
              width={ecdfWidth}
              height={ECDF_H}
              className="block w-full overflow-visible"
              role="img"
              aria-label={`${label} ECDF`}
            >
              {[0, 0.25, 0.5, 0.75, 1].map((p) => (
                <g key={p}>
                  <line
                    x1={ECDF_PAD.left}
                    x2={ECDF_PAD.left + innerEcdfW}
                    y1={yEcdf(p)}
                    y2={yEcdf(p)}
                    stroke="var(--border)"
                    strokeOpacity={0.55}
                  />
                  <text
                    x={ECDF_PAD.left - 8}
                    y={yEcdf(p) + 3.5}
                    textAnchor="end"
                    fill="var(--muted-foreground)"
                    fontSize={11}
                    fontFamily="var(--font-mono)"
                  >
                    {`${Math.round(p * 100)}%`}
                  </text>
                </g>
              ))}
              {scale.ticks.map((t) => (
                <g key={t}>
                  <line
                    x1={xEcdf(t)}
                    x2={xEcdf(t)}
                    y1={ECDF_PAD.top}
                    y2={ECDF_PAD.top + innerEcdfH}
                    stroke="var(--border)"
                    strokeOpacity={0.4}
                  />
                  <text
                    x={xEcdf(t)}
                    y={ECDF_PAD.top + innerEcdfH + 16}
                    textAnchor="middle"
                    fill="var(--muted-foreground)"
                    fontSize={11}
                    fontFamily="var(--font-mono)"
                  >
                    {formatValue(t)}
                  </text>
                </g>
              ))}
              <text
                x={ECDF_PAD.left + innerEcdfW / 2}
                y={ECDF_H - 4}
                textAnchor="middle"
                fill="var(--muted-foreground)"
                fontSize={12}
              >
                {metricLabel}
              </text>

              {series.map((s, idx) => {
                const pts = ecdfPoints(s.items.map((i) => i.value));
                if (pts.length === 0) return null;
                const colour = s.baseline ? "var(--muted-foreground)" : chartColour(idx);
                // Step path
                const segs: string[] = [`M${xEcdf(pts[0]!.x).toFixed(1)},${yEcdf(0).toFixed(1)}`];
                for (let i = 0; i < pts.length; i++) {
                  const pt = pts[i]!;
                  const x = xEcdf(pt.x).toFixed(1);
                  const y = yEcdf(pt.y).toFixed(1);
                  if (i > 0) segs.push(`H${x}`);
                  segs.push(`V${y}`);
                }
                segs.push(`H${xEcdf(scale.max).toFixed(1)}`);
                return (
                  <path
                    key={s.id}
                    d={segs.join(" ")}
                    fill="none"
                    stroke={colour}
                    strokeWidth={s.baseline ? 1.75 : 2}
                    strokeDasharray={s.baseline ? "4 3" : undefined}
                  />
                );
              })}
            </svg>
          </div>
        </div>
      )}

      <VisuallyHidden>
        <table>
          <caption>{label}</caption>
          <thead>
            <tr>
              <th>Candidate</th>
              <th>N</th>
              <th>Missing</th>
              <th>Min</th>
              <th>P25</th>
              <th>Median</th>
              <th>P75</th>
              <th>Max</th>
            </tr>
          </thead>
          <tbody>
            {summaries.map(({ series: s, summary }) => (
              <tr key={s.id}>
                <td>{s.label}</td>
                <td>{summary?.n ?? 0}</td>
                <td>{s.missing ?? 0}</td>
                <td>{summary ? formatValue(summary.min) : "—"}</td>
                <td>{summary ? formatValue(summary.p25) : "—"}</td>
                <td>{summary ? formatValue(summary.median) : "—"}</td>
                <td>{summary ? formatValue(summary.p75) : "—"}</td>
                <td>{summary ? formatValue(summary.max) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </VisuallyHidden>
    </figure>
  );
}
