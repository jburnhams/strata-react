// The data of a drawing: strokes as vectors, every change as an operation, and the geometry that
// turns a stroke into SVG. No DOM here, so the model is unit tested without a layout engine and an
// app (or its server) can read, replay, export or re-apply a drawing with no React at all.
//
// Why vectors and operations, not a bitmap (strata-scan, 2026-11-29: feedback drawn on a compared
// page, "structured data with full history so undos can be done and can also be captured and applied
// as vectors independently not bitmap"):
// - A stroke is its brush and the points the pointer went through, in the drawing's own units (the
//   picture's pixels, say). It stays sharp at any zoom, can be picked, moved, resized, restyled,
//   annotated or deleted on its own, and a server can say which part of a page a note is about.
// - Every change is a `DrawingOp` (add, remove, change), each with what it needs to be undone:
//   `remove` keeps the stroke and its place, `change` keeps the fields before and after. So
//   `invertOp` needs no document, the log is the whole history, and `replay` rebuilds any state of
//   it from the start. A drag is one `change` (the points before and after), not a stream of moves.
// - How a stroke looks is data too (`Brush`): the tool's kind, colour, width, opacity, hardness and
//   nib. `strokeShape` is the one function that turns that into SVG, used by `DrawingLayer` on
//   screen and by `drawingToSvg` for export, so an exported drawing looks as it did when drawn.
//
// Rendering choices:
// - Opacity is the stroke's group's, not each segment's, so a translucent marker crossing itself is
//   one even tint, as a real felt-tip is, not darker at every overlap.
// - A round or square nib with no pressure is one stroked path (exact, and small); anything whose
//   width varies (pressure, a chisel's angle, a brush's taper) is a filled outline built from the
//   width at each point.
// - Hardness is a Gaussian blur of the edge (0 soft, 1 crisp), the pencil's grain is a fractal noise
//   mask: SVG filters, so they stay vectors and export with the drawing.

/** The shape of a tool's tip. A chisel is wide across `nibAngle` and thin along it, as a highlighter is. */
export type Nib = "round" | "square" | "chisel";

/** The kind of tool, which decides the defaults and how a stroke is drawn. */
export type BrushKind = "pen" | "pencil" | "marker" | "highlighter" | "brush";

/** How a stroke looks. All of it is data saved with the stroke. */
export type Brush = {
  kind: BrushKind;
  /** `#rrggbb`. The user's colour, not a theme role. */
  colour: string;
  /** Width in the drawing's units (its widest, for a stroke whose width varies). */
  width: number;
  /** 0 to 1, for the whole stroke. */
  opacity: number;
  /** 0 to 1: 1 a crisp edge, 0 a soft one (the edge blurs over about half the width). */
  hardness: number;
  nib: Nib;
  /** A chisel's angle in degrees from the x axis. Default 45. */
  nibAngle?: number;
  /** Whether the width follows the pen's pressure (or, for a mouse, how slowly it moved). */
  pressure: boolean;
  /** `multiply` darkens what it lies over, as a highlighter does. Default `normal`. */
  blend?: "normal" | "multiply";
  /** The colour turns through the rainbow along the stroke, always starting at red; `colour` is not used while this is on, and is kept for a tool that switches it off. */
  rainbow?: boolean;
};

/** A point a stroke passes through: x, y in the drawing's units, pressure 0 to 1 where it was measured, and milliseconds since the stroke began where it was recorded. */
export type StrokePoint = readonly [x: number, y: number, pressure?: number, time?: number];

/** One drawn element. */
export type Stroke = {
  /** Unique in its drawing. */
  id: string;
  brush: Brush;
  points: readonly StrokePoint[];
  /** What the person wrote about it. Absent (never empty) when there is none. */
  note?: string;
  /** When the stroke began, in milliseconds since the epoch: with each point's time, a response can be played back. */
  at?: number;
  /** A picture stamped instead of a line: its URL. It is a square `brush.width` on a side, centred on the first point. */
  stamp?: string;
};

/** A drawing: the size of its coordinate space and its strokes, bottom first. */
export type Drawing = {
  /** The coordinate space's width and height (the picture it is drawn on, in its pixels). */
  width: number;
  height: number;
  strokes: readonly Stroke[];
};

