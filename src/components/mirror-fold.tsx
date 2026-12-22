import * as React from "react";
import type { CanvasResponse } from "../lib/canvas-events";
import type { ExerciseVerdict } from "./exercise-board";
import { PenCanvas, type PenCanvasStimulus, type SheetPoint } from "./pen-canvas";
import { points } from "./pen-canvas-shapes";
import { reflectionMatrix } from "./shape-motion";

// Mirror and fold (`strata.maths.mirror_fold@1`): draw the other half, put the matching dots, finish or cut a ribbon.
// The answer is a pen canvas's log, so this is `PenCanvas` with the question printed on it. Shaped that way because:
// - The dashed fold lies over the ink, so it is never drawn out of sight.
// - A ribbon comes with a ruler, moved by its grip (or arrow keys) so that the pencil can run beside it.
// - Once marked right, the half that was given folds over onto what was drawn. A wrong sheet stays open, so nothing
//   shows where the answer is.

type Line = readonly SheetPoint[];

/** `strata.maths.mirror_fold@1` stimulus, in the pen canvas's 1000 by 700. */
export type MirrorFoldStimulus = {
  kind: "mirror_fold";
  task: "half" | "dots" | "strip";
  prompt: string;
  instruction: string;
  items?: readonly { id: string; axis: readonly [SheetPoint, SheetPoint]; given?: readonly Line[]; dots?: Line }[];
  strip?: { fixed: Line; open: Line };
  mode?: "extend" | "cut";
  units_per_cm?: number;
};

/** Props of `MirrorFoldBoard`. */
export type MirrorFoldBoardProps = {
  stimulus: MirrorFoldStimulus;
  value?: CanvasResponse;
  onChange?: (response: CanvasResponse) => void;
  onSubmit?: (response: CanvasResponse) => void;
  verdict?: ExerciseVerdict | null;
  disabled?: boolean;
  label?: string;
  className?: string;
};

/** The least an item may be wide, in CSS px. */
const ITEM_PX = 160;
const INK = "#1b1b1f";

function reflect([a, b]: readonly [SheetPoint, SheetPoint], [x, y]: SheetPoint): SheetPoint {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const t = ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1);
  return [2 * (a[0] + t * dx) - x, 2 * (a[1] + t * dy) - y];
}

/** Wide enough that the narrowest item, with its other half, is 160px. */
function leastWidth(items: NonNullable<MirrorFoldStimulus["items"]>): number | undefined {
  const widths = items.map(({ axis, given = [], dots = [] }) => {
    const drawn = [...given.flat(), ...dots];
    const xs = [...drawn, ...drawn.map((p) => reflect(axis, p)), ...axis].map((p) => p[0]);
    return Math.max(...xs) - Math.min(...xs);
  });
  const narrowest = Math.min(...widths.filter((w) => w > 0));
  return Number.isFinite(narrowest) ? Math.min(1600, Math.round((ITEM_PX * 1000) / narrowest)) : undefined;
}

