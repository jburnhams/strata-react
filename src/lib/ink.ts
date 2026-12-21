// Painting a drawing's strokes on a canvas, piece by piece (strata-pen, 2026-12-21: a pen on a pen
// display, a mouse and a finger on a phone must all feel like drawing, with no lag).
//
// Why a canvas beside the SVG renderer (`strokeShape`): an SVG stroke in progress is a path rebuilt
// from all its points and re-laid out on every pointer event, so it slows as the line grows. Here a
// new point costs one short curve painted onto what is already there, whatever the length. The data
// is the same `Stroke`, so a canvas drawing still exports with `drawingToSvg`. One painter serves
// the line being drawn, the finished drawing and the PNG, so nothing jumps when the pen lifts.
// Hardness (a blurred edge) is SVG only: canvas `filter` is missing in Safari.

import { rainbowColour, widthAt, type Drawing, type Stroke, type StrokePoint } from "./drawing";

/** The parts of a 2D context the painter uses (an offscreen canvas's context fits too). */
export type InkContext = CanvasRenderingContext2D;

const grains = new Map<string, HTMLCanvasElement>();

/** A wax-crayon tile of the colour with holes in it, the same every time (seeded), or null where there is no canvas. */
function grainTile(colour: string): HTMLCanvasElement | null {
  let tile = grains.get(colour);
  if (tile) return tile;
  tile = document.createElement("canvas");
  tile.width = tile.height = 64;
  const ctx = tile.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = colour;
  let seed = 7;
  for (let y = 0; y < 64; y += 2)
    for (let x = 0; x < 64; x += 2) {
      seed = (seed * 16807) % 2147483647;
      ctx.globalAlpha = seed % 10 < 2 ? 0.25 : 0.7 + (seed % 4) / 10;
      ctx.fillRect(x, y, 2, 2);
    }
  grains.set(colour, tile);
  return tile;
}

const mid = (a: StrokePoint, b: StrokePoint) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as const;

/** Where a stroke being painted has got to, so the next points carry on from there. */
export type InkProgress = {
  /** The first point not yet painted as a finished curve. */
  next: number;
  /** The stroke's length up to there, for a rainbow's colour. */
  distance: number;
};

/** A stroke not yet painted at all. */
export const inkStart = (): InkProgress => ({ next: 0, distance: 0 });

function prepare(ctx: InkContext, stroke: Stroke) {
  const { brush } = stroke;
  ctx.lineCap = brush.nib === "round" ? "round" : "square";
  ctx.lineJoin = "round";
  let paint: string | CanvasPattern = brush.colour;
  if (brush.kind === "pencil" && !brush.rainbow) {
    const tile = grainTile(brush.colour);
    paint = (tile && ctx.createPattern(tile, "repeat")) || brush.colour;
  }
  ctx.strokeStyle = ctx.fillStyle = paint;
}

function curve(ctx: InkContext, from: readonly [number, number], by: StrokePoint, to: readonly [number, number]) {
  ctx.beginPath();
  ctx.moveTo(from[0], from[1]);
  ctx.quadraticCurveTo(by[0], by[1], to[0], to[1]);
  ctx.stroke();
}

/**
 * Paints the curves that are settled: those whose following point is known. Call it again as points
 * arrive; it paints only what is new and moves `progress` on. The last half segment, which the next
 * point will bend, is `paintTail`'s.
 */
export function paintSettled(ctx: InkContext, stroke: Stroke, progress: InkProgress): void {
  const { points, brush } = stroke;
  if (stroke.stamp || points.length < 2) return;
  prepare(ctx, stroke);
  for (let i = progress.next; i < points.length - 1; i++) {
    const p = points[i];
    const from = i === 0 ? ([p[0], p[1]] as const) : mid(points[i - 1], p);
    const to = mid(p, points[i + 1]);
    ctx.lineWidth = widthAt(brush, points, i);
    if (brush.rainbow) {
      ctx.strokeStyle = rainbowColour(progress.distance, brush.width);
      progress.distance += Math.hypot(points[i + 1][0] - p[0], points[i + 1][1] - p[1]);
    }
    curve(ctx, from, p, to);
    progress.next = i + 1;
  }
}

/**
 * Paints what lies past the settled curves: the half segment to the newest point, then any
 * `predicted` points (where the browser thinks the pen is going). A lone point is a dot.
 */
