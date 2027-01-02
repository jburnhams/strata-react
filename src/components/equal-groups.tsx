import type * as React from "react";
import { cn } from "../lib/utils";
import { numberWord } from "../lib/number-words";

// Equal groups: the same number of dots in each of several groups, each group in its own outline, so multiplication is
// seen as "groups of", not as a count of one heap. Learning-research's equal-groups and arrays builder
// (`exercises/catalog/maths-ks1.json`, `equal_groups_arrays_builder`) starts from this picture before it asks for a
// total. Shaped that way because:
// - Each group is drawn as its own outline, in a row, so "three groups of four" and "four groups of three" are visibly
//   different pictures with the same dots. A heap would hide the grouping, which is the point.
// - Dots within a group are a row of `perGroup`, left to right, so a group reads as one thing to count.
// - Named in words ("Three groups of four, twelve in all"); `label` when the total is the answer.
// - Theme roles only: the outlines are the ink and the dots `primary`.

const MAX = 10;
const DOT_PITCH = 22;
const DOT_R = 8;
const PAD = 10;
const GROUP_GAP = 14;
// Up to five in a row, and more in two even rows: a sixth group alone under five looked like something else.
const GROUPS_PER_ROW = 5;
const ROW_H = 56;
const MARGIN = 8;

/** Props of `EqualGroups`. */
export type EqualGroupsProps = {
  /** How many groups: 0 to 10. */
  groups: number;
  /** Dots in each group: 0 to 10. */
  perGroup: number;
  /** What a screen reader hears; by default the groups and the total, in words. */
  label?: string;
  /** Layout at the call site (its width; the picture keeps its proportions). */
  className?: string;
};

/** "Three groups of four, twelve in all"; singular at one group, and "none" for nothing. */
export function equalGroupsWords(groups: number, perGroup: number): string {
  const total = groups * perGroup;
  if (groups === 0 || perGroup === 0) return "No dots in any group";
  const g = `${numberWord(groups) ?? groups} ${groups === 1 ? "group" : "groups"}`;
  const p = numberWord(perGroup) ?? String(perGroup);
  const t = numberWord(total) ?? String(total);
  return `${g[0].toUpperCase()}${g.slice(1)} of ${p}, ${t} in all`;
}

/** Equal groups drawn as outlines, each holding `perGroup` dots in a row. */
export function EqualGroups({ groups, perGroup, label, className }: EqualGroupsProps) {
  for (const [name, n] of [
    ["groups", groups],
    ["perGroup", perGroup],
  ] as const)
    if (!Number.isInteger(n) || n < 0 || n > MAX)
      throw new RangeError(`${name} must be a whole number from 0 to ${MAX}, not ${n}`);
  const boxW = PAD * 2 + Math.max(perGroup, 1) * DOT_PITCH - (DOT_PITCH - DOT_R * 2);
  const boxH = PAD * 2 + DOT_R * 2;
  const perRow = groups <= GROUPS_PER_ROW ? groups : Math.ceil(groups / 2);
  const rows = groups <= GROUPS_PER_ROW ? 1 : 2;
  const height = MARGIN * 2 + rows * boxH + Math.max(rows - 1, 0) * (ROW_H - boxH);
  // Zero groups would leave a sliver of a picture; keep it at least as wide as it is tall so `w-full` cannot make it a tall gap.
  const width = Math.max(height, MARGIN * 2 + perRow * boxW + Math.max(perRow - 1, 0) * GROUP_GAP);
  const boxes: React.ReactElement[] = [];
  for (let g = 0; g < groups; g++) {
    const x0 = MARGIN + (g % perRow) * (boxW + GROUP_GAP);
    const y0 = MARGIN + Math.floor(g / perRow) * ROW_H;
    boxes.push(
      <rect
        key={`box-${g}`}
        x={x0}
        y={y0}
        width={boxW}
        height={boxH}
        rx={10}
        strokeWidth={2}
        className="fill-card stroke-foreground"
      />,
    );
    for (let d = 0; d < perGroup; d++)
      boxes.push(
        <circle
          key={`dot-${g}-${d}`}
          cx={x0 + PAD + DOT_R + d * DOT_PITCH}
          cy={y0 + PAD + DOT_R}
          r={DOT_R}
          className="fill-primary"
        />,
      );
  }
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={label ?? equalGroupsWords(groups, perGroup)}
      className={cn("block w-full", className)}
    >
      {boxes}
    </svg>
  );
}
