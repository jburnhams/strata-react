import * as React from "react";
import { Button as AriaButton } from "react-aria-components";
import { format } from "../lib/format";
import { cn } from "../lib/utils";

// Classification confusion matrix and human-vs-model judge agreement matrix.
// Diagonal cells (correct / agreement) use the primary tint; off-diagonal cells (errors /
// disagreement) use the danger tint scaled by row share. Clicking any cell lets the app open
// the matching examples.

export type ConfusionSummaryStat = {
  label: string;
  value: string;
};

export type ConfusionMatrixProps = {
  /** Accessible name and caption. */
  label: string;
  /** Row labels (typically Ground Truth / Reference / Human Judge). */
  rowLabels: readonly string[];
  /** Column labels (defaults to `rowLabels` for square matrices). */
  colLabels?: readonly string[];
  /** Counts indexed as `counts[row][col]`. */
  counts: readonly (readonly number[])[];
  /** Axis title for rows (default `"Reference"`). */
  rowAxisLabel?: string;
  /** Axis title for columns (default `"Predicted"`). */
  colAxisLabel?: string;
  /** Show row-normalised percentage beneath the count (default `true`). */
  showPercent?: boolean;
  /** Optional summary stats rendered in a compact footer strip (e.g. Accuracy, Macro F1, κ). */
  summary?: readonly ConfusionSummaryStat[];
  selectedCell?: { row: number; col: number } | null;
  onCellSelect?: (selection: { row: number; col: number; rowLabel: string; colLabel: string; count: number }) => void;
  className?: string;
};

/** Interactive confusion or judge-agreement matrix with row-normalised percentages and clickable cells. */
export function ConfusionMatrix({
  label,
  rowLabels,
  colLabels = rowLabels,
  counts,
  rowAxisLabel = "Reference",
  colAxisLabel = "Predicted",
  showPercent = true,
  summary,
  selectedCell,
  onCellSelect,
  className,
}: ConfusionMatrixProps) {
  const rowTotals = React.useMemo(
    () => rowLabels.map((_, r) => (counts[r] ?? []).reduce((acc, v) => acc + (Number.isFinite(v) ? v : 0), 0)),
    [rowLabels, counts],
  );
  const grandTotal = React.useMemo(() => rowTotals.reduce((a, b) => a + b, 0), [rowTotals]);

  const cellStyle = (
    rowIdx: number,
    colIdx: number,
    count: number,
    rowTotal: number,
  ): React.CSSProperties | undefined => {
    if (count <= 0 || rowTotal <= 0) return undefined;
    const share = count / rowTotal;
    const isDiagonal = rowLabels[rowIdx] === colLabels[colIdx];
    const pct = Math.max(4, Math.round(share * 22));
    return {
      backgroundColor: `color-mix(in oklch, ${isDiagonal ? "var(--primary)" : "var(--danger)"} ${pct}%, transparent)`,
    };
  };

  return (
    <figure className={cn("rounded-surface border border-border bg-card text-card-foreground", className)}>
      <figcaption className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border px-4 py-2.5">
        <span className="type-label text-foreground">{label}</span>
        <span className="font-mono type-caption tabular-nums text-muted-foreground">N={grandTotal}</span>
      </figcaption>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <caption className="sr-only">{label}</caption>
          <thead>
            <tr className="border-b border-border bg-surface-sunken type-caption text-muted-foreground">
              <th scope="col" className="px-3 py-2 font-medium">
                {rowAxisLabel} \ {colAxisLabel}
              </th>
              {colLabels.map((c) => (
                <th key={c} scope="col" className="px-3 py-2 text-right font-medium text-foreground">
                  {c}
                </th>
              ))}
              <th scope="col" className="border-l border-border px-3 py-2 text-right font-medium">
                Total
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rowLabels.map((rLabel, rIdx) => {
              const rTotal = rowTotals[rIdx] ?? 0;
              return (
                <tr key={rLabel}>
                  <th scope="row" className="px-3 py-2 type-label font-medium text-foreground">
                    {rLabel}
                  </th>
                  {colLabels.map((cLabel, cIdx) => {
                    const count = counts[rIdx]?.[cIdx] ?? 0;
                    const share = rTotal > 0 ? count / rTotal : 0;
                    const isSelected = selectedCell?.row === rIdx && selectedCell?.col === cIdx;
                    const isDiagonal = rLabel === cLabel;

                    const inner = (
                      <div className="flex flex-col items-end font-mono tabular-nums">
                        <span
                          className={cn(
                            "type-body-sm",
                            count === 0
                              ? "text-muted-foreground/50"
                              : isDiagonal
                                ? "font-semibold text-foreground"
                                : "font-medium text-foreground",
                          )}
                        >
                          {count}
                        </span>
                        {showPercent && (
                          <span className="type-caption text-muted-foreground">
                            {count === 0 ? "0%" : format.share(share)}
                          </span>
                        )}
                      </div>
                    );

                    return (
                      <td
                        key={cLabel}
                        style={cellStyle(rIdx, cIdx, count, rTotal)}
                        className={cn(
                          "border-l border-border/60 p-0 text-right align-middle",
                          isSelected && "ring-2 ring-inset ring-ring",
                        )}
                      >
                        {onCellSelect ? (
                          <AriaButton
                            onPress={() =>
                              onCellSelect({
                                row: rIdx,
                                col: cIdx,
                                rowLabel: rLabel,
                                colLabel: cLabel,
                                count,
                              })
                            }
                            aria-pressed={isSelected}
                            aria-label={`${rowAxisLabel} ${rLabel}, ${colAxisLabel} ${cLabel}: ${count}`}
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
                  <td className="border-l border-border bg-surface-sunken/50 px-3 py-2 text-right font-mono type-caption tabular-nums text-muted-foreground">
                    {rTotal}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {summary && summary.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-border bg-surface-sunken px-4 py-2 type-caption">
          {summary.map((s) => (
            <div key={s.label} className="inline-flex items-baseline gap-1.5">
              <span className="text-muted-foreground">{s.label}:</span>
              <span className="font-mono font-medium tabular-nums text-foreground">{s.value}</span>
            </div>
          ))}
        </div>
      )}
    </figure>
  );
}
