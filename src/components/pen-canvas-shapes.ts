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

export const colourable = (o: PenCanvasObject) => !o.line && o.kind !== "guide" && o.kind !== "decor";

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