/** The fields of a stroke a `change` can replace. A note is cleared by `""`, never `undefined`, so an op survives a JSON round trip (an `undefined` field would vanish from it and the change would no longer clear the note). */
export type StrokeChange = Partial<Pick<Stroke, "points" | "brush" | "note">>;

/** One change to a drawing, carrying what it needs to be undone. */
export type DrawingOp =
  | { op: "add"; stroke: Stroke; index: number }
  | { op: "remove"; stroke: Stroke; index: number }
  | { op: "change"; id: string; before: StrokeChange; after: StrokeChange };

/** An axis-aligned box: left, top, right, bottom. */
export type Box = readonly [x0: number, y0: number, x1: number, y1: number];

/** A drawing with nothing on it. */
export function emptyDrawing(width: number, height: number): Drawing {
  return { width, height, strokes: [] };
}

/** The tools' starting brushes. The widths are for a drawing about 1000 units wide; scale them for another. */
export const BRUSHES: Readonly<Record<BrushKind, Brush>> = {
  pen: { kind: "pen", colour: "#1b1b1f", width: 3, opacity: 1, hardness: 1, nib: "round", pressure: true },
  pencil: { kind: "pencil", colour: "#3a3a40", width: 2.5, opacity: 0.85, hardness: 0.7, nib: "round", pressure: true },
  marker: { kind: "marker", colour: "#e5156b", width: 10, opacity: 0.9, hardness: 0.9, nib: "round", pressure: false },
  highlighter: {
    kind: "highlighter",
    colour: "#ffe600",
    width: 22,
    opacity: 0.4,
    hardness: 1,
    nib: "chisel",
    nibAngle: 60,
    pressure: false,
    blend: "multiply",
  },
  brush: { kind: "brush", colour: "#1f5fbf", width: 14, opacity: 0.8, hardness: 0.4, nib: "round", pressure: true },
};

/**
 * The feedback marker: thick, half see-through, a strong bright colour, so it shows on a white page,
 * a yellowed scan and black type alike and is never mistaken for the page's own ink. `scale` is the
 * drawing's width over 1000.
 */
export function feedbackMarker(scale = 1): Brush {
  return {
    kind: "marker",
    colour: "#ff1493",
    width: 24 * scale,
    opacity: 0.45,
    hardness: 1,
    nib: "round",
    pressure: false,
  };
}

/** The drawing after one operation. Pure: the drawing given is not changed. An op that does not apply (an unknown id) gives the drawing back as it was. */
export function applyOp(d: Drawing, op: DrawingOp): Drawing {
  if (op.op === "add") {
    const strokes = d.strokes.slice();
    strokes.splice(Math.min(Math.max(op.index, 0), strokes.length), 0, op.stroke);
    return { ...d, strokes };
  }
  if (op.op === "remove") {
    const at = d.strokes.findIndex((s) => s.id === op.stroke.id);
    if (at < 0) return d;
    return { ...d, strokes: d.strokes.filter((_, i) => i !== at) };
  }
  const at = d.strokes.findIndex((s) => s.id === op.id);
  if (at < 0) return d;
  const strokes = d.strokes.slice();
  strokes[at] = withChange(strokes[at], op.after);
  return { ...d, strokes };
}

function withChange(s: Stroke, c: StrokeChange): Stroke {
  const next: Stroke = { ...s, ...c };
  // A note that is cleared ("" in the op) is absent from the stroke, never "", so the stroke's JSON stays canonical.
  if ("note" in c && !c.note) delete next.note;
  return next;
}

/** The operation that undoes `op`. Needs no document: every op carries what it replaced. */
export function invertOp(op: DrawingOp): DrawingOp {
  if (op.op === "add") return { op: "remove", stroke: op.stroke, index: op.index };
  if (op.op === "remove") return { op: "add", stroke: op.stroke, index: op.index };
  return { op: "change", id: op.id, before: op.after, after: op.before };
}

/** Applies each operation in turn: the log from `useDrawing` rebuilds the drawing it made. */
export function replay(d: Drawing, ops: readonly DrawingOp[]): Drawing {
  return ops.reduce(applyOp, d);
}