export function paintTail(
  ctx: InkContext,
  stroke: Stroke,
  progress: InkProgress,
  predicted: readonly StrokePoint[] = [],
): void {
  const { points, brush } = stroke;
  if (stroke.stamp || !points.length) return;
  prepare(ctx, stroke);
  const last = points[points.length - 1];
  const width = widthAt(brush, points, points.length - 1);
  if (brush.rainbow) ctx.strokeStyle = ctx.fillStyle = rainbowColour(progress.distance, brush.width);
  if (points.length === 1 && !predicted.length) {
    ctx.beginPath();
    if (brush.nib === "round") ctx.arc(last[0], last[1], width / 2, 0, Math.PI * 2);
    else ctx.rect(last[0] - width / 2, last[1] - width / 2, width, width);
    ctx.fill();
    return;
  }
  ctx.lineWidth = width;
  ctx.beginPath();
  const from = points.length === 1 ? last : mid(points[points.length - 2], last);
  ctx.moveTo(from[0], from[1]);
  ctx.lineTo(last[0], last[1]);
  for (const p of predicted) ctx.lineTo(p[0], p[1]);
  ctx.stroke();
}

/** Pictures used as stamps, by URL, loaded once. */
const pictures = new Map<string, { image: HTMLImageElement; ready: Promise<void> }>();

/** Loads a stamp's picture (once per URL). `ready` settles when it can be painted, or has failed. */
export function loadStamp(src: string): { image: HTMLImageElement; ready: Promise<void> } {
  let entry = pictures.get(src);
  if (!entry) {
    const image = new Image();
    const ready = new Promise<void>((resolve) => {
      image.onload = () => resolve();
      image.onerror = () => {
        pictures.delete(src);
        resolve();
      };
    });
    image.src = src;
    entry = { image, ready };
    pictures.set(src, entry);
  }
  return entry;
}

/** Paints a stamp stroke if its picture has loaded. */
export function paintStamp(ctx: InkContext, stroke: Stroke): void {
  if (!stroke.stamp || !stroke.points.length) return;
  const { image } = loadStamp(stroke.stamp);
  if (!image.complete || !image.naturalWidth) return;
  const [x, y] = stroke.points[0];
  const size = stroke.brush.width;
  ctx.drawImage(image, x - size / 2, y - size / 2, size, size);
}

/** Paints a whole stroke, fully opaque: the caller applies the brush's opacity and blend to it as one. */
function paintWhole(ctx: InkContext, stroke: Stroke) {
  if (stroke.stamp) return paintStamp(ctx, stroke);
  const progress = inkStart();
  paintSettled(ctx, stroke, progress);
  paintTail(ctx, stroke, progress);
}

/**
 * Paints a finished stroke. A translucent or multiplied one is painted on `scratch` (a canvas of the
 * same size) and laid over in one go, so where it crosses itself it is one even tint.
 */
export function paintStroke(ctx: InkContext, stroke: Stroke, scratch: HTMLCanvasElement): void {
  const { opacity, blend } = stroke.brush;
  if (opacity >= 1 && blend !== "multiply") return paintWhole(ctx, stroke);
  const over = scratch.getContext("2d");
  if (!over) return paintWhole(ctx, stroke);
  over.setTransform(1, 0, 0, 1, 0, 0);
  over.clearRect(0, 0, scratch.width, scratch.height);
  over.setTransform(ctx.getTransform());
  paintWhole(over, stroke);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = opacity;
  if (blend === "multiply") ctx.globalCompositeOperation = "multiply";
  ctx.drawImage(scratch, 0, 0);
  ctx.restore();
}

/** The drawing as a PNG on a sheet of `background`, its longer side at most `maxSide` pixels (default 2048). Waits for stamp pictures. */
export async function drawingToPng(
  drawing: Drawing,
  { background = "#ffffff", maxSide = 2048 }: { background?: string; maxSide?: number } = {},
): Promise<Blob> {
  await Promise.all(drawing.strokes.flatMap((s) => (s.stamp ? [loadStamp(s.stamp).ready] : [])));
  const scale = Math.min(2, maxSide / Math.max(drawing.width, drawing.height, 1));
  const canvas = document.createElement("canvas");
  const scratch = document.createElement("canvas");
  canvas.width = scratch.width = Math.max(1, Math.round(drawing.width * scale));
  canvas.height = scratch.height = Math.max(1, Math.round(drawing.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot make a picture file.");
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  for (const stroke of drawing.strokes) paintStroke(ctx, stroke, scratch);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("The picture file could not be made."))),
      "image/png",
    ),
  );
}
