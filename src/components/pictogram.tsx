import { cn } from "../lib/utils";
import { numberWord } from "../lib/number-words";

// A pictogram: one row per thing counted, a picture for each `each` of them, so a child reads a graph by counting
// pictures and then by comparing rows. Learning-research's pictogram and tally round (`exercises/catalog/maths-ks1.json`,
// `pictogram_and_tally_builder`) reads a picture before a child draws one. Shaped that way because:
// - Each row's pictures are in a line from the left, so the longer row is seen as more without counting.
// - A key says what one picture stands for when it is more than one, so "each picture is two" is on the page, not in
//   the teacher's head: a child can be asked to halve a row.
// - The row labels are words; the accessible name is the graph in words, and `label` when the question is the graph.
// - Pictures are circles here, not clip-art: a picture stands for a thing without a drawing of one, the same as the
//   dot pictures do.
// - Theme roles only: the pictures are `primary`, the words the ink.

const MAX_ROWS = 8;
const MAX_PICTURES = 12;
const VIEW_W = 480;
const PICTURE_R = 9;
const PITCH = 26;
const ROW_H = 56; // a row's name sits above its pictures, so a long name never runs into them
const KEY_H = 26;
const MARGIN = 12;

/** One row of a pictogram: what it counts and how many things it has. */
export type PictogramRow = {
  /** The row's name, such as "Cats". */
  label: string;
  /** How many things, a whole number. */
  value: number;
};

/** Props of `Pictogram`. */
export type PictogramProps = {
  /** The rows, top to bottom: up to eight. */
  rows: readonly PictogramRow[];
  /** What one picture stands for: a whole number, 1 by default. */
  each?: number;
  /** What a screen reader hears; by default the rows, in words. */
  label?: string;
  /** Layout at the call site (its width; the picture keeps its proportions). */
  className?: string;
};

/** What one picture stands for, when it is more than one: "Each picture stands for two."; empty for one. */
function keyWords(each: number): string {
  return each > 1 ? `Each picture stands for ${numberWord(each) ?? each}.` : "";
}

/** The graph in words: "Cats, 3 pictures; dogs, 5 pictures", with the key after it when a picture is more than one. */
export function pictogramWords(rows: readonly PictogramRow[], each: number): string {
  const parts = rows.map((r) => {
    const count = r.value / each;
    return `${r.label}, ${numberWord(count) ?? count} ${count === 1 ? "picture" : "pictures"}`;
  });
  const key = keyWords(each);
  return key ? `${parts.join("; ")}. ${key}` : parts.join("; ");
}

/** A pictogram: a row of pictures per label, one picture for each `each`, and a key when `each` is more than one. */
export function Pictogram({ rows, each = 1, label, className }: PictogramProps) {
  if (!Number.isInteger(each) || each < 1) throw new RangeError(`each must be a whole number from 1, not ${each}`);
  if (rows.length > MAX_ROWS) throw new RangeError(`a pictogram has at most ${MAX_ROWS} rows, not ${rows.length}`);
  for (const r of rows) {
    if (!Number.isInteger(r.value) || r.value < 0 || r.value % each !== 0)
      throw new RangeError(`${r.label} must be a whole number of ${each}s, not ${r.value}`);
    if (r.value / each > MAX_PICTURES)
      throw new RangeError(`a row holds at most ${MAX_PICTURES} pictures, not ${r.value / each}`);
  }
  const key = keyWords(each);
  const height = MARGIN * 2 + rows.length * ROW_H + (key ? KEY_H : 0);
  return (
    <svg
      viewBox={`0 0 ${VIEW_W} ${Math.max(height, ROW_H + MARGIN * 2)}`}
      role="img"
      aria-label={label ?? pictogramWords(rows, each)}
      className={cn("block w-full", className)}
    >
      {rows.map((row, r) => {
        const top = MARGIN + r * ROW_H;
        const pictures = row.value / each;
        return (
          <g key={`row-${r}`}>
            <text x={MARGIN} y={top + 16} fontSize={16} className="fill-foreground">
              {row.label}
            </text>
            {Array.from({ length: pictures }, (_, i) => (
              <circle
                key={`pic-${r}-${i}`}
                cx={MARGIN + PICTURE_R + i * PITCH}
                cy={top + 38}
                r={PICTURE_R}
                className="fill-primary"
              />
            ))}
          </g>
        );
      })}
      {key && (
        <text x={MARGIN} y={MARGIN + rows.length * ROW_H + 16} fontSize={14} className="fill-muted-foreground">
          {key}
        </text>
      )}
    </svg>
  );
}