/** The fields of `s` that `change` would replace, as they are now: the `before` of a change op. */
export function currentOf(s: Stroke, change: StrokeChange): StrokeChange {
  const before: StrokeChange = {};
  if ("points" in change) before.points = s.points;
  if ("brush" in change) before.brush = s.brush;
  if ("note" in change) before.note = s.note ?? "";
  return before;
}

/** A drawing scaled into another coordinate space (the same picture served at another size). Widths scale with the mean of the two factors. */
export function rescaleDrawing(d: Drawing, width: number, height: number): Drawing {
  if (d.width === width && d.height === height) return d;
  const sx = d.width ? width / d.width : 1;
  const sy = d.height ? height / d.height : 1;
  const sw = (sx + sy) / 2;
  return {
    width,
    height,
    strokes: d.strokes.map((s) => ({
      ...s,
      brush: { ...s.brush, width: s.brush.width * sw },
      points: s.points.map((p) => scalePoint(p, 0, 0, sx, sy)),
    })),
  };
}

/** The point at a new place, keeping its pressure and time. */
function movedTo(p: StrokePoint, x: number, y: number): StrokePoint {
  if (p.length <= 2) return [x, y];
  return p.length === 3 ? [x, y, p[2]] : [x, y, p[2], p[3]];
}

function scalePoint(p: StrokePoint, ox: number, oy: number, sx: number, sy: number): StrokePoint {
  return movedTo(p, ox + (p[0] - ox) * sx, oy + (p[1] - oy) * sy);
}

/** The box a stroke's points span, not counting its width. */
export function pointsBox(points: readonly StrokePoint[]): Box {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [x, y] of points) {
    if (x < x0) x0 = x;
    if (y < y0) y0 = y;
    if (x > x1) x1 = x;
    if (y > y1) y1 = y;
  }
  return points.length ? [x0, y0, x1, y1] : [0, 0, 0, 0];
}

/** The box a stroke covers, ink and all: its points' box grown by half its width. */
export function strokeBox(s: Stroke): Box {
  const [x0, y0, x1, y1] = pointsBox(s.points);
  const h = s.brush.width / 2;
  return [x0 - h, y0 - h, x1 + h, y1 + h];
}

/** The stroke's points moved by `dx`, `dy`. */
export function movePoints(points: readonly StrokePoint[], dx: number, dy: number): StrokePoint[] {
  return points.map((p) => movedTo(p, p[0] + dx, p[1] + dy));
}

/** The stroke's points mapped from the box `from` onto the box `to` (a resize by a corner). A box with no width or height keeps that axis. */
export function fitPoints(points: readonly StrokePoint[], from: Box, to: Box): StrokePoint[] {
  const fw = from[2] - from[0];
  const fh = from[3] - from[1];
  const sx = fw ? (to[2] - to[0]) / fw : 1;
  const sy = fh ? (to[3] - to[1]) / fh : 1;
  const dx = fw ? to[0] - from[0] : (to[0] + to[2]) / 2 - (from[0] + from[2]) / 2;
  const dy = fh ? to[1] - from[1] : (to[1] + to[3]) / 2 - (from[1] + from[3]) / 2;
  return points.map((p) => {
    const x = from[0] + (p[0] - from[0]) * sx + dx;
    const y = from[1] + (p[1] - from[1]) * sy + dy;
    return movedTo(p, x, y);
  });
}

/** Distance from a point to the segment a-b. */
function segmentDistance(px: number, py: number, a: StrokePoint, b: StrokePoint): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = dx * dx + dy * dy;
  const t = len ? Math.min(1, Math.max(0, ((px - a[0]) * dx + (py - a[1]) * dy) / len)) : 0;
  return Math.hypot(px - (a[0] + t * dx), py - (a[1] + t * dy));
}

/** Whether the point lies on the stroke's ink, or within `slop` units of it. */
export function hitsStroke(s: Stroke, x: number, y: number, slop = 0): boolean {
  const reach = s.brush.width / 2 + slop;
  // The curve that is drawn (`smoothPath`), not the straight lines between the points: at a corner they part by more than the slop.
  const pts = curvePoints(s.points);
  if (pts.length === 1) return Math.hypot(x - pts[0][0], y - pts[0][1]) <= reach;
  for (let i = 1; i < pts.length; i++) if (segmentDistance(x, y, pts[i - 1], pts[i]) <= reach) return true;
  return false;
}

