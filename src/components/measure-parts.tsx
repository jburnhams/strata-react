import * as React from "react";
import { Slider, SliderThumb, SliderTrack, Label } from "react-aria-components";
import type { StrokeXY } from "../lib/gesture";
import type { SceneData, ScenePoint } from "../lib/scene";
import { LiveStroke, useStroke } from "./use-stroke";

// The drawn things of a measuring question: a ruler to mark, a strip to cut with a pen, a box to finish a drawing in,
// and the demonstrations shown after a wrong answer (a ruler sliding to the start of a line, bars lined up from one
// end, marks counted one at a time). No value of the answer is drawn in any of them.

const WIDTH = 360;
const PAD = 16;

/** Where on a ruler or strip `length` cm long a point `x` px along a surface `width` px wide falls, to 0.1 cm. */
export function cmAt(x: number, width: number, length: number): number {
  const view = (x / (width || WIDTH)) * WIDTH;
  return Math.round(Math.max(0, Math.min(length, ((view - PAD) / (WIDTH - 2 * PAD)) * length)) * 10) / 10;
}

/** A press or drag along a picture: `onAt` gets each point in px and the surface's width. */
function usePoint(onAt: (x: number, y: number, width: number, height: number) => void, disabled: boolean) {
  const down = React.useRef<number | null>(null);
  const at = (e: React.PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect();
    onAt(e.clientX - box.left, e.clientY - box.top, box.width, box.height);
  };
  React.useEffect(() => {
    if (disabled) down.current = null;
  }, [disabled]);
  return {
    onPointerDown: (e: React.PointerEvent) => {
      if (disabled || e.button > 0 || e.isPrimary === false) return;
      down.current = e.pointerId;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      at(e);
    },
    onPointerMove: (e: React.PointerEvent) => !disabled && down.current === e.pointerId && at(e),
    onPointerUp: () => (down.current = null),
    onPointerCancel: () => (down.current = null),
  };
}

/** A ruler from 0 to `length`: tap or drag on it to put the mark down, to half a cm. */
export function MarkRuler({
  length,
  value,
  onValue,
  disabled,
}: {
  length: number;
  value: number | undefined;
  onValue: (cm: number) => void;
  disabled: boolean;
}) {
  const handlers = usePoint((x, _, width) => onValue(Math.round(cmAt(x, width, length) * 2) / 2), disabled);
  const at = (cm: number) => PAD + (cm / length) * (WIDTH - 2 * PAD);
  return (
    <div data-mark-ruler {...handlers} className="w-full max-w-md cursor-pointer touch-none select-none">
      <svg viewBox={`0 0 ${WIDTH} 70`} aria-hidden className="block w-full">
        <rect x={4} y={24} width={WIDTH - 8} height={40} rx={4} className="fill-muted stroke-foreground" />
        {Array.from({ length: length + 1 }, (_, cm) => (
          <g key={cm}>
            <line x1={at(cm)} y1={24} x2={at(cm)} y2={38} className="stroke-foreground" strokeWidth={1.5} />
            {(length <= 20 || cm % 5 === 0) && (
              <text x={at(cm)} y={56} textAnchor="middle" fontSize={11} className="fill-foreground">
                {cm}
              </text>
            )}
          </g>
        ))}
        {value !== undefined && <path data-mark={value} d={`M${at(value)} 24l-7 -18h14z`} className="fill-primary" />}
      </svg>
    </div>
  );
}

/** The cuts after a stroke at `cm`: one already within half a cm comes off, else one goes in. */
export function cutAt(cuts: readonly number[], cm: number): number[] {
  const near = cuts.find((c) => Math.abs(c - cm) <= 0.5);
  return near === undefined ? [...cuts, cm].sort((a, b) => a - b) : cuts.filter((c) => c !== near);
}

