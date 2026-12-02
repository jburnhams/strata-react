import * as React from "react";
import { VisuallyHidden } from "react-aria";
import { ArrowLeft, ArrowRight, Check, X } from "lucide-react";
import { niceScale, useContainerWidth } from "../lib/eval-charts";
import { cn } from "../lib/utils";
import { Status, type Tone } from "./status";

// Paired effect / confidence-interval forest plot, centred on a reference line (usually zero).
// Positive is oriented toward improvement even for lower-is-better metrics (the caller supplies
// `directionNote` or `betterLabel`/`worseLabel` so the transformation is always explicit).
// Numbers never live only in a hover tooltip: every row shows its point estimate, interval and N
// beside the plot, and a visually-hidden table carries the full dataset for screen readers.

export type ForestGuard = {
  label: string;
  passed: boolean | null;
};

export type ForestRow = {
  id: string;
  label: string;
  /** Optional short detail beneath the label (model key, quantisation, preset). */
  subtitle?: string;
  /** Paired effect estimate (oriented positive = improvement). Null when not estimable. */
  estimate: number | null;
  /** Lower bound of confidence interval. */
  low?: number | null;
  /** Upper bound of confidence interval. */
  high?: number | null;
  /** Paired sample size. */
  n: number;
  /** Mark the reference/baseline row. */
  baseline?: boolean;
  /** Optional status word (e.g. "Adopt", "Reject", "Unclear", "Baseline"). */
  verdict?: { label: string; tone: Tone };
  /** Optional guardrail outcomes shown with explicit pass/fail icons and labels. */
  guards?: readonly ForestGuard[];
};

export type ForestPlotProps = {
  /** Accessible name and table caption describing what is compared. */
  label: string;
  rows: readonly ForestRow[];
  /** Formats an effect value on the axis and in the readout (e.g. `v => `${v >= 0 ? "+" : ""}${v.toFixed(2)} pts``). */
  formatValue: (value: number) => string;
  /** Reference line value (default `0`). */
  reference?: number;
  /** Label for the reference line (default `"Baseline (0)"`). */
  referenceLabel?: string;
  /** Optional minimum worthwhile effect threshold (drawn as a shaded band from `reference` to `minEffect`). */
  minEffect?: number;
  /** Label for the minimum effect band (e.g. `"Min effect (+0.5 pts)"`). */
  minEffectLabel?: string;
  /** Explicit axis direction labels (default `"Worse"` and `"Better"`). */
  worseLabel?: string;
  betterLabel?: string;
  /** Short note explaining metric orientation or CI level (e.g. `"95% paired bootstrap CI · positive = lower CER"`). */
  note?: string;
  /** Currently selected row id. */
  selectedId?: string | null;
  /** Called when a row is clicked or activated with the keyboard. */
  onSelect?: (row: ForestRow) => void;
  className?: string;
};

const PLOT_PAD_X = 14;
const ROW_H = 44;
const AXIS_H = 28;

const VERDICT_COLOUR: Record<Tone, string> = {
  neutral: "var(--muted-foreground)",
  info: "var(--info)",
  success: "var(--success)",
  warning: "var(--warning)",
  danger: "var(--danger)",
};