/** The points of the path `smoothPath` draws, its curves cut into eight straight pieces each: what hit tests measure against. */
export function curvePoints(points: readonly StrokePoint[]): StrokePoint[] {
  if (points.length < 3) return points.slice();
  const out: StrokePoint[] = [points[0]];
  let from: readonly [number, number] = [points[0][0], points[0][1]];
  for (let i = 1; i < points.length - 1; i++) {
    const c = points[i];
    const n = points[i + 1];
    const to: [number, number] = [(c[0] + n[0]) / 2, (c[1] + n[1]) / 2];
    for (let k = 1; k <= 8; k++) {
      const t = k / 8;
      const u = 1 - t;
      out.push([
        u * u * from[0] + 2 * u * t * c[0] + t * t * to[0],
        u * u * from[1] + 2 * u * t * c[1] + t * t * to[1],
      ]);
    }
    from = to;
  }
  out.push(points[points.length - 1]);
  return out;
}

/** The topmost stroke under the point, or undefined. */
export function strokeAt(d: Drawing, x: number, y: number, slop = 0): Stroke | undefined {
  for (let i = d.strokes.length - 1; i >= 0; i--) if (hitsStroke(d.strokes[i], x, y, slop)) return d.strokes[i];
  return undefined;
}

/**
 * Fewer points along the same line (Ramer-Douglas-Peucker, within `tolerance` units), so a stroke
 * saved is a few dozen points, not one per pointer event. A point where the pressure changes by more
 * than a tenth is kept, so a pressed line keeps its swell.
 */