/** A ruler in the ribbon's own centimetres, lying along the open piece. */
function Ruler({ strip, unit, off }: { strip: { open: Line }; unit: number; off: boolean }) {
  const [a, b] = [strip.open[0]!, strip.open[1]!];
  const angle = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
  const length = Math.max(1, Math.floor(960 / unit));
  const [at, setAt] = React.useState<SheetPoint>([20, Math.min(560, Math.max(a[1], b[1]) + 110)]);
  const held = React.useRef<{ id: number; dx: number; dy: number } | null>(null);
  const inSheet = (e: React.PointerEvent<SVGElement>): SheetPoint => {
    const box = e.currentTarget.ownerSVGElement!.getBoundingClientRect();
    const k = box.width ? 1000 / box.width : 1;
    return [(e.clientX - box.left) * k, (e.clientY - box.top) * k];
  };
  const put = (x: number, y: number) => setAt([Math.max(0, Math.min(980, x)), Math.max(0, Math.min(570, y))]);
  return (
    <svg viewBox="0 0 1000 700" className="pointer-events-none absolute inset-0 size-full">
      <g data-ruler transform={`translate(${at[0]} ${at[1]}) rotate(${angle})`}>
        <rect x={-10} width={length * unit + 20} height={60} rx={6} fill="#fff3c4" fillOpacity={0.9} stroke="#8a6d1b" />
        {Array.from({ length: length + 1 }, (_, cm) => (
          <g key={cm} stroke={INK} strokeWidth={2}>
            <line x1={cm * unit} x2={cm * unit} y1={0} y2={14} />
            <text x={cm * unit} y={34} textAnchor="middle" fontSize={18} fill={INK} stroke="none">
              {cm}
            </text>
          </g>
        ))}
      </g>
      {!off && (
        <circle
          role="button"
          tabIndex={0}
          aria-label="Move the ruler: drag it, or use the arrow keys"
          cx={at[0]}
          cy={at[1] + 92}
          r={30}
          className="pointer-events-auto cursor-grab touch-none fill-primary/40 stroke-primary focus-visible:stroke-ring focus-visible:outline-none"
          strokeWidth={6}
          onPointerDown={(e) => {
            e.stopPropagation();
            const p = inSheet(e);
            held.current = { id: e.pointerId, dx: at[0] - p[0], dy: at[1] - p[1] };
            e.currentTarget.setPointerCapture?.(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (held.current?.id !== e.pointerId) return;
            const p = inSheet(e);
            put(p[0] + held.current.dx, p[1] + held.current.dy);
          }}
          onPointerUp={() => (held.current = null)}
          onPointerCancel={() => (held.current = null)}
          onKeyDown={(e) => {
            const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
            if (!move) return;
            e.preventDefault();
            const step = e.shiftKey ? 2 : 10;
            put(at[0] + move[0]! * step, at[1] + move[1]! * step);
          }}
        />
      )}
    </svg>
  );
}

function sheetOf(stimulus: MirrorFoldStimulus): PenCanvasStimulus {
  return {
    kind: "pen_canvas",
    scene: { size: [1000, 700], objects: [], regions: [] },
    tools: ["pen", "eraser"],
    inks: ["black"],
    instruction: stimulus.prompt,
    tasks: [],
    taps: stimulus.task === "dots",
  };
}

function Question({
  stimulus,
  value,
  onChange,
  onSubmit,
  verdict,
  disabled = false,
  label = "Worksheet",
  className,
}: MirrorFoldBoardProps) {
  const { task, items = [], strip, units_per_cm: unit = 40 } = stimulus;
  const printed = (
    <>
      {items.map((item) => (
        <g key={item.id} data-item={item.id}>
          {item.given?.map((path, i) => (
            <polyline
              key={i}
              points={points(path)}
              fill="none"
              stroke={INK}
              strokeWidth={8}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
          {item.dots?.map(([x, y], i) => (
            <circle key={i} data-dot cx={x} cy={y} r={16} fill={INK} />
          ))}
        </g>
      ))}
      {strip && (
        <g data-strip fill="none" stroke="#c2410c" strokeWidth={24} strokeLinejoin="round">
          <polyline points={points(strip.fixed)} />
          <polyline points={points(strip.open)} />
          {/* The fold that joins the two layers. */}
          <path
            d={`M${strip.fixed[0]!.join(" ")}L${strip.open[0]!.join(" ")}`}
            strokeWidth={6}
            strokeDasharray="10 8"
          />
        </g>
      )}
    </>
  );
  const over = (
    <>
      <svg aria-hidden viewBox="0 0 1000 700" className="pointer-events-none absolute inset-0 size-full">
        {items.map((item) => (
          <line
            key={item.id}
            data-axis={item.id}
            x1={item.axis[0][0]}
            y1={item.axis[0][1]}
            x2={item.axis[1][0]}
            y2={item.axis[1][1]}
            stroke="#1f5fbf"
            strokeWidth={4}
            strokeDasharray="16 12"
          />
        ))}
        {verdict?.correct &&
          items.map((item) => (
            <g
              key={item.id}
              data-fold-over={item.id}
              className="fold-over"
              style={{ "--fold": reflectionMatrix([...item.axis[0]], [...item.axis[1]]) } as React.CSSProperties}
            >
              {item.given?.map((path, i) => (
                <polyline key={i} points={points(path)} strokeWidth={8} className="fill-primary/20 stroke-primary" />
              ))}
              {item.dots?.map(([x, y], i) => (
                <circle key={i} cx={x} cy={y} r={16} className="fill-primary/60" />
              ))}
            </g>
          ))}
      </svg>
      {task === "strip" && strip && <Ruler strip={strip} unit={unit} off={disabled || !!verdict?.correct} />}
    </>
  );
  return (
    <PenCanvas
      stimulus={sheetOf(stimulus)}
      value={value}
      onChange={onChange}
      onSubmit={onSubmit}
      verdict={verdict}
      disabled={disabled}
      label={label}
      className={className}
      background={printed}
      foreground={over}
      minWidth={leastWidth(items)}
    />
  );
}

/** A half picture, dots or a ribbon to finish with the pencil; it reports a `canvas` response and never marks it. */
export function MirrorFoldBoard(props: MirrorFoldBoardProps) {
  // Keyed by the question: ink and the ruler must not carry into the next one.
  return <Question key={JSON.stringify(props.stimulus)} {...props} />;
}
