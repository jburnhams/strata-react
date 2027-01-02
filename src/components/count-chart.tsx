import { format } from "../lib/format";
import { cn } from "../lib/utils";
import { numberWord } from "../lib/number-words";

// The two charts beside a pictogram that a learner of six or seven reads: a block diagram and a simple table (national
// curriculum, mathematics, Year 2, statistics: "interpret and construct simple pictograms, tally charts, block diagrams
// and simple tables"). `ChartBuilder` is for making one; these only show one, so a question can sit under them. Shaped
// that way because:
// - A block is one thing, drawn apart from the next, so a column can be counted as well as compared; the axis numbers
//   are for reading across once counting is easy, and `axis={false}` leaves them off.
// - Columns stand on one line: the taller is more.
// - The table is a real one, two columns, its names as row headers.
// - The name is the chart in words, or `label` where that is the answer.

/** One column of a block diagram, or one row of a table. */
export type CountChartRow = {
  /** What was counted, such as "Cats". */
  label: string;
  /** How many: a whole number. */
  value: number;
};

/** Props of `BlockDiagram`. */
export type BlockDiagramProps = {
  /** The columns, left to right: one to six. */
  rows: readonly CountChartRow[];
  /** Numbers up the side; on by default. */
  axis?: boolean;
  /** What a screen reader hears; by default the columns in words. */
  label?: string;
  /** Layout at the call site (its width; the picture keeps its proportions). */
  className?: string;
};

const MAX_COLUMNS = 6;
const MAX_BLOCKS = 12;
const BLOCK = 30;
const COLUMN = 76;
const SIDE = 34;
const FOOT = 34;
const HEAD = 12;

function check(rows: readonly CountChartRow[], most: number): void {
  if (rows.length < 1 || rows.length > most)
    throw new RangeError(`a chart has one to ${most} things, not ${rows.length}`);
  // Two columns called "Cats" have no right answer between them.
  const names = rows.map((r) => r.label);
  const twice = names.find((name, i) => names.indexOf(name) !== i);
  if (twice !== undefined) throw new RangeError(`each thing in a chart is counted once: ${twice} is there twice`);
  for (const r of rows)
    if (!Number.isInteger(r.value) || r.value < 0)
      throw new RangeError(`${r.label} must be a whole number, not ${r.value}`);
}

/** The most room a name can need at 16 units high. */
const widest = (name: string) => [...name].reduce((sum, letter) => sum + (/[MWmw@]/.test(letter) ? 16 : 9.5), 0);

/** The counts in words: "Cats, three; dogs, five". */
export function countChartWords(rows: readonly CountChartRow[]): string {
  return rows.map((r) => `${r.label}, ${numberWord(r.value) ?? format.integer(r.value)}`).join("; ");
}

/** A block diagram: a column of blocks for each thing counted, one block for each, with numbers up the side. */
export function BlockDiagram({ rows, axis = true, label, className }: BlockDiagramProps) {
  check(rows, MAX_COLUMNS);
  const most = Math.max(1, ...rows.map((r) => r.value));
  if (most > MAX_BLOCKS) throw new RangeError(`a column holds at most ${MAX_BLOCKS} blocks, not ${most}`);
  const left = axis ? SIDE : HEAD;
  const width = left + rows.length * COLUMN + HEAD;
  const base = HEAD + most * BLOCK;
  return (
    <svg
      viewBox={`0 0 ${width} ${base + FOOT}`}
      role="img"
      aria-label={label ?? countChartWords(rows)}
      className={cn("block w-full", className)}
    >
      {axis &&
        Array.from({ length: most + 1 }, (_, n) => (
          <text
            key={n}
            data-axis
            x={left - 10}
            y={base - n * BLOCK + 5}
            textAnchor="end"
            fontSize={15}
            className="fill-foreground tabular-nums"
          >
            {n}
          </text>
        ))}
      {rows.map((row, c) => {
        const middle = left + c * COLUMN + COLUMN / 2;
        // A long name is squeezed into its own column, never run into the next one's. Its width is guessed high, since
        // text cannot be measured here: a name near the limit is spaced out a little instead.
        const long =
          widest(row.label) > COLUMN - 6 ? { textLength: COLUMN - 6, lengthAdjust: "spacingAndGlyphs" as const } : {};
        return (
          <g key={row.label} data-column={row.label}>
            {Array.from({ length: row.value }, (_, n) => (
              <rect
                key={n}
                x={middle - 22}
                y={base - (n + 1) * BLOCK + 1.5}
                width={44}
                height={BLOCK - 3}
                rx={3}
                className="fill-primary"
              />
            ))}
            <text x={middle} y={base + 22} textAnchor="middle" fontSize={16} className="fill-foreground" {...long}>
              {row.label}
            </text>
          </g>
        );
      })}
      <line x1={left} x2={width - HEAD / 2} y1={base} y2={base} strokeWidth={3} className="stroke-foreground" />
    </svg>
  );
}

/** Props of `CountTable`. */
export type CountTableProps = {
  /** The rows, top to bottom: one to eight. */
  rows: readonly CountChartRow[];
  /** The two column headings, such as `["Pet", "How many"]`. */
  headings: readonly [string, string];
  /** The table's name for a screen reader; by default its first heading and its second. */
  label?: string;
  /** Layout at the call site. */
  className?: string;
};

/** A simple table: what was counted beside how many. */
export function CountTable({ rows, headings, label, className }: CountTableProps) {
  check(rows, 8);
  const cell = "border border-border px-4 py-2";
  return (
    <table
      aria-label={label ?? headings.join(", ")}
      className={cn("type-body w-full border-collapse bg-card", className)}
    >
      <thead>
        <tr>
          <th scope="col" className={cn(cell, "type-label text-left")}>
            {headings[0]}
          </th>
          <th scope="col" className={cn(cell, "type-label text-right")}>
            {headings[1]}
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.label}>
            <th scope="row" className={cn(cell, "text-left font-normal")}>
              {row.label}
            </th>
            <td className={cn(cell, "text-right tabular-nums")}>{format.integer(row.value || 0)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