/** A strip with faint cm ticks: draw a line across it (or tap) to cut; where the pen crossed is what is kept. */
export function CutStrip({
  length,
  cuts,
  onCuts,
  disabled,
  count,
}: {
  length: number;
  cuts: readonly number[];
  onCuts: (next: number[]) => void;
  disabled: boolean;
  /** Count the cm along the strip, one at a time. */
  count?: boolean;
}) {
  const add = (cm: number) => {
    if (cm > 0 && cm < length) onCuts(cutAt(cuts, cm));
  };
  const stroke = useStroke((points, _, surface) => {
    const { width, height } = surface.getBoundingClientRect();
    const middle = height / 2;
    // Where the line crosses the middle of the strip; a line that does not cross it cuts nothing.
    const i = points.findIndex((p, k) => k > 0 && (points[k - 1]![1] - middle) * (p[1] - middle) <= 0);
    if (i < 0) return;
    const [a, b]: StrokeXY[] = [points[i - 1]!, points[i]!];
    const t = b![1] === a![1] ? 0 : (middle - a![1]) / (b![1] - a![1]);
    add(cmAt(a![0] + (b![0] - a![0]) * t, width, length));
  }, disabled);
  const at = (cm: number) => PAD + (cm / length) * (WIDTH - 2 * PAD);
  return (
    <div
      data-cut-strip
      {...stroke.handlers}
      onClick={(e) => {
        if (disabled || stroke.dragged() || e.detail === 0) return;
        const box = e.currentTarget.getBoundingClientRect();
        add(cmAt(e.clientX - box.left, box.width, length));
      }}
      className="relative w-full max-w-md touch-none select-none"
    >
      <svg viewBox={`0 0 ${WIDTH} 80`} aria-hidden className="block w-full">
        <rect x={PAD} y={20} width={WIDTH - 2 * PAD} height={40} className="fill-muted stroke-foreground" />
        {Array.from({ length: length - 1 }, (_, i) => i + 1).map((cm) => (
          <line
            key={cm}
            data-tick
            x1={at(cm)}
            y1={48}
            x2={at(cm)}
            y2={60}
            style={count ? { animationDelay: `${cm * 0.3}s` } : undefined}
            className={count ? "appear stroke-primary [transform-box:fill-box]" : "stroke-muted-foreground/50"}
            strokeWidth={count ? 3 : 1}
          />
        ))}
        {cuts.map((cm) => (
          <line
            key={cm}
            data-cut={cm}
            x1={at(cm)}
            y1={8}
            x2={at(cm)}
            y2={72}
            pathLength={1}
            className="draw-on stroke-primary"
            strokeWidth={3}
          />
        ))}
      </svg>
      <LiveStroke points={stroke.live} />
    </div>
  );
}

/** A drawing as strokes of points in a 0 to 100 box, y downwards. */
export type BoxDrawing = [number, number][][];

