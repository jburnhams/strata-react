import type * as React from "react";
import { format } from "../lib/format";
import { cn } from "../lib/utils";
import { numberWord } from "../lib/number-words";
import { Picture } from "./picture";

// The two charts beside a pictogram that a learner of six or seven reads: a block diagram and a simple table (national
// curriculum, mathematics, Year 2, statistics: "interpret and construct simple pictograms, tally charts, block diagrams
// and simple tables"). `ChartBuilder` is for making one; these only show one, so a question can sit under them. Shaped
// that way because:
// - A block is one thing, drawn apart from the next, so a column can be counted as well as compared; the axis numbers
//   are for reading across once counting is easy, and `axis={false}` leaves them off.
// - Columns stand on one line: the taller is more.
// - The table is a real one, two columns, its names as row headers.
// - A reader who cannot read the names yet has each thing's picture, and `onHear` is given a name as a mouse comes over
//   its column or row, or a finger taps it, for the app to say. The count is not said: that is what the chart is read for.
// - The name is the chart in words, or `label` where that is the answer.

/** One column of a block diagram, or one row of a table. */
export type CountChartRow = {
  /** What was counted, such as "Cats". */
  label: string;
  /** How many: a whole number. */
  value: number;
  /** Its picture (a `Picture` name), drawn with its name. */
  picture?: string;
};

/** Props of `BlockDiagram`. */
export type BlockDiagramProps = {
  /** The columns, left to right: one to six. */
  rows: readonly CountChartRow[];
  /** Numbers up the side; on by default. */
  axis?: boolean;
  /** Given the name of a column a mouse comes over, or a finger taps. */
  onHear?: (label: string) => void;
  /** The address of a row's `picture`, for an app with pictures of its own. */
  art?: Art;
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
const THING = 40;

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

type Art = (id: string) => string | undefined;

/** A row's picture: the app's own where `art` has an address for it, else the named icon. Its name is beside it. */
function Thing({ name, art, className }: { name: string; art?: Art; className: string }) {
  const src = art?.(name);
  return src ? (
    <img src={src} alt="" draggable={false} className={cn("object-contain", className)} />
  ) : (
    <Picture name={name} label="" className={cn("object-contain", className)} />
  );
}

/** How far a finger may slip and still be a tap, in CSS pixels. */
const SLIP = 10;
/** Where the last finger came down. One for the page: a chart follows one tap at a time. */
let down: { id: number; x: number; y: number } | undefined;

/** What says `label`: a mouse over it, or a tap of a finger, which has no "over". As the finger lifts: one that went on
 * to scroll the page is cancelled, and one that was dragged away has moved (a touch stays with the row it began on, even
 * when it lifts off the chart), so neither says anything. */
const heard = (label: string, onHear?: (label: string) => void) =>
  onHear && {
    onPointerEnter: (e: React.PointerEvent) => e.pointerType === "mouse" && onHear(label),
    onPointerDown: (e: React.PointerEvent) => {
      down = { id: e.pointerId, x: e.clientX, y: e.clientY };
    },
    onPointerUp: (e: React.PointerEvent) => {
      if (e.pointerType === "mouse" || down?.id !== e.pointerId) return;
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) <= SLIP) onHear(label);
    },
  };

/** The most room a name can need at 16 units high. */
const widest = (name: string) => [...name].reduce((sum, letter) => sum + (/[MWmw@]/.test(letter) ? 16 : 9.5), 0);

/** The counts in words: "Cats, three; dogs, five". */
export function countChartWords(rows: readonly CountChartRow[]): string {
  return rows.map((r) => `${r.label}, ${numberWord(r.value) ?? format.integer(r.value)}`).join("; ");
}

/** A block diagram: a column of blocks for each thing counted, one block for each, with numbers up the side. */
export function BlockDiagram({ rows, axis = true, onHear, art, label, className }: BlockDiagramProps) {
  check(rows, MAX_COLUMNS);
  const most = Math.max(1, ...rows.map((r) => r.value));
  if (most > MAX_BLOCKS) throw new RangeError(`a column holds at most ${MAX_BLOCKS} blocks, not ${most}`);
  const left = axis ? SIDE : HEAD;
  const width = left + rows.length * COLUMN + HEAD;
  const base = HEAD + most * BLOCK;
  const under = rows.some((r) => r.picture) ? THING + 4 : 0;
  return (
    <svg
      viewBox={`0 0 ${width} ${base + under + FOOT}`}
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
          <g key={row.label} data-column={row.label} {...heard(row.label, onHear)}>
            {/* The whole column is the target, not only its blocks: a thing nobody chose has none. */}
            <path
              d={`M${middle - COLUMN / 2} ${HEAD}h${COLUMN}V${base + under + FOOT}h${-COLUMN}Z`}
              className="fill-transparent"
            />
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
            {row.picture && (
              <foreignObject x={middle - THING / 2} y={base + 5} width={THING} height={THING}>
                <Thing name={row.picture} art={art} className="size-full" />
              </foreignObject>
            )}
            <text
              x={middle}
              y={base + under + 22}
              textAnchor="middle"
              fontSize={16}
              className="fill-foreground"
              {...long}
            >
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
  /** Given the name of a row a mouse comes over, or a finger taps. */
  onHear?: (label: string) => void;
  /** The address of a row's `picture`, for an app with pictures of its own. */
  art?: Art;
  /** The table's name for a screen reader; by default its first heading and its second. */
  label?: string;
  /** Layout at the call site. */
  className?: string;
};

/** A simple table: what was counted beside how many. */
export function CountTable({ rows, headings, onHear, art, label, className }: CountTableProps) {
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
          <tr key={row.label} {...heard(row.label, onHear)}>
            <th scope="row" className={cn(cell, "text-left font-normal")}>
              {row.picture && <Thing name={row.picture} art={art} className="mr-2 inline-block size-8 align-middle" />}
              {row.label}
            </th>
            <td className={cn(cell, "text-right tabular-nums")}>{format.integer(row.value || 0)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
