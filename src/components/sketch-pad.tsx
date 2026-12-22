import * as React from "react";
import {
  BRUSHES,
  hitsStroke,
  newStrokeId,
  simplifyPoints,
  type Brush,
  type Stroke,
  type StrokePoint,
} from "../lib/drawing";
import type { InkRecorder, InkSample } from "../lib/ink-recording";
import { inkStart, loadStamp, paintSettled, paintStamp, paintStroke, paintTail, type InkProgress } from "../lib/ink";
import { cn } from "../lib/utils";
import type { DrawingState } from "./drawing";

// A sheet of paper to draw on with a pen, a finger or a mouse, where the ink must keep up with the
// hand (strata-pen, 2026-12-21). `DrawingLayer` marks up a picture and re-renders an SVG through
// React on every move; this is for drawing itself, so while a line is being drawn React is not
// involved at all:
// - Native pointer listeners paint straight onto canvases in the event handler. State changes once,
//   when the line is finished (`state.add`), so it is one undo step and the same `Stroke` data.
// - `pointerrawupdate` where the browser has it (Chromium), which does not wait for the next frame,
//   else `pointermove` with its coalesced events, so a fast line is not cut into corners.
// - Three canvases: the finished picture; the predicted end of the line (`getPredictedEvents`),
//   cleared each event; and the line itself on top, asked for `desynchronized` (it skips the
//   compositor's queue where the system allows, which needs nothing lying over it) and only ever
//   added to. Its opacity is the element's, so a translucent brush stays one even tint.
// - Where the browser has the Ink API (Chrome and Edge on Windows), the system draws the last
//   stretch up to the pen itself.
// Palm rejection: while a pen is near (touching or hovering in the last 1.5 s) fingers draw nothing,
// and a finger's line under way is dropped. Without a pen every finger draws its own line. A pen's
// eraser end or barrel button rubs out.
// Keyboard: freehand drawing has none; the app's undo, redo, clear and save are its own controls.

/** A rubber: a wide opaque round line in the paper's colour, so it rubs out in the SVG and PNG too. */
export function eraserBrush(width: number, paper = "#ffffff"): Brush {
  return { ...BRUSHES.marker, colour: paper, width, opacity: 1 };
}

/** A picture to stamp: its URL and its side in drawing units (CSS pixels, on a sheet not yet drawn on). */
export type SketchStamp = { src: string; size: number };

/** Props for `SketchPad`. */
export type SketchPadProps = {
  /** A `useDrawing` state, or any owner of a drawing that takes added and removed strokes. */
  state: Pick<DrawingState, "drawing" | "remove" | "fit"> & {
    /** Returns `false` when the line is not taken, so it is painted out. */
    add: (stroke: Stroke, label?: string) => boolean | void;
    history: Pick<DrawingState["history"], "canUndo">;
  };
  /** The brush lines are drawn with. */
  brush: Brush;
  /** When given, a press places this picture instead of drawing a line; drag to put it right. */
  stamp?: SketchStamp | null;
  /** Names the drawing for screen readers: "My picture". */
  label: string;
  /** The paper's colour, `#rrggbb`. Default white. A pen's eraser paints with it. */
  paper?: string;
  /** How wide a pen's eraser end or barrel button rubs, in drawing units. Default 32. */
  eraserWidth?: number;
  /** What is printed on the sheet (a worksheet's scene), drawn under the ink and scaled with it. Give it `size-full`. */
  underlay?: React.ReactNode;
  /** Keep the drawing's own size (the scene's) whatever the box's, instead of taking the box's before the first stroke. */
  fixedSize?: boolean;
  /** What the eraser does: `paint` rubs out with a line in the paper's colour (default); `strokes` removes whole lines it touches, which keeps a printed sheet and leaves only what counts. */
  rubber?: "paint" | "strokes";
  /** The eraser is in hand (with `rubber="strokes"`; a painting eraser is just `eraserBrush`). */
  erasing?: boolean;
  /** Keep every point the pointer gave, with its time, for playback or scoring. By default a finished line is thinned. */
  keepAllPoints?: boolean;
  /** How long after a pen was last seen that fingers draw nothing, in milliseconds. Default 1500. */
  penNearMs?: number;
  /** The ink darkens what is printed under it, as a felt-tip on paper does, so outlines stay seen through colouring. */
  multiply?: boolean;
  /** Records every sample of every contact as the device gave it (`createInkRecorder`), cancelled ones too. */
  recorder?: InkRecorder;
  /** Only one pointer draws at a time (a worksheet); by default every finger draws its own line. */
  onePointer?: boolean;
  /** Fills its parent: give the parent a height. */
  className?: string;
};