/** A box to finish a drawing in, taller or shorter than the dashed line's thing; the slider draws a trunk for keys. */
export function DrawBox({
  label,
  value,
  onValue,
  disabled,
}: {
  label: string;
  value: BoxDrawing;
  onValue: (next: BoxDrawing) => void;
  disabled: boolean;
}) {
  const round = (v: number) => Math.round(Math.max(0, Math.min(100, v)) * 10) / 10;
  const stroke = useStroke((points, _, surface) => {
    const { width, height } = surface.getBoundingClientRect();
    if (!width || !height) return;
    onValue([...value, points.map(([x, y]) => [round((x / width) * 100), round((y / height) * 100)])]);
  }, disabled);
  const ys = value.flat().map((p) => p[1]);
  const height = ys.length ? Math.round(Math.max(...ys) - Math.min(...ys)) : 0;
  return (
    <div className="grid w-full max-w-40 gap-1">
      <div data-draw-box {...stroke.handlers} className="relative aspect-square w-full touch-none">
        <svg
          viewBox="0 0 100 100"
          role="img"
          aria-label={`${label}, drawn ${height} high`}
          className="size-full rounded-surface border border-border bg-card"
        >
          {value.map((points, i) => (
            <polyline
              key={i}
              points={points.map((p) => p.join(",")).join(" ")}
              className="fill-none stroke-foreground"
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        </svg>
        <LiveStroke points={stroke.live} />
      </div>
      <Slider
        minValue={0}
        maxValue={100}
        step={5}
        value={height}
        isDisabled={disabled}
        onChange={(v) => {
          const h = v as number;
          onValue(
            h
              ? [
                  [
                    [50, 100],
                    [50, 100 - h],
                  ],
                ]
              : [],
          );
        }}
      >
        <Label className="type-caption">How tall: {height}</Label>
        <SliderTrack className="relative mx-6 h-(--control-h-touch) cursor-pointer before:absolute before:top-1/2 before:h-1 before:w-full before:-translate-y-1/2 before:rounded-pill before:bg-border">
          <SliderThumb className="top-1/2 size-12 rounded-pill border-2 border-primary bg-card" />
        </SliderTrack>
      </Slider>
    </div>
  );
}

/** The sizes drawn as bars from one start, in the pictures' order, sliding up into line. */
export function LinedUp({ sizes }: { sizes: readonly number[] }) {
  return (
    <svg
      role="img"
      aria-label="The pictures lined up from one end"
      data-lined-up
      viewBox={`0 0 120 ${sizes.length * 14}`}
      className="w-full max-w-sm"
    >
      <line x1={10} y1={0} x2={10} y2={sizes.length * 14} className="stroke-foreground" />
      {sizes.map((size, i) => (
        <rect
          key={i}
          x={10}
          y={i * 14 + 3}
          width={size}
          height={8}
          className="fill-primary slide-home"
          style={{ "--from-x": `${(i % 2 ? 1 : -1) * 12}px` } as React.CSSProperties}
        />
      ))}
    </svg>
  );
}

/** A ruler that slides to put its 0 on the start of the line `id` of a scene. */
export function RulerToStart({ scene, id }: { scene: SceneData; id: string }) {
  const node = scene.nodes.find((n) => n.id === id);
  if (!node || node.type !== "line") return null;
  const [x, y] = node.props!.from as ScenePoint;
  const unit = scene.unit_cm ?? 40;
  const [w, h] = scene.viewBox ?? [1000, 700];
  return (
    <svg aria-hidden viewBox={`0 0 ${w} ${h}`} className="pointer-events-none absolute inset-0 size-full">
      <g
        data-ruler-demo={id}
        className="slide-home"
        style={{ "--from-x": "120px", "--from-y": "90px" } as React.CSSProperties}
      >
        <rect x={x} y={y + 8} width={unit * 6} height={34} className="fill-primary/20 stroke-primary" strokeWidth={3} />
        {Array.from({ length: 7 }, (_, cm) => (
          <line
            key={cm}
            x1={x + cm * unit}
            y1={y + 8}
            x2={x + cm * unit}
            y2={y + 22}
            className="stroke-primary"
            strokeWidth={3}
          />
        ))}
        <text x={x} y={y + 38} fontSize={18} textAnchor="middle" className="fill-foreground">
          0
        </text>
      </g>
    </svg>
  );
}

/** Each dot of a path lit in turn, to count along; no numbers. */
export function CountDots({ scene, segments }: { scene: SceneData; segments: readonly string[] }) {
  const [w, h] = scene.viewBox ?? [1000, 700];
  const dots = segments.flatMap((s) => scene.nodes.filter((n) => n.type === "point" && n.id.startsWith(`${s}-p`)));
  return (
    <svg aria-hidden viewBox={`0 0 ${w} ${h}`} className="pointer-events-none absolute inset-0 size-full">
      {dots.map((n, i) => (
        <circle
          key={n.id}
          data-count-dot
          cx={n.at[0]}
          cy={n.at[1]}
          r={18}
          style={{ animationDelay: `${i * 0.4}s` }}
          className="appear fill-none stroke-primary [transform-box:fill-box] [transform-origin:center]"
          strokeWidth={5}
        />
      ))}
    </svg>
  );
}