/** Horizontal forest plot of paired effect estimates with confidence intervals, minimum-effect band, guardrails and verdicts. */
export function ForestPlot({
  label,
  rows,
  formatValue,
  reference = 0,
  referenceLabel = "No change",
  minEffect,
  minEffectLabel,
  worseLabel = "Worse",
  betterLabel = "Better",
  note,
  selectedId,
  onSelect,
  className,
}: ForestPlotProps) {
  const plotRef = React.useRef<HTMLDivElement | null>(null);
  const plotWidth = useContainerWidth(plotRef, 360);

  const scale = React.useMemo(() => {
    const vals: number[] = [reference];
    if (minEffect !== undefined && Number.isFinite(minEffect)) vals.push(minEffect);
    for (const r of rows) {
      if (r.estimate !== null && Number.isFinite(r.estimate)) vals.push(r.estimate);
      if (r.low !== undefined && r.low !== null && Number.isFinite(r.low)) vals.push(r.low);
      if (r.high !== undefined && r.high !== null && Number.isFinite(r.high)) vals.push(r.high);
    }
    const rawMin = Math.min(...vals);
    const rawMax = Math.max(...vals);
    return niceScale(rawMin, rawMax, 5);
  }, [rows, reference, minEffect]);

  const innerW = Math.max(120, plotWidth - PLOT_PAD_X * 2);
  const span = scale.max - scale.min || 1;
  const xOf = (v: number) => PLOT_PAD_X + ((v - scale.min) / span) * innerW;

  const refX = xOf(reference);
  const minEffX = minEffect !== undefined && Number.isFinite(minEffect) ? xOf(minEffect) : null;
  const hasGuards = rows.some((r) => r.guards && r.guards.length > 0);
  const hasVerdicts = rows.some((r) => r.verdict);

  // Thin axis labels when ticks would collide horizontally (always keep evenly spaced labels).
  const labelTicks = React.useMemo(() => {
    const maxLabels = Math.max(2, Math.floor(innerW / 68));
    if (scale.ticks.length <= maxLabels) return scale.ticks;
    const stride = Math.ceil(scale.ticks.length / maxLabels);
    const picked = scale.ticks.filter((_, idx) => idx % stride === 0);
    const last = scale.ticks[scale.ticks.length - 1];
    if (
      last !== undefined &&
      picked[picked.length - 1] !== last &&
      innerW - (xOf(picked[picked.length - 1]!) - PLOT_PAD_X) > 48
    ) {
      picked.push(last);
    }
    return picked;
  }, [scale.ticks, innerW]);

  const gridCols = `minmax(145px, 1.2fr) minmax(220px, 2fr) minmax(150px, auto) 44px${hasGuards ? " minmax(100px, auto)" : ""}${hasVerdicts ? " 90px" : ""}`;

  return (
    <figure className={cn("rounded-surface border border-border bg-card text-card-foreground", className)}>
      <figcaption className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border px-4 py-2.5">
        <span className="type-label text-foreground">{label}</span>
        {note && <span className="type-caption text-muted-foreground">{note}</span>}
      </figcaption>

      <div className="overflow-x-auto">
        <div className="min-w-[640px]">
          {/* Header row */}
          <div
            className="grid items-end gap-3 border-b border-border bg-surface-sunken px-4 py-1.5 type-caption text-muted-foreground"
            style={{ gridTemplateColumns: gridCols }}
          >
            <div>Candidate</div>
            <div ref={plotRef} className="flex items-center justify-between gap-2 px-1">
              <span className="inline-flex items-center gap-1">
                <ArrowLeft aria-hidden className="size-3" />
                {worseLabel}
              </span>
              <span className="text-foreground/70">{referenceLabel}</span>
              <span className="inline-flex items-center gap-1">
                {betterLabel}
                <ArrowRight aria-hidden className="size-3" />
              </span>
            </div>
            <div className="text-right">Effect (CI)</div>
            <div className="text-right">N</div>
            {hasGuards && <div>Guards</div>}
            {hasVerdicts && <div className="text-right">Verdict</div>}
          </div>

          {/* Data rows */}
          <div role="list" aria-label={label} className="divide-y divide-border">
            {rows.map((row) => {
              const isSelected = selectedId === row.id;
              const interactive = Boolean(onSelect);
              const pointColour = row.baseline
                ? "var(--muted-foreground)"
                : row.verdict
                  ? VERDICT_COLOUR[row.verdict.tone]
                  : "var(--primary)";

              const hasInterval =
                row.low !== undefined &&
                row.low !== null &&
                row.high !== undefined &&
                row.high !== null &&
                Number.isFinite(row.low) &&
                Number.isFinite(row.high);
              const hasEstimate = row.estimate !== null && Number.isFinite(row.estimate);

              const content = (
                <>
                  <div className="min-w-0">
                    <div
                      className={cn("truncate type-label", row.baseline ? "text-muted-foreground" : "text-foreground")}
                    >
                      {row.label}
                    </div>
                    {row.subtitle && <div className="truncate type-caption text-muted-foreground">{row.subtitle}</div>}
                  </div>

                  {/* SVG track */}
                  <div className="h-[44px] w-full">
                    <svg
                      width={plotWidth}
                      height={ROW_H}
                      className="block h-full w-full overflow-visible"
                      aria-hidden="true"
                    >
                      {/* Gridlines */}
                      {scale.ticks.map((t) => {
                        const tx = xOf(t);
                        return (
                          <line
                            key={t}
                            x1={tx}
                            x2={tx}
                            y1={0}
                            y2={ROW_H}
                            stroke="var(--border)"
                            strokeOpacity={t === reference ? 0 : 0.55}
                            strokeWidth={1}
                          />
                        );
                      })}

                      {/* Minimum worthwhile effect band */}
                      {minEffX !== null && (
                        <rect
                          x={Math.min(refX, minEffX)}
                          y={0}
                          width={Math.max(1, Math.abs(minEffX - refX))}
                          height={ROW_H}
                          fill="var(--primary)"
                          fillOpacity={0.09}
                        />
                      )}

                      {/* Reference (zero) line */}
                      <line
                        x1={refX}
                        x2={refX}
                        y1={0}
                        y2={ROW_H}
                        stroke="var(--muted-foreground)"
                        strokeDasharray="3 3"
                        strokeWidth={1.25}
                      />

                      {/* Minimum effect dashed boundary */}
                      {minEffX !== null && (
                        <line
                          x1={minEffX}
                          x2={minEffX}
                          y1={0}
                          y2={ROW_H}
                          stroke="var(--primary)"
                          strokeOpacity={0.55}
                          strokeDasharray="2 2"
                          strokeWidth={1}
                        />
                      )}

                      {/* Confidence interval whisker */}
                      {hasInterval && (
                        <>
                          <line
                            x1={xOf(row.low!)}
                            x2={xOf(row.high!)}
                            y1={ROW_H / 2}
                            y2={ROW_H / 2}
                            stroke={pointColour}
                            strokeWidth={2}
                            strokeLinecap="round"
                          />
                          <line
                            x1={xOf(row.low!)}
                            x2={xOf(row.low!)}
                            y1={ROW_H / 2 - 4}
                            y2={ROW_H / 2 + 4}
                            stroke={pointColour}
                            strokeWidth={1.5}
                          />
                          <line
                            x1={xOf(row.high!)}
                            x2={xOf(row.high!)}
                            y1={ROW_H / 2 - 4}
                            y2={ROW_H / 2 + 4}
                            stroke={pointColour}
                            strokeWidth={1.5}
                          />
                        </>
                      )}

                      {/* Point estimate marker */}
                      {hasEstimate &&
                        (row.baseline ? (
                          <polygon
                            points={`${xOf(row.estimate!)},${ROW_H / 2 - 5} ${xOf(row.estimate!) + 5},${ROW_H / 2} ${xOf(row.estimate!)},${ROW_H / 2 + 5} ${xOf(row.estimate!) - 5},${ROW_H / 2}`}
                            fill="var(--card)"
                            stroke={pointColour}
                            strokeWidth={2}
                          />
                        ) : (
                          <circle
                            cx={xOf(row.estimate!)}
                            cy={ROW_H / 2}
                            r={isSelected ? 5.5 : 4.5}
                            fill={pointColour}
                            stroke="var(--card)"
                            strokeWidth={1.5}
                          />
                        ))}
                    </svg>
                  </div>

                  {/* Formatted estimate & CI */}
                  <div className="whitespace-nowrap text-right font-mono type-caption tabular-nums">
                    {hasEstimate ? (
                      <>
                        <div className="font-medium text-foreground">{formatValue(row.estimate!)}</div>
                        {hasInterval && (
                          <div className="text-muted-foreground">
                            [{formatValue(row.low!)}, {formatValue(row.high!)}]
                          </div>
                        )}
                      </>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </div>

                  {/* Paired N */}
                  <div className="text-right font-mono type-caption tabular-nums text-muted-foreground">{row.n}</div>

                  {/* Guardrails */}
                  {hasGuards && (
                    <div className="flex flex-wrap gap-1">
                      {row.guards?.map((g) => (
                        <span
                          key={g.label}
                          className={cn(
                            "inline-flex items-center gap-0.5 rounded-control px-1.5 py-0.5 type-caption",
                            g.passed === true && "bg-success-subtle text-success",
                            g.passed === false && "bg-danger-subtle text-danger",
                            g.passed === null && "bg-muted text-muted-foreground",
                          )}
                        >
                          {g.passed === true && <Check aria-hidden className="size-3" />}
                          {g.passed === false && <X aria-hidden className="size-3" />}
                          <span>{g.label}</span>
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Verdict */}
                  {hasVerdicts && (
                    <div className="flex justify-end">
                      {row.verdict ? <Status tone={row.verdict.tone}>{row.verdict.label}</Status> : null}
                    </div>
                  )}
                </>
              );

              if (interactive) {
                return (
                  <div key={row.id} role="listitem">
                    <button
                      type="button"
                      onClick={() => onSelect?.(row)}
                      aria-pressed={isSelected}
                      style={{ gridTemplateColumns: gridCols }}
                      className={cn(
                        "grid w-full items-center gap-3 px-4 py-1 text-left transition-state focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                        isSelected ? "bg-accent" : "hover:bg-muted/60",
                      )}
                    >
                      {content}
                    </button>
                  </div>
                );
              }

              return (
                <div
                  key={row.id}
                  role="listitem"
                  style={{ gridTemplateColumns: gridCols }}
                  className={cn("grid items-center gap-3 px-4 py-1", isSelected && "bg-accent")}
                >
                  {content}
                </div>
              );
            })}
          </div>

          {/* Numeric axis footer */}
          <div
            className="grid items-center gap-3 border-t border-border bg-surface-sunken px-4 py-1"
            style={{ gridTemplateColumns: gridCols }}
          >
            <div className="type-caption text-muted-foreground">
              {minEffectLabel && (
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden
                    className="inline-block size-2.5 shrink-0 rounded-control border border-primary/50 bg-primary/15"
                  />
                  {minEffectLabel}
                </span>
              )}
            </div>
            <svg width={plotWidth} height={AXIS_H} className="block w-full overflow-visible" aria-hidden="true">
              {labelTicks.map((t) => {
                const tx = xOf(t);
                return (
                  <g key={t} transform={`translate(${tx}, 0)`}>
                    <line y1={0} y2={5} stroke="var(--border)" strokeWidth={1} />
                    <text
                      y={18}
                      textAnchor="middle"
                      fill="var(--muted-foreground)"
                      fontSize={11}
                      fontFamily="var(--font-mono)"
                    >
                      {formatValue(t)}
                    </text>
                  </g>
                );
              })}
            </svg>
            <div />
            <div />
            {hasGuards && <div />}
            {hasVerdicts && <div />}
          </div>
        </div>
      </div>

      {/* Screen-reader data table */}
      <VisuallyHidden>
        <table>
          <caption>{label}</caption>
          <thead>
            <tr>
              <th>Candidate</th>
              <th>Effect</th>
              <th>Interval</th>
              <th>N</th>
              <th>Verdict</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{r.label}</td>
                <td>{r.estimate !== null ? formatValue(r.estimate) : "Not evaluated"}</td>
                <td>
                  {r.low !== undefined && r.low !== null && r.high !== undefined && r.high !== null
                    ? `${formatValue(r.low)} to ${formatValue(r.high)}`
                    : "None"}
                </td>
                <td>{r.n}</td>
                <td>{r.verdict?.label ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </VisuallyHidden>
    </figure>
  );
}
