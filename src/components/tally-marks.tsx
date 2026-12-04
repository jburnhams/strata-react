import type * as React from "react";
import { cn } from "../lib/utils";
import { numberWord } from "../lib/number-words";

// Tally marks: strokes counted in fives, four upright and the fifth across them, so a child sees five at a glance and
// counts a row by fives. Learning-research's pictogram and tally exercise (`exercises/catalog/maths-ks1.json`,
// `pictogram_and_tally_builder`) builds a tally before it reads a picture from one. Shaped that way because:
// - The gate of five is the rule: four uprights and a diagonal across them, so five is one picture, not five strokes to
//   count one by one; any other grouping would teach a different picture.
// - Groups run left to right and wrap after five gates, so a count reads in rows of twenty-five.
// - An `img` named with the count in words ("Seven, in tally marks"); `label` when the count is the answer.
// - Theme roles only: the strokes are the ink, so dark mode needs nothing extra.

const MAX_COUNT = 50;
const GATES_PER_ROW = 5;
const GATE_W = 44; // width of one gate of five
const GAP = 14; // between gates
const STROKE_H = 44;
const MARGIN = 10;
const ROW_H = 60;

/** Props of `TallyMarks`. */
export type TallyMarksProps = {
  /** Strokes to show: 0 to 50. */
  count: number;
  /** What a screen reader hears; by default the count in words. */
  label?: string;
  /** Layout at the call site (its width; the picture keeps its proportions). */
  className?: string;
};

/** The count in words: "seven in tally marks"; zero is "no tally marks". */
export function tallyWords(count: number): string {
  if (count === 0) return "No tally marks";
  const word = numberWord(count) ?? String(count);
  return `${word[0].toUpperCase()}${word.slice(1)}, in tally marks`;
}

/** A row of tally gates: each gate is four strokes and a fifth across them, the last gate may be part-drawn. */
export function TallyMarks({ count, label, className }: TallyMarksProps) {
  if (!Number.isInteger(count) || count < 0 || count > MAX_COUNT)
    throw new RangeError(`count must be a whole number from 0 to ${MAX_COUNT}, not ${count}`);
  const gates = Math.ceil(count / 5);
  const rows = Math.max(1, Math.ceil(gates / GATES_PER_ROW));
  const width = MARGIN * 2 + GATES_PER_ROW * GATE_W + (GATES_PER_ROW - 1) * GAP;
  const height = MARGIN * 2 + rows * ROW_H;
  const strokes: React.ReactElement[] = [];
  for (let g = 0; g < gates; g++) {
    const inGate = Math.min(5, count - g * 5);
    const x0 = MARGIN + (g % GATES_PER_ROW) * (GATE_W + GAP);
    const y0 = MARGIN + Math.floor(g / GATES_PER_ROW) * ROW_H + 8;
    const uprights = Math.min(4, inGate);
    for (let s = 0; s < uprights; s++) {
      const x = x0 + 6 + s * 10;
      strokes.push(
        <line
          key={`g${g}-s${s}`}
          x1={x}
          y1={y0}
          x2={x}
          y2={y0 + STROKE_H}
          strokeWidth={3}
          strokeLinecap="round"
          className="stroke-foreground"
        />,
      );
    }
    if (inGate === 5)
      strokes.push(
        <line
          key={`g${g}-five`}
          x1={x0 + 0}
          y1={y0 + STROKE_H * 0.8}
          x2={x0 + 36}
          y2={y0 + STROKE_H * 0.2}
          strokeWidth={3}
          strokeLinecap="round"
          className="stroke-primary"
        />,
      );
  }
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={label ?? tallyWords(count)}
      className={cn("block w-full", className)}
    >
      {strokes}
    </svg>
  );
}