type Live = {
  stroke: Stroke & { points: StrokePoint[] };
  /** The event time the line began, which each point's time is counted from. */
  began: number;
  /** The ids of whole lines this pointer has rubbed over (`rubber="strokes"`), else null. */
  rubbed: Set<string> | null;
  progress: InkProgress;
  touch: boolean;
  pointer: "pen" | "touch" | "mouse";
  /** Every sample the device gave, kept only for a recorder. */
  samples: InkSample[];
  /** `pointerrawupdate` has given this line its points, so `pointermove` must not add them again. */
  raw: boolean;
  last: { x: number; y: number; t: number; p: number };
};

type Sheet = { left: number; top: number; width: number; height: number };

const PEN_NEAR_MS = 1500;

type InkPresenter = { updateInkTrailStartPoint: (e: PointerEvent, style: { color: string; diameter: number }) => void };
type InkNavigator = Navigator & {
  ink?: { requestPresenter: (o: { presentationArea: Element }) => Promise<InkPresenter> };
};

/** A drawing surface for pen, finger and mouse whose ink keeps up with the hand. It draws into a `useDrawing` state. */
export function SketchPad(props: SketchPadProps) {
  const { state, label, paper = "#ffffff", underlay, className } = props;
  const { drawing } = state;
  const root = React.useRef<HTMLDivElement>(null);
  const base = React.useRef<HTMLCanvasElement>(null);
  const ahead = React.useRef<HTMLCanvasElement>(null);
  const top = React.useRef<HTMLCanvasElement>(null);
  const [box, setBox] = React.useState<readonly [number, number]>([0, 0]);
  // The listeners are added once and must see the latest brush and drawing.
  const latest = React.useRef(props);
  latest.current = props;
  const live = React.useRef(new Map<number, Live>());
  const painted = React.useRef<readonly Stroke[]>([]);
  const paintedAt = React.useRef("");
  const scratch = React.useRef<HTMLCanvasElement | null>(null);

  // The sheet: the drawing's shape fitted into the box, centred. Before the first stroke the drawing takes the box's own size.
  const fits = drawing.width > 0 && drawing.height > 0;
  const scale = fits ? Math.min(box[0] / drawing.width, box[1] / drawing.height) || 0 : 0;
  const sheet: Sheet = {
    width: Math.round(drawing.width * scale),
    height: Math.round(drawing.height * scale),
    left: Math.floor((box[0] - drawing.width * scale) / 2),
    top: Math.floor((box[1] - drawing.height * scale) / 2),
  };
  const dpr = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
  const pixels = { width: Math.round(sheet.width * dpr), height: Math.round(sheet.height * dpr) };

  React.useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const measure = () => setBox([el.clientWidth, el.clientHeight]);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  // A sheet with nothing drawn or undone takes the box's size; once there is ink its size is the picture's.
  const fresh = !props.fixedSize && !drawing.strokes.length && !state.history.canUndo;
  React.useEffect(() => {
    if (fresh && box[0] && box[1]) state.fit(box[0], box[1]);
  });

  /** The canvas's context scaled to drawing units. */
  const context = (canvas: HTMLCanvasElement | null, options?: CanvasRenderingContext2DSettings) => {
    const ctx = canvas?.getContext("2d", options);
    if (!ctx || !canvas) return null;
    const k = latest.current.state.drawing.width ? canvas.width / latest.current.state.drawing.width : 1;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    return ctx;
  };
  const wipe = (canvas: HTMLCanvasElement | null) => {
    const ctx = canvas?.getContext("2d");
    if (!ctx || !canvas) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };
  const paintFinished = (strokes: readonly Stroke[]) => {
    const ctx = context(base.current);
    // Before the box is measured the canvases have no size, and a browser refuses to draw from an empty one.
    if (!ctx || !base.current || !base.current.width || !base.current.height) return;
    const over = (scratch.current ??= document.createElement("canvas"));
    if (over.width !== base.current.width || over.height !== base.current.height) {
      over.width = base.current.width;
      over.height = base.current.height;
    }
    for (const stroke of strokes) paintStroke(ctx, stroke, over);
  };
  const repaint = () => {
    const ctx = context(base.current);
    if (!ctx || !base.current) return;
    wipe(base.current);
    paintFinished(latest.current.state.drawing.strokes);
  };

  // The finished picture: paint only what was added; anything else (undo, clear, a new size) paints it all again.
  React.useLayoutEffect(() => {
    const strokes = drawing.strokes;
    const had = painted.current;
    const size = `${pixels.width}x${pixels.height}/${drawing.width}`;
    const added = size === paintedAt.current && had.length <= strokes.length && had.every((s, i) => s === strokes[i]);
    painted.current = strokes;
    paintedAt.current = size;
    if (!added) repaint();
    else if (strokes.length > had.length) paintFinished(strokes.slice(had.length));
    // A stamp whose picture was not loaded yet is painted when it is.
    let gone = false;
    for (const s of strokes) {
      if (!s.stamp) continue;
      const { image, ready } = loadStamp(s.stamp);
      if (!image.complete) void ready.then(() => !gone && repaint());
    }
    return () => {
      gone = true;
    };
  }, [drawing.strokes, drawing.width, pixels.width, pixels.height]);

  React.useEffect(() => {
    if (props.stamp) loadStamp(props.stamp.src);
  }, [props.stamp]);

  React.useEffect(() => {
    const el = top.current;
    if (!el) return;
    const strokes = live.current;
    let rect = el.getBoundingClientRect();
    let penAt = -Infinity;
    let presenter: InkPresenter | null = null;
    void (navigator as InkNavigator).ink?.requestPresenter({ presentationArea: el }).then(
      (p) => (presenter = p),
      () => {},
    );
    const desync = { desynchronized: true };
    const width = () => latest.current.state.drawing.width;
    const toUnits = (e: { clientX: number; clientY: number }) => {
      const k = rect.width > 0 ? width() / rect.width : 1;
      return { x: (e.clientX - rect.left) * k, y: (e.clientY - rect.top) * k };
    };
    const pointOf = (e: PointerEvent, at: { x: number; y: number }, l: Live): StrokePoint => {
      let p = 0.5;
      if (e.pointerType === "pen" && e.pressure > 0) p = e.pressure;
      else {
        // No pressure worth having: slow is full width, fast thins, eased so one quick event does not snap it.
        const dt = Math.max(1, e.timeStamp - l.last.t);
        const speed = (Math.hypot(at.x - l.last.x, at.y - l.last.y) * (rect.width / (width() || 1))) / dt;
        p = l.last.p + (Math.max(0.45, Math.min(0.9, 0.9 - speed / 5)) - l.last.p) * 0.2;
      }
      l.last = { ...at, t: e.timeStamp, p };
      return [at.x, at.y, p, Math.round(e.timeStamp - l.began)];
    };

    /** The sample as the device gave it: nothing smoothed, thinned or invented. */
    const sample = (e: PointerEvent, l: Live) => {
      if (!latest.current.recorder) return;
      const at = toUnits(e);
      const two = (n: number) => Math.round(n * 100) / 100;
      const felt = e.pointerType !== "mouse";
      const pen = e.pointerType === "pen";
      l.samples.push([
        two(at.x),
        two(at.y),
        two(Math.max(0, e.timeStamp - l.began)),
        felt ? (e.pressure ?? null) : null,
        pen ? (e.tiltX ?? null) : null,
        pen ? (e.tiltY ?? null) : null,
      ]);
    };
    /** Hands a finished or cancelled contact to the recorder. */
    const note = (l: Live, end: "up" | "cancel") => {
      const { recorder } = latest.current;
      if (!recorder) return;
      return recorder.add({
        type: "stroke",
        pointer: l.pointer,
        tool: l.rubbed ? "erase" : "draw",
        ink: l.stroke.brush.colour,
        width: l.stroke.brush.width,
        end,
        samples: l.samples,
      });
    };

    const redrawLive = () => {
      wipe(el);
      wipe(ahead.current);
      for (const l of strokes.values()) {
        if (l.rubbed) continue;
        l.progress = inkStart();
        const ctx = context(el, desync);
        if (!ctx) continue;
        if (l.stroke.stamp) paintStamp(ctx, l.stroke);
        else paintSettled(ctx, l.stroke, l.progress);
      }
      redrawAhead();
    };
    const redrawAhead = (predicted?: { id: number; points: StrokePoint[] }) => {
      wipe(ahead.current);
      const ctx = context(ahead.current);
      if (!ctx) return;
      for (const [id, l] of strokes)
        if (!l.rubbed) paintTail(ctx, l.stroke, l.progress, predicted?.id === id ? predicted.points : []);
    };

    const down = (e: PointerEvent) => {
      const eraser = e.pointerType === "pen" && (e.buttons & 34) !== 0;
      if (e.button !== 0 && !(eraser && (e.button === 2 || e.button === 5))) return;
      if (e.pointerType === "pen") {
        penAt = e.timeStamp;
        let dropped = false;
        for (const [id, l] of strokes)
          if (l.touch) {
            note(l, "cancel");
            dropped = strokes.delete(id);
          }
        if (dropped) redrawLive();
      } else if (e.pointerType === "touch" && e.timeStamp - penAt < (latest.current.penNearMs ?? PEN_NEAR_MS)) return;
      if (latest.current.onePointer && strokes.size) return;
      const { brush, stamp, paper = "#ffffff", eraserWidth = 32 } = latest.current;
      e.preventDefault();
      el.setPointerCapture?.(e.pointerId);
      rect = el.getBoundingClientRect();
      const used = eraser ? eraserBrush(eraserWidth, paper) : brush;
      const at = toUnits(e);
      const rubbing = latest.current.rubber === "strokes" && (eraser || latest.current.erasing);
      const l: Live = {
        stroke: { id: newStrokeId(), brush: used, points: [], at: Date.now() },
        began: e.timeStamp,
        rubbed: rubbing ? new Set() : null,
        progress: inkStart(),
        touch: e.pointerType === "touch",
        pointer: e.pointerType === "pen" || e.pointerType === "touch" ? e.pointerType : "mouse",
        samples: [],
        raw: false,
        last: { ...at, t: e.timeStamp, p: 0.5 },
      };
      latest.current.recorder?.measure(
        { width: width(), height: latest.current.state.drawing.height },
        rect.width > 0 ? width() / rect.width : 1,
      );
      sample(e, l);
      if (rubbing) {
        l.stroke.points.push([at.x, at.y]);
        strokes.set(e.pointerId, l);
        rub(at, l);
        return;
      }
      if (stamp && !eraser) {
        l.stroke.stamp = stamp.src;
        l.stroke.brush = { ...used, width: stamp.size, opacity: 1, rainbow: false, blend: "normal" };
        l.stroke.points.push([at.x, at.y]);
      } else l.stroke.points.push([at.x, at.y, e.pointerType === "pen" && e.pressure > 0 ? e.pressure : 0.5, 0]);
      strokes.set(e.pointerId, l);
      el.style.opacity = String(l.stroke.brush.opacity);
      el.style.mixBlendMode = l.stroke.brush.blend ?? (latest.current.multiply ? "multiply" : "normal");
      ahead.current!.style.opacity = el.style.opacity;
      const ctx = context(el, desync);
      if (ctx && l.stroke.stamp) paintStamp(ctx, l.stroke);
      redrawAhead();
    };

    /** Marks the lines under the rubber on its way from where it was to `at`; they go when the pointer lifts. */
    const rub = (at: { x: number; y: number }, l: Live) => {
      const slop = (latest.current.eraserWidth ?? 32) / 2;
      const [px, py] = l.stroke.points[0];
      const steps = Math.max(1, Math.ceil(Math.hypot(at.x - px, at.y - py) / (slop / 2)));
      for (let k = 1; k <= steps; k++) {
        const x = px + ((at.x - px) * k) / steps;
        const y = py + ((at.y - py) * k) / steps;
        for (const s of latest.current.state.drawing.strokes) if (hitsStroke(s, x, y, slop)) l.rubbed!.add(s.id);
      }
      l.stroke.points[0] = [at.x, at.y];
    };

    /** Adds the event's points to its line and paints the newly settled curves. */
    const extend = (e: PointerEvent, l: Live) => {
      const events = e.getCoalescedEvents?.() ?? [];
      for (const ev of events.length ? events : [e]) sample(ev, l);
      if (l.rubbed) {
        for (const ev of events.length ? events : [e]) rub(toUnits(ev), l);
        return;
      }
      const ctx = context(el, desync);
      if (l.stroke.stamp) {
        const at = toUnits(e);
        l.stroke.points[0] = [at.x, at.y];
        wipe(el);
        const again = context(el, desync);
        if (again) paintStamp(again, l.stroke);
        return;
      }
      for (const ev of events.length ? events : [e]) {
        const at = toUnits(ev);
        const last = l.stroke.points[l.stroke.points.length - 1];
        if (at.x === last[0] && at.y === last[1]) continue;
        l.stroke.points.push(pointOf(ev, at, l));
      }
      if (ctx) paintSettled(ctx, l.stroke, l.progress);
      const { brush } = l.stroke;
      if (presenter && brush.opacity >= 1 && !brush.rainbow && brush.nib === "round")
        try {
          const p = l.stroke.points;
          const diameter = brush.pressure ? brush.width * (0.25 + 0.75 * (p[p.length - 1][2] ?? 0.5)) : brush.width;
          presenter.updateInkTrailStartPoint(e, {
            color: brush.colour,
            diameter: Math.max(1, Math.round(diameter * (rect.width / (width() || 1)))),
          });
        } catch {
          // A presenter refuses an event it does not know (a synthetic one); the canvas has the line anyway.
        }
    };

    const move = (e: PointerEvent) => {
      if (e.pointerType === "pen") penAt = e.timeStamp;
      const l = strokes.get(e.pointerId);
      if (!l) return;
      if (!l.raw) extend(e, l);
      // Only `pointermove` carries predictions.
      const predicted = (e.getPredictedEvents?.() ?? []).map((ev): StrokePoint => {
        const at = toUnits(ev);
        return [at.x, at.y];
      });
      redrawAhead({ id: e.pointerId, points: predicted });
    };
    const rawMove = (event: Event) => {
      const e = event as PointerEvent;
      const l = strokes.get(e.pointerId);
      if (!l) return;
      l.raw = true;
      extend(e, l);
    };

    const up = (e: PointerEvent) => {
      const l = strokes.get(e.pointerId);
      if (!l) return;
      sample(e, l);
      const noted = note(l, "up");
      if (l.rubbed) {
        strokes.delete(e.pointerId);
        if (l.rubbed.size) latest.current.state.remove([...l.rubbed], "rub out");
        return;
      }
      if (l.stroke.stamp) {
        const at = toUnits(e);
        l.stroke.points[0] = [at.x, at.y];
        wipe(el);
      } else {
        const at = toUnits(e);
        const last = l.stroke.points[l.stroke.points.length - 1];
        if (Math.hypot(at.x - last[0], at.y - last[1]) > 0.5)
          l.stroke.points.push([at.x, at.y, last[2], Math.round(e.timeStamp - l.began)]);
      }
      strokes.delete(e.pointerId);
      const whole = l.stroke.stamp || latest.current.keepAllPoints;
      const points = whole
        ? l.stroke.points
        : simplifyPoints(l.stroke.points, 0.3 * (width() / (rect.width || width() || 1)));
      const stroke: Stroke = { ...l.stroke, points };
      // Painted here and now, before the live line is wiped, so the ink never blinks while React catches up.
      paintFinished([stroke]);
      painted.current = [...painted.current, stroke];
      redrawLive();
      // An owner that refuses the line returns false: nothing re-renders, so paint the sheet again here.
      if (latest.current.state.add(stroke, stroke.stamp ? "stamp" : "draw line") === false) {
        if (noted !== undefined) latest.current.recorder?.refuse(noted);
        painted.current = latest.current.state.drawing.strokes;
        repaint();
      }
    };
    const cancel = (e: PointerEvent) => {
      const l = strokes.get(e.pointerId);
      if (!l) return;
      note(l, "cancel");
      strokes.delete(e.pointerId);
      redrawLive();
    };
    // iOS shows its magnifier and callout on a long touch unless the touch itself is refused.
    const refuse = (e: Event) => e.preventDefault();

    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerrawupdate", rawMove);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", cancel);
    el.addEventListener("contextmenu", refuse);
    el.addEventListener("touchstart", refuse, { passive: false });
    el.addEventListener("touchmove", refuse, { passive: false });
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerrawupdate", rawMove);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", cancel);
      el.removeEventListener("contextmenu", refuse);
      el.removeEventListener("touchstart", refuse);
      el.removeEventListener("touchmove", refuse);
    };
  }, []);

  const place: React.CSSProperties = { left: sheet.left, top: sheet.top, width: sheet.width, height: sheet.height };
  const inked: React.CSSProperties = props.multiply ? { ...place, mixBlendMode: "multiply" } : place;
  return (
    <div ref={root} className={cn("relative size-full min-h-0 overflow-hidden select-none", className)}>
      <div className="absolute overflow-hidden rounded-surface" style={{ ...place, backgroundColor: paper }}>
        {underlay}
      </div>
      <canvas ref={base} aria-hidden width={pixels.width} height={pixels.height} className="absolute" style={inked} />
      <canvas
        ref={ahead}
        aria-hidden
        width={pixels.width}
        height={pixels.height}
        className="pointer-events-none absolute"
        style={inked}
      />
      <canvas
        ref={top}
        role="img"
        aria-label={`${label}, ${drawing.strokes.length} ${drawing.strokes.length === 1 ? "mark" : "marks"}`}
        width={pixels.width}
        height={pixels.height}
        className="absolute cursor-crosshair touch-none"
        style={{ ...inked, WebkitTouchCallout: "none" }}
      />
    </div>
  );
}
