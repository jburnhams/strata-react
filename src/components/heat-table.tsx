import { cn } from "../lib/utils";
import { format } from "../lib/format";

// A table whose cells are tinted by their value (issue #469): a grid of measured values (models by tasks, hours by
// days) where the eye should find the high and low cells before reading. The rules that keep it honest:
// - The number stays in the cell, in text (`formatValue`); the tint is a second channel, never the only one, so a
//   person who cannot tell the tints apart, and a screen reader, lose nothing.
// - The tint is one hue (the primary) at a strength set by where the value sits between `domain`'s two ends, up to
//   45% so the text on it keeps its contrast in both schemes. A scale that went from red to green would carry a
//   judgement ("red is bad") the data may not make, and fails for colour-blind readers; `direction="lower"` flips
//   which end is strong for readings where lower is better, and the header says which.
// - A value that is not known (`null`) is a hatched cell with an en dash and the words "no data" for a screen reader,
//   distinct from a low value, which is only a pale one.
// - A real `table` with row and column headers, so it reads and navigates as one. Not React Aria's `Table`: that is
//   for rows a person sorts, selects and acts on (`DataTable`); this is a read-only matrix, as `ConfusionMatrix` is.

/** Props of `HeatTable`. */
export type HeatTableProps = {
  /** Names the table. */
  label: string;
  rows: readonly { id: string; label: string }[];
  columns: readonly { id: string; label: string }[];
  /** The value in a cell, or `null`/`undefined` when there is none. */
  value: (rowId: string, columnId: string) => number | null | undefined;
  /** The two ends of the tint scale, as numbers; the smallest and largest value by default. Share one `domain` between tables that are compared. */
  domain?: readonly [number, number];
  /** Which end is the strong tint: "higher" (default) or "lower" for readings where lower is better. */
  direction?: "higher" | "lower";
  /** How a value is written; three significant figures by default. */
  formatValue?: (value: number) => string;
  /** The words over the row-label column (what the rows are). */
  rowsLabel?: string;
  className?: string;
};

const HATCH =
  "repeating-linear-gradient(135deg, transparent 0 5px, color-mix(in oklch, var(--muted-foreground) 28%, transparent) 5px 6px)";

/** A table of measured values tinted by size, with the number in every cell and a hatched mark for a missing one. */
export function HeatTable({
  label,
  rows,
  columns,
  value,
  domain,
  direction = "higher",
  formatValue = (v) => format.significant(v),
  rowsLabel,
  className,
}: HeatTableProps) {
  const all = rows.flatMap((r) => columns.map((c) => value(r.id, c.id))).filter((v): v is number => v != null);
  const lo = domain?.[0] ?? Math.min(...all);
  const hi = domain?.[1] ?? Math.max(...all);
  const strength = (v: number) => {
    if (hi <= lo) return 0.5;
    const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo)));
    return direction === "higher" ? t : 1 - t;
  };
  return (
    <div className={cn("overflow-x-auto", className)}>
      <table className="w-full border-collapse text-left">
        <caption className="sr-only">
          {label} (darker cells are {direction === "higher" ? "higher" : "lower"} values; hatched cells have no data)
        </caption>
        <thead>
          <tr className="border-b border-border type-caption text-muted-foreground">
            <th scope="col" className="px-3 py-2 font-medium">
              {rowsLabel ?? <span className="sr-only">Row</span>}
            </th>
            {columns.map((c) => (
              <th key={c.id} scope="col" className="px-3 py-2 text-right font-medium text-foreground">
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b border-border/60 last:border-0">
              <th scope="row" className="type-label px-3 py-2 font-medium text-foreground">
                {r.label}
              </th>
              {columns.map((c) => {
                const v = value(r.id, c.id);
                if (v == null)
                  return (
                    <td
                      key={c.id}
                      data-missing
                      style={{ backgroundImage: HATCH }}
                      className="px-3 py-2 text-right text-muted-foreground"
                    >
                      <span aria-hidden>{format.missing}</span>
                      <span className="sr-only">no data</span>
                    </td>
                  );
                return (
                  <td
                    key={c.id}
                    style={{
                      backgroundColor: `color-mix(in oklch, var(--primary) ${Math.round(strength(v) * 45)}%, transparent)`,
                    }}
                    className="type-body-sm px-3 py-2 text-right tabular-nums text-foreground"
                  >
                    {formatValue(v)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
