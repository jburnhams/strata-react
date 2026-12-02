import * as React from "react";
import { Button as AriaButton } from "react-aria-components";
import type { AxisDirection } from "../lib/eval-charts";
import { cn } from "../lib/utils";

// Candidate-by-slice breakdown table with subtle value/delta tinting and explicit low-N
// suppression/flagging so tiny slices are never mistaken for stable findings.

export type SliceColumn = {
  id: string;
  label: string;
  /** Optional slice sample size shown in the column header. */
  n?: number;
};

export type SliceCell = {
  value: number | null;
  /** Optional difference vs baseline (positive = improvement when `deltaPositiveIsBetter` is true, or raw delta formatted by `formatDelta`). */
  delta?: number | null;
  /** Optional per-cell sample size (when candidate coverage varies across a slice). */
  n?: number;
};

export type SliceRow = {
  id: string;
  label: string;
  subtitle?: string;
  baseline?: boolean;
  cells: Readonly<Record<string, SliceCell | undefined>>;
};

export type SliceMatrixProps = {
  /** Accessible name and table caption. */
  label: string;
  columns: readonly SliceColumn[];
  rows: readonly SliceRow[];
  formatValue: (value: number) => string;
  /** Optional formatter for cell delta vs baseline. */
  formatDelta?: (delta: number) => string;
  /** Whether higher or lower values are better (controls tint direction). */
  direction: AxisDirection;
  /** Cells with `n < lowNThreshold` are muted and marked as low-N (default `5`). */
  lowNThreshold?: number;
  /** Optional note shown in the header (e.g. metric name, direction, low-N rule). */
  note?: string;
  selectedCell?: { rowId: string; columnId: string } | null;
  onCellSelect?: (row: SliceRow, column: SliceColumn, cell: SliceCell | undefined) => void;
  className?: string;
};

/** Candidate × dataset-slice matrix with subtle performance tinting, deltas vs baseline and low-N flagging. */
export function SliceMatrix({
  label,
  columns,
  rows,
  formatValue,
  formatDelta,
  direction,
  lowNThreshold = 5,
  note,
  selectedCell,
  onCellSelect,
  className,
}: SliceMatrixProps) {
  const { minVal, maxVal } = React.useMemo(() => {
    const vals: number[] = [];
    for (const r of rows) {
      for (const c of columns) {
        const v = r.cells[c.id]?.value;
        if (typeof v === "number" && Number.isFinite(v)) vals.push(v);
      }
    }
    return vals.length ? { minVal: Math.min(...vals), maxVal: Math.max(...vals) } : { minVal: 0, maxVal: 1 };
  }, [rows, columns]);

  const span = maxVal - minVal || 1;

  const cellTint = (value: number | null | undefined, lowN: boolean): React.CSSProperties | undefined => {
    if (value === null || value === undefined || !Number.isFinite(value) || lowN) return undefined;
    const norm = (value - minVal) / span; // 0..1
    const goodness = direction === "higher" ? norm : 1 - norm; // 0 = worst, 1 = best
    // Keep opacity subtle (0% to 18%) so foreground ink contrast remains high in light and dark modes.
    const pct = Math.round(goodness * 18);
    if (pct <= 1) return undefined;
    return {
      backgroundColor: `color-mix(in oklch, var(--primary) ${pct}%, transparent)`,
    };
  };

  return (
    <figure className={cn("rounded-surface border border-border bg-card text-card-foreground", className)}>
      <figcaption className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border px-4 py-2.5">
        <span className="type-label text-foreground">{label}</span>
        {note && <span className="type-caption text-muted-foreground">{note}</span>}
      </figcaption>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <caption className="sr-only">{label}</caption>
          <thead>
            <tr className="border-b border-border bg-surface-sunken type-caption text-muted-foreground">
              <th scope="col" className="px-4 py-2 font-medium">
                Candidate
              </th>
              {columns.map((col) => (
                <th key={col.id} scope="col" className="px-3 py-2 text-right font-medium">
                  <div className="text-foreground">{col.label}</div>
                  {col.n !== undefined && <div className="font-mono tabular-nums text-muted-foreground">n={col.n}</div>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((row) => (
              <tr key={row.id} className={row.baseline ? "bg-surface-sunken/40" : undefined}>
                <th scope="row" className="px-4 py-2 font-normal">
                  <div className={cn("type-label", row.baseline ? "text-muted-foreground" : "text-foreground")}>
                    {row.label}
                  </div>
                  {row.subtitle && <div className="type-caption text-muted-foreground">{row.subtitle}</div>}
                </th>
                {columns.map((col) => {
                  const cell = row.cells[col.id];
                  const effectiveN = cell?.n ?? col.n;
                  const isLowN = effectiveN !== undefined && effectiveN < lowNThreshold;
                  const isSelected = selectedCell?.rowId === row.id && selectedCell?.columnId === col.id;
                  const hasValue = cell !== undefined && cell.value !== null && Number.isFinite(cell.value);
                  const hasDelta =
                    !row.baseline &&
                    formatDelta !== undefined &&
                    cell?.delta !== undefined &&
                    cell.delta !== null &&
                    Number.isFinite(cell.delta);

                  const inner = (
                    <div className="flex flex-col items-end font-mono tabular-nums">
                      <span
                        className={cn(
                          "type-body-sm font-medium",
                          !hasValue || isLowN ? "text-muted-foreground" : "text-foreground",
                        )}
                      >
                        {hasValue ? formatValue(cell.value!) : "—"}
                      </span>
                      {hasDelta && (
                        <span className="type-caption text-muted-foreground">{formatDelta(cell.delta!)}</span>
                      )}
                      {cell?.n !== undefined && (
                        <span className="type-caption text-muted-foreground">
                          n={cell.n}
                          {isLowN ? " (low N)" : ""}
                        </span>
                      )}
                      {cell?.n === undefined && isLowN && (
                        <span className="type-caption text-muted-foreground">low N</span>
                      )}
                    </div>
                  );

                  return (
                    <td
                      key={col.id}
                      style={cellTint(cell?.value, isLowN)}
                      className={cn(
                        "border-l border-border/60 p-0 text-right align-middle",
                        isSelected && "ring-2 ring-inset ring-ring",
                      )}
                    >
                      {onCellSelect ? (
                        <AriaButton
                          onPress={() => onCellSelect(row, col, cell)}
                          aria-pressed={isSelected}
                          className="block h-full w-full cursor-pointer px-3 py-2 text-right transition-state hover:bg-accent/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                        >
                          {inner}
                        </AriaButton>
                      ) : (
                        <div className="px-3 py-2">{inner}</div>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
