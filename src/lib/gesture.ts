// Pen and finger gestures on a board, as pure geometry plus one hook: what a stroke was (a tap, a ring, a tick, a
// line) is worked out here so each board and its tests share one set of tolerances. Pure functions take plain points.

/** A point of a stroke, in whatever units the caller works in. */
export type StrokeXY = readonly [number, number];

/** Movement under this many CSS px is a tap, not a drag. */
export const TAP_SLOP_PX = 10;

/** The length of a line through the points. */
export function strokeLength(points: readonly StrokeXY[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++)
    total += Math.hypot(points[i]![0] - points[i - 1]![0], points[i]![1] - points[i - 1]![1]);
  return total;
}

/** The middle of the box round the points. */
export function strokeCentre(points: readonly StrokeXY[]): [number, number] {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
}

/** A closed loop: its ends are nearer than a quarter of its length (the server's ring rule). */
export function isRing(points: readonly StrokeXY[]): boolean {
  const length = strokeLength(points);
  if (points.length < 3 || length < TAP_SLOP_PX * 2) return false;
  const a = points[0]!;
  const b = points[points.length - 1]!;
  return Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.25 * length;
}

/** Whether a point is inside the polygon (even-odd). */
export function insidePolygon([x, y]: StrokeXY, polygon: readonly StrokeXY[]): boolean {
  let hit = false;
  for (let i = 0; i < polygon.length; i++) {
    const [x1, y1] = polygon[i]!;
    const [x2, y2] = polygon[(i + 1) % polygon.length]!;
    if (y1 > y !== y2 > y && x < x1 + ((x2 - x1) * (y - y1)) / (y2 - y1)) hit = !hit;
  }
  return hit;
}

/** A named box: a thing on the board a stroke may select. */
export type GestureBox = { id: string; left: number; top: number; right: number; bottom: number };

const within = ([x, y]: StrokeXY, box: GestureBox, pad: number) =>
  x >= box.left - pad && x <= box.right + pad && y >= box.top - pad && y <= box.bottom + pad;

/** The box under a point, allowing `pad`; the one whose middle is nearest when several are. */
export function boxAt(boxes: readonly GestureBox[], point: StrokeXY, pad = 12): string | null {
  const away = (b: GestureBox) => Math.hypot((b.left + b.right) / 2 - point[0], (b.top + b.bottom) / 2 - point[1]);
  return boxes.filter((b) => within(point, b, pad)).sort((a, b) => away(a) - away(b))[0]?.id ?? null;
}

/**
 * The one thing a mark selects: a ring that encloses exactly one centre, else a tick, cross or underline whose middle
 * lies on (or just under) a box. `null` when it is a tap-sized nothing, hits nothing, or rings two.
 */
export function markedBox(boxes: readonly GestureBox[], points: readonly StrokeXY[]): string | null {
  if (strokeLength(points) < TAP_SLOP_PX) return null;
  if (isRing(points)) {
    const inside = boxes.filter((b) => insidePolygon([(b.left + b.right) / 2, (b.top + b.bottom) / 2], points));
    if (inside.length) return inside.length === 1 ? inside[0]!.id : null;
  }
  const centre = strokeCentre(points);
  const on = boxAt(boxes, centre, 12);
  if (on) return on;
  return (
    boxes.find(
      (b) =>
        centre[0] >= b.left - 12 && centre[0] <= b.right + 12 && centre[1] > b.bottom && centre[1] <= b.bottom + 36,
    )?.id ?? null
  );
}

/** The two things a drawn line joins: its first and last points each on a different one. */
export function joinedBoxes(
  boxes: readonly GestureBox[],
  points: readonly StrokeXY[],
  pad = 16,
): [string, string] | null {
  if (points.length < 2) return null;
  const a = boxAt(boxes, points[0]!, pad);
  const b = boxAt(boxes, points[points.length - 1]!, pad);
  return a !== null && b !== null && a !== b ? [a, b] : null;
}

/** The corners of a roughly drawn polygon: the line thinned (Douglas-Peucker) until only its turns are left. */
export function strokeCorners(points: readonly StrokeXY[], tolerance: number): [number, number][] {
  const thin = (from: number, to: number): number[] => {
    const [ax, ay] = points[from]!;
    const [bx, by] = points[to]!;
    const length = Math.hypot(bx - ax, by - ay);
    let far = -1;
    let best = tolerance;
    for (let i = from + 1; i < to; i++) {
      const [x, y] = points[i]!;
      const d = length ? Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / length : Math.hypot(x - ax, y - ay);
      if (d > best) [far, best] = [i, d];
    }
    return far < 0 ? [from, to] : [...thin(from, far), ...thin(far, to).slice(1)];
  };
  if (points.length < 3) return points.map((p) => [p[0], p[1]]);
  // A closed loop has no chord to measure from: split it at the point farthest from its start.
  const start = points[0]!;
  let far = 0;
  points.forEach((p, i) => {
    if (
      Math.hypot(p[0] - start[0], p[1] - start[1]) > Math.hypot(points[far]![0] - start[0], points[far]![1] - start[1])
    )
      far = i;
  });
  const kept =
    far > 0 && far < points.length - 1
      ? [...thin(0, far), ...thin(far, points.length - 1).slice(1)]
      : thin(0, points.length - 1);
  const corners = kept.map((i): [number, number] => [points[i]![0], points[i]![1]]);
  const first = corners[0]!;
  const last = corners[corners.length - 1]!;
  if (corners.length > 2 && Math.hypot(first[0] - last[0], first[1] - last[1]) <= tolerance * 2) corners.pop();
  // A start in the middle of a side is not a corner.
  return corners.filter((b, i) => {
    const a = corners[(i + corners.length - 1) % corners.length]!;
    const c = corners[(i + 1) % corners.length]!;
    const length = Math.hypot(c[0] - a[0], c[1] - a[1]);
    return (
      corners.length <= 3 ||
      Math.abs((c[0] - a[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (c[1] - a[1])) / (length || 1) > tolerance
    );
  });
}
