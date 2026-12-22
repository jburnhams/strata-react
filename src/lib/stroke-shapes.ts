// What was drawn in one pattern cell: the few marks a repeating stroke pattern uses (line, cross, dot, hoop, wave),
// told apart by their geometry. It is deliberately strict and says "?" when unsure: the server passes any mark in the
// right cell of a stroke pattern, so a wrong guess would be worse than none. Handwritten digits and words are not read.

/** A drawn line in a cell, as points in cell px. */
export type CellStroke = readonly (readonly [number, number])[];

/** The pattern's mark names, or "?". */
export type CellMark = "line" | "cross" | "dot" | "hoop" | "wave" | "?";

const length = (s: CellStroke) =>
  s.reduce((n, p, i) => (i ? n + Math.hypot(p[0] - s[i - 1]![0], p[1] - s[i - 1]![1]) : 0), 0);

const span = (s: CellStroke) =>
  Math.hypot(
    ...([0, 1].map((k) => Math.max(...s.map((p) => p[k]!)) - Math.min(...s.map((p) => p[k]!))) as [number, number]),
  );

const straight = (s: CellStroke) => Math.hypot(s.at(-1)![0] - s[0]![0], s.at(-1)![1] - s[0]![1]) >= 0.85 * length(s);

/** Whether the two straight strokes' ends lie on opposite sides of each other. */
function crosses(a: CellStroke, b: CellStroke): boolean {
  const side = (p: CellStroke[number], q: CellStroke[number], r: CellStroke[number]) =>
    Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  const [a0, a1, b0, b1] = [a[0]!, a.at(-1)!, b[0]!, b.at(-1)!];
  return side(a0, a1, b0) !== side(a0, a1, b1) && side(b0, b1, a0) !== side(b0, b1, a1);
}

/** How many times the line turns from rising to falling across its width. */
function swings(s: CellStroke): number {
  let turns = 0;
  let way = 0;
  let mark = s[0]![1];
  const least = 0.08 * span(s);
  for (const [, y] of s) {
    if (Math.abs(y - mark) < least) continue;
    const next = Math.sign(y - mark);
    if (way && next !== way) turns++;
    way = next;
    mark = y;
  }
  return turns;
}

/** Names the mark drawn by the strokes of one cell of side `size`. */
export function cellMark(strokes: readonly CellStroke[], size: number): CellMark {
  const drawn = strokes.filter((s) => s.length > 0);
  if (!drawn.length) return "?";
  if (drawn.every((s) => span(s) < size * 0.2)) return "dot";
  if (drawn.length === 2) return drawn.every(straight) && crosses(drawn[0]!, drawn[1]!) ? "cross" : "?";
  if (drawn.length > 2) return "?";
  const s = drawn[0]!;
  if (straight(s)) return "line";
  const gap = Math.hypot(s.at(-1)![0] - s[0]![0], s.at(-1)![1] - s[0]![1]);
  if (gap < 0.35 * span(s) && length(s) > 2 * span(s)) return "hoop";
  const xs = s.map((p) => p[0]);
  const wide = Math.max(...xs) - Math.min(...xs);
  return wide > 0.6 * gap && swings(s) >= 2 ? "wave" : "?";
}