export function simplifyPoints(points: readonly StrokePoint[], tolerance: number): StrokePoint[] {
  if (points.length < 3) return points.slice();
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    let worst = -1;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const d = segmentDistance(points[i][0], points[i][1], points[a], points[b]);
      const dp = Math.abs((points[i][2] ?? 0.5) - ((points[a][2] ?? 0.5) + (points[b][2] ?? 0.5)) / 2);
      const score = dp > 0.1 ? Infinity : d;
      if (score > worst) {
        worst = score;
        at = i;
      }
    }
    if (at >= 0 && worst > tolerance) {
      keep[at] = 1;
      stack.push([a, at], [at, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/** The width of the stroke at point `i`: the brush's width, times its pressure where it follows it, times a chisel's angle against the stroke's direction. */
export function widthAt(brush: Brush, points: readonly StrokePoint[], i: number): number {
  const p = points[i];
  let w = brush.width;
  // A pressed stroke never vanishes: from a quarter of the width at no pressure to the whole at full.
  if (brush.pressure) w *= 0.25 + 0.75 * (p[2] ?? 0.5);
  if (brush.nib === "chisel" && points.length > 1) {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    const dir = Math.atan2(b[1] - a[1], b[0] - a[0]);
    // Across the nib the line is the nib's whole width; along it, a fifth.
    w *= 0.2 + 0.8 * Math.abs(Math.sin(dir - ((brush.nibAngle ?? 45) * Math.PI) / 180));
  }
  return w;
}

/** The width of the stroke at each of its points (`widthAt`). */
export function widthsOf(s: Stroke): number[] {
  return s.points.map((_, i) => widthAt(s.brush, s.points, i));
}

/** The colour of a rainbow stroke `distance` drawing units along it: a full turn every 24 widths. */
export function rainbowColour(distance: number, width: number): string {
  return `hsl(${Math.round((distance / (Math.max(1, width) * 24)) * 360) % 360} 90% 55%)`;
}

const fix = (n: number) => Math.round(n * 100) / 100;

/** Quadratic curves through `points`: to the first midpoint, through each point to the next midpoint, then to the last. `start` is "M" to begin a path, "L" to join one. */
function curveThrough(points: readonly (readonly [number, number])[], start: "M" | "L"): string {
  let d = `${start}${fix(points[0][0])} ${fix(points[0][1])}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i];
    const [nx, ny] = points[i + 1];
    d += `Q${fix(x)} ${fix(y)} ${fix((x + nx) / 2)} ${fix((y + ny) / 2)}`;
  }
  if (points.length > 1) {
    const last = points[points.length - 1];
    d += `L${fix(last[0])} ${fix(last[1])}`;
  }
  return d;
}

/** A smooth path through the points. One point is a zero-length line, which a round or square cap draws as a dot. */
export function smoothPath(points: readonly (readonly [number, number])[]): string {
  if (!points.length) return "";
  if (points.length === 1) {
    const [x, y] = points[0];
    return `M${fix(x)} ${fix(y)}L${fix(x)} ${fix(y)}`;
  }
  return curveThrough(points, "M");
}

/** The outline of a stroke whose width varies: the left side forward, a cap, the right side back, a cap. */
function outlinePath(s: Stroke, widths: number[]): string {
  const pts = s.points;
  const left: [number, number][] = [];
  const right: [number, number][] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    let nx = -(b[1] - a[1]);
    let ny = b[0] - a[0];
    const len = Math.hypot(nx, ny) || 1;
    nx /= len;
    ny /= len;
    const h = widths[i] / 2;
    left.push([pts[i][0] + nx * h, pts[i][1] + ny * h]);
    right.push([pts[i][0] - nx * h, pts[i][1] - ny * h]);
  }
  const back = right.reverse();
  const cap = (i: number, to: readonly [number, number]) => {
    const r = fix(widths[i] / 2);
    return s.brush.nib === "round" ? `A${r} ${r} 0 0 1 ${fix(to[0])} ${fix(to[1])}` : `L${fix(to[0])} ${fix(to[1])}`;
  };
  return `${curveThrough(left, "M")}${cap(pts.length - 1, back[0])}${curveThrough(back, "L")}${cap(0, left[0])}Z`;
}

/** How one stroke is drawn, as plain data for SVG: a stroked line or a filled outline, plus its group's look. */
export type StrokeShape = {
  kind: "line" | "fill";
  /** The path's `d`. */
  d: string;
  colour: string;
  /** For a line: its stroke width, cap and join. */
  width: number;
  cap: "round" | "square";
  opacity: number;
  blend: "normal" | "multiply";
  /** Blur of the edge in the drawing's units, 0 for a crisp one. */
  soften: number;
  /** A pencil's grain: the noise's frequency per unit, 0 for none. */
  grain: number;
  /** A rainbow stroke's pieces, drawn in place of `d` with `colour`. */
  segments?: readonly { d: string; colour: string; width: number }[];
  /** A stamp: the picture drawn in place of `d`. */
  image?: { href: string; x: number; y: number; size: number };
};

/** How a stroke is drawn: the one rendering used on screen and in export. */
export function strokeShape(s: Stroke): StrokeShape {
  const { brush } = s;
  const widths = widthsOf(s);
  const varies = s.points.length > 1 && widths.some((w) => Math.abs(w - widths[0]) > 1e-6);
  const base = {
    colour: brush.colour,
    width: fix(brush.width),
    cap: brush.nib === "round" ? ("round" as const) : ("square" as const),
    opacity: brush.opacity,
    blend: brush.blend ?? "normal",
    soften: fix(Math.max(0, 1 - brush.hardness) * brush.width * 0.25),
    grain: brush.kind === "pencil" ? fix(1.2 / Math.max(1, brush.width)) : 0,
  };
  if (s.stamp && s.points.length) {
    const size = fix(brush.width);
    const [x, y] = s.points[0];
    const image = { href: s.stamp, x: fix(x - size / 2), y: fix(y - size / 2), size };
    return { ...base, kind: "line", d: "", soften: 0, grain: 0, image };
  }
  if (brush.rainbow && s.points.length > 1) {
    let distance = 0;
    const segments = s.points.slice(1).map((p, i) => {
      const a = s.points[i];
      const colour = rainbowColour(distance, brush.width);
      distance += Math.hypot(p[0] - a[0], p[1] - a[1]);
      return { d: `M${fix(a[0])} ${fix(a[1])}L${fix(p[0])} ${fix(p[1])}`, colour, width: fix(widths[i + 1]) };
    });
    return { ...base, kind: "line", d: smoothPath(s.points.map((p) => [p[0], p[1]])), segments };
  }
  if (varies) return { ...base, kind: "fill", d: outlinePath(s, widths) };
  // A constant width: one stroked path, whose width is the nib's at its one width (a chisel drawn as a dot or a straight line).
  return {
    ...base,
    kind: "line",
    width: fix(widths[0] ?? brush.width),
    d: smoothPath(s.points.map((p) => [p[0], p[1]])),
  };
}

const escapeXml = (t: string) =>
  t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * The SVG filter for a soft edge or a pencil's grain, or "" when the stroke needs none. `id` must be
 * unique in the document. The region is in the drawing's units around the stroke's ink (`box`), not
 * the default share of its bounding box, which is zero high for a level line and would hide it.
 */
export function filterMarkup(shape: StrokeShape, id: string, box: Box): string {
  if (!shape.soften && !shape.grain) return "";
  const pad = shape.soften * 3 + 1;
  const region = `x="${fix(box[0] - pad)}" y="${fix(box[1] - pad)}" width="${fix(box[2] - box[0] + 2 * pad)}" height="${fix(box[3] - box[1] + 2 * pad)}"`;
  const parts: string[] = [];
  if (shape.soften) parts.push(`<feGaussianBlur in="SourceGraphic" stdDeviation="${shape.soften}" result="soft"/>`);
  if (shape.grain) {
    parts.push(
      `<feTurbulence type="fractalNoise" baseFrequency="${shape.grain}" numOctaves="2" seed="3" result="noise"/>`,
      `<feColorMatrix in="noise" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -2 1.6" result="grain"/>`,
      `<feComposite in="${shape.soften ? "soft" : "SourceGraphic"}" in2="grain" operator="in"/>`,
    );
  }
  return `<filter id="${id}" filterUnits="userSpaceOnUse" ${region}>${parts.join("")}</filter>`;
}

/** The drawing as a standalone SVG document, drawn as `DrawingLayer` draws it; each stroke's note is its `<title>`. */
export function drawingToSvg(d: Drawing, { idPrefix = "s" }: { idPrefix?: string } = {}): string {
  const defs: string[] = [];
  const body = d.strokes.map((s, i) => {
    const shape = strokeShape(s);
    const fid = `${idPrefix}-f${i}`;
    const filter = filterMarkup(shape, fid, strokeBox(s));
    if (filter) defs.push(filter);
    const paint = shape.image
      ? `<image href="${escapeXml(shape.image.href)}" x="${shape.image.x}" y="${shape.image.y}" width="${shape.image.size}" height="${shape.image.size}"/>`
      : shape.segments
        ? shape.segments
            .map(
              (g) =>
                `<path d="${g.d}" fill="none" stroke="${g.colour}" stroke-width="${g.width}" stroke-linecap="${shape.cap}"/>`,
            )
            .join("")
        : shape.kind === "line"
          ? `<path d="${shape.d}" fill="none" stroke="${shape.colour}" stroke-width="${shape.width}" stroke-linecap="${shape.cap}" stroke-linejoin="round"/>`
          : `<path d="${shape.d}" fill="${shape.colour}"/>`;
    const title = s.note ? `<title>${escapeXml(s.note)}</title>` : "";
    const blend = shape.blend === "multiply" ? ` style="mix-blend-mode:multiply"` : "";
    return `<g id="${escapeXml(s.id)}" opacity="${shape.opacity}"${blend}${filter ? ` filter="url(#${fid})"` : ""}>${title}${paint}</g>`;
  });
  const defsMarkup = defs.length ? `<defs>${defs.join("")}</defs>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${d.width} ${d.height}" width="${d.width}" height="${d.height}">${defsMarkup}${body.join("")}</svg>`;
}

let counter = 0;
/** A stroke id unique in this page's life: time and a counter, so two tabs drawing on one document rarely clash. */
export function newStrokeId(): string {
  counter += 1;
  return `s${Date.now().toString(36)}${counter.toString(36)}`;
}
