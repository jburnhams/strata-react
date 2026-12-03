// Geometry for `FlowDiagram` (issue #467): where an edge runs between two nodes without crossing a third, and where
// its label sits without covering a node or another label. Pure functions on pixel boxes, so they are tested without
// a DOM. Orthogonal routes only (horizontal and vertical runs), as a flow chart is drawn: a diagonal reads as a
// different kind of relation, and orthogonal candidates are cheap to check exactly.

/** A point in pixels. */
export type Pt = readonly [number, number];

/** A node's box and shape: centre, half-width and half-height; a decision is a diamond inscribed in its box. */
export type Box = { id: string; cx: number; cy: number; hw: number; hh: number; diamond?: boolean };

const PAD = 8;

/** A routed run of an edge, kept so later edges do not lie along it. */
export type Seg = readonly [Pt, Pt];

/** Whether two axis-aligned segments lie along the same line and share more than a few pixels of it. */
function along(a: Seg, b: Seg): boolean {
  const horizontal = (s: Seg) => s[0][1] === s[1][1];
  if (horizontal(a) !== horizontal(b)) return false;
  const fixed = horizontal(a) ? 1 : 0; // the coordinate that stays put along the run
  const k = horizontal(a) ? 0 : 1; // the axis the run extends along
  if (Math.abs(a[0][fixed] - b[0][fixed]) > 6) return false;
  const [a0, a1] = [Math.min(a[0][k], a[1][k]), Math.max(a[0][k], a[1][k])];
  const [b0, b1] = [Math.min(b[0][k], b[1][k]), Math.max(b[0][k], b[1][k])];
  return Math.min(a1, b1) - Math.max(a0, b0) > 4;
}

/** Whether an axis-aligned segment crosses a box inflated by `pad`. */
function hits(a: Pt, b: Pt, box: Box, pad = PAD): boolean {
  const [x0, x1] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])];
  const [y0, y1] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])];
  return (
    x1 >= box.cx - box.hw - pad &&
    x0 <= box.cx + box.hw + pad &&
    y1 >= box.cy - box.hh - pad &&
    y0 <= box.cy + box.hh + pad
  );
}

/** The point where a ray from a node's centre toward `toward` leaves its outline (a rectangle, or a diamond). */
export function exitPoint(box: Box, toward: Pt): Pt {
  const dx = toward[0] - box.cx;
  const dy = toward[1] - box.cy;
  if (dx === 0 && dy === 0) return [box.cx, box.cy];
  const t = box.diamond
    ? 1 / (Math.abs(dx) / box.hw + Math.abs(dy) / box.hh)
    : Math.min(dx === 0 ? Infinity : box.hw / Math.abs(dx), dy === 0 ? Infinity : box.hh / Math.abs(dy));
  return [box.cx + dx * t, box.cy + dy * t];
}

/**
 * The path of an edge from one node to another as points from the first node's outline to the second's. `via` (pixel
 * waypoints) is used as given. Without it the first of these that crosses no other node wins: straight, one bend (across
 * then down, or down then across), two bends through the middle, then a loop out of the right or left side (for an edge
 * that goes back, as a retry does), then a detour over the top or under the bottom. A route that also keeps off the runs already `taken` by
 * other edges is preferred, so two edges do not lie along one line and read as one.
 */
