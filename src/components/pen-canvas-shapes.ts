// Geometry and names shared by the pen canvas and its joining layer.
import type { PenCanvasObject, SheetPoint } from "./pen-canvas";

export const points = (shape: readonly SheetPoint[]) => shape.map((p) => p.join(",")).join(" ");

export function inside([x, y]: SheetPoint, polygon: readonly SheetPoint[]): boolean {
  let hit = false;
  for (let i = 0; i < polygon.length; i++) {
    const [x1, y1] = polygon[i]!;
    const [x2, y2] = polygon[(i + 1) % polygon.length]!;
    if (y1 > y !== y2 > y && x < x1 + ((x2 - x1) * (y - y1)) / (y2 - y1)) hit = !hit;
  }
  return hit;
}

export function edgeDistance(p: SheetPoint, o: PenCanvasObject): number {
  if (o.shape.length === 1) return Math.hypot(p[0] - o.shape[0]![0], p[1] - o.shape[0]![1]);
  if (!o.line && inside(p, o.shape)) return 0;
  let best = Infinity;
  for (let i = 0; i < o.shape.length - (o.line ? 1 : 0); i++) {
    const a = o.shape[i]!;
    const b = o.shape[(i + 1) % o.shape.length]!;
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const norm = dx * dx + dy * dy;
    const t = norm ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / norm)) : 0;
    best = Math.min(best, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy));
  }
  return best;
}

export const labelOf = (o: PenCanvasObject, values: Readonly<Record<string, string>> | undefined) =>
  (o.labelFrom !== undefined && values && Object.hasOwn(values, o.labelFrom) ? values[o.labelFrom] : undefined) ??
  o.label;

// A printed line is not coloured, unless it is a hidden hit area (the side of a solid).
export const colourable = (o: PenCanvasObject) => (!o.line || !!o.hidden) && o.kind !== "guide" && o.kind !== "decor";

/** The thing a tap at `at` means: the highest `priority` within `reach`, then the nearest, then the one on top. */
export const hit = (objects: readonly PenCanvasObject[], at: SheetPoint, reach: number) =>
  objects
    .map((o, i) => ({ o, i, d: edgeDistance(at, o) }))
    .filter(({ d }) => d <= reach)
    .sort((a, b) => (b.o.priority ?? 0) - (a.o.priority ?? 0) || a.d - b.d || b.i - a.i)[0]?.o;

/** A character's width as a share of the font size, on the generous side of the text face's mean. */
const CHAR = 0.55;
const SIZES = [34, 28, 22, 18, 14] as const;

function wrap(words: readonly string[], most: number): string[] {
  const lines: string[] = [];
  for (const word of words) {
    const last = lines.at(-1);
    if (last !== undefined && last.length + 1 + word.length <= most) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

/**
 * A label as lines that fit inside its shape, at the largest size that fits; where none does, at the smallest, which
 * then runs over. A single word, a label that fits as it is
 * and one on a shape too small to hold text (a point, a line) stay on one line at the usual size.
 */
export function fitted(text: string, shape: readonly SheetPoint[]): { size: number; lines: string[] } {
  const { w, h } = bounds(shape);
  const words = text.split(/\s+/).filter(Boolean);
  const one = { size: SIZES[0] as number, lines: [text] };
  if (words.length < 2 || w < 60 || h < 30 || text.length * CHAR * SIZES[0] <= w * 0.95) return one;
  let made = one;
  for (const size of SIZES) {
    const lines = wrap(words, Math.floor((w * 0.92) / (CHAR * size)));
    made = { size, lines };
    if (lines.length * size * 1.15 <= h && lines.every((l) => l.length * CHAR * size <= w)) break;
  }
  return made;
}

/** The things that can be coloured, named by kind and place among their kind: "star 2". */
export function names(objects: readonly PenCanvasObject[]): Map<string, string> {
  const seen = new Map<string, number>();
  return new Map(
    objects.filter(colourable).map((o) => {
      const n = (seen.get(o.kind) ?? 0) + 1;
      seen.set(o.kind, n);
      return [o.id, `${o.kind} ${n}`];
    }),
  );
}

export const bounds = (shape: readonly SheetPoint[]) => {
  const xs = shape.map((p) => p[0]);
  const ys = shape.map((p) => p[1]);
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
};

/** The middle of the box around a shape. */
export const centre = (shape: readonly SheetPoint[]): SheetPoint => {
  const { x, y, w, h } = bounds(shape);
  return [x + w / 2, y + h / 2];
};