export function routeEdge(
  from: Box,
  to: Box,
  others: readonly Box[],
  via?: readonly Pt[],
  taken: readonly Seg[] = [],
): Pt[] {
  // An edge from a step to itself is a short loop out of its right side, never a route between two points.
  if (from.id === to.id) {
    const x = from.cx + from.hw;
    return [
      [x, from.cy - 10],
      [x + 30, from.cy - 10],
      [x + 30, from.cy + 10],
      [x, from.cy + 10],
    ];
  }
  const a: Pt = [from.cx, from.cy];
  const b: Pt = [to.cx, to.cy];
  const free = (pts: readonly Pt[]) => pts.every((p, i) => i === 0 || !others.some((o) => hits(pts[i - 1]!, p, o)));
  let chosen: readonly Pt[];
  if (via && via.length > 0) chosen = [a, ...via, b];
  else {
    const mx = (a[0] + b[0]) / 2;
    const my = (a[1] + b[1]) / 2;
    const right = Math.max(from.cx + from.hw, to.cx + to.hw) + 36;
    const left = Math.min(from.cx - from.hw, to.cx - to.hw) - 36;
    const top = Math.min(from.cy - from.hh, to.cy - to.hh) - 36;
    const bottom = Math.max(from.cy + from.hh, to.cy + to.hh) + 36;
    const candidates: Pt[][] = [];
    if (a[0] === b[0] || a[1] === b[1]) candidates.push([a, b]);
    candidates.push(
      [a, [b[0], a[1]], b],
      [a, [a[0], b[1]], b],
      [a, [mx, a[1]], [mx, b[1]], b],
      [a, [a[0], my], [b[0], my], b],
      [a, [right, a[1]], [right, b[1]], b],
      [a, [left, a[1]], [left, b[1]], b],
      [a, [a[0], top], [b[0], top], b],
      [a, [a[0], bottom], [b[0], bottom], b],
    );
    const apart = (pts: readonly Pt[]) =>
      pts.every((p, i) => i === 0 || !taken.some((t) => along([pts[i - 1]!, p], t)));
    chosen =
      candidates.find((c) => free(c) && apart(c)) ??
      candidates.find(free) ??
      candidates[candidates.length > 3 ? 3 : 0]!;
  }
  const pts = [...chosen];
  // Trim the ends to the outlines: the line starts where it leaves the first node and its tip lies on the second.
  pts[0] = exitPoint(from, pts[1]!);
  pts[pts.length - 1] = exitPoint(to, pts[pts.length - 2]!);
  return dedupe(pts);
}

function dedupe(pts: Pt[]): Pt[] {
  return pts.filter((p, i) => i === 0 || p[0] !== pts[i - 1]![0] || p[1] !== pts[i - 1]![1]);
}

/** A label's box: centre and size in pixels. */
export type LabelBox = { cx: number; cy: number; w: number; h: number };

const overlaps = (l: LabelBox, b: { cx: number; cy: number; hw: number; hh: number }, pad = 4) =>
  Math.abs(l.cx - b.cx) < l.w / 2 + b.hw + pad && Math.abs(l.cy - b.cy) < l.h / 2 + b.hh + pad;

/**
 * Where an edge's label goes: centred on the path, on the longest run that has room, away from every node and from
 * labels already placed. It tries the middle of each run (longest first), then a quarter and three quarters along it,
 * then just beside it (where `lines`, the runs of the other edges, count as in the way too, so a label is not set on a
 * crossing); if nothing is clear it takes the middle of the longest run.
 */
export function placeLabel(
  path: readonly Pt[],
  text: string,
  nodes: readonly Box[],
  placed: readonly LabelBox[],
  lines: readonly Seg[] = [],
): LabelBox {
  const w = text.length * 6.6 + 12;
  const h = 18;
  const runs = path
    .slice(1)
    .map((p, i) => ({ a: path[i]!, b: p, len: Math.abs(p[0] - path[i]![0]) + Math.abs(p[1] - path[i]![1]) }))
    .sort((x, y) => y.len - x.len);
  const candidates: LabelBox[] = [];
  for (const t of [0.5, 0.25, 0.75])
    for (const r of runs)
      candidates.push({ cx: r.a[0] + (r.b[0] - r.a[0]) * t, cy: r.a[1] + (r.b[1] - r.a[1]) * t, w, h });
  for (const r of runs) {
    const horizontal = r.a[1] === r.b[1];
    const mid: Pt = [(r.a[0] + r.b[0]) / 2, (r.a[1] + r.b[1]) / 2];
    for (const side of [-1, 1])
      candidates.push(
        horizontal
          ? { cx: mid[0], cy: mid[1] + side * 16, w, h }
          : { cx: mid[0] + side * (w / 2 + 6), cy: mid[1], w, h },
      );
  }
  const onLine = (l: LabelBox) =>
    lines.some(([p, q]) => hits(p, q, { id: "", cx: l.cx, cy: l.cy, hw: l.w / 2, hh: l.h / 2 }, 1));
  const clear = (l: LabelBox) =>
    l.cx - l.w / 2 >= 0 &&
    l.cy - l.h / 2 >= 0 &&
    !onLine(l) &&
    !nodes.some((n) => overlaps(l, n)) &&
    !placed.some((p) => overlaps(l, { cx: p.cx, cy: p.cy, hw: p.w / 2, hh: p.h / 2 }, 2));
  return candidates.find(clear) ?? candidates[0]!;
}
