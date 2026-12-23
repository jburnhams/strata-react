import * as React from "react";
import { useMove } from "react-aria";
import type { CanvasResponse } from "../lib/canvas-events";
import type { ExerciseVerdict } from "./exercise-board";
import { PenCanvas, type PenCanvasStimulus, type SheetPoint } from "./pen-canvas";
import { INK_HEX } from "./geo-sheet";
import { points } from "./pen-canvas-shapes";
import { reflectionMatrix } from "./shape-motion";
import { SymmetryBoard, type SymmetryStimulus } from "./symmetry-board";
import type { GeoResponse } from "./geo-sheet";

// Mirror and fold (`strata.maths.mirror_fold@1`): draw the other half, put the matching dots, finish or cut a ribbon.
// The answer is a pen canvas's log, so this is `PenCanvas` with the question printed on it. Shaped that way because:
// - The dashed fold lies over the ink, so it is never drawn out of sight.
// - A ribbon comes with a ruler, moved by its grip (or arrow keys) so that the pencil can run beside it.
// - Once marked right, the half that was given folds over onto what was drawn. A wrong sheet stays open, so nothing
//   shows where the answer is.
// - A half with colours is crayoned in the inks sent, across one or two mirror lines; the symmetry-design tasks
//   (`axes`, `design`, `piece`) are `SymmetryBoard`'s, chosen here by `task`.

type Line = readonly SheetPoint[];

/** `strata.maths.mirror_fold@1` stimulus, in the pen canvas's 1000 by 700. */
export type MirrorFoldStimulus = {
  kind: "mirror_fold";
  task: "half" | "dots" | "strip";
  prompt: string;
  instruction: string;
  inks?: readonly string[];
  items?: readonly {
    id: string;
    axis: readonly [SheetPoint, SheetPoint];
    second_axis?: readonly [SheetPoint, SheetPoint];
    given?: readonly Line[];
    dots?: Line;
    fills?: readonly { polygon: Line; ink: string }[];
  }[];
  strip?: { fixed: Line; open: Line };
  mode?: "extend" | "cut";
  units_per_cm?: number;
};

type Shared = {
  verdict?: ExerciseVerdict | null;
  disabled?: boolean;
  label?: string;
  className?: string;
};

type Answering<S, R> = Shared & {
  stimulus: S;
  value?: R;
  onChange?: (response: R) => void;
  onSubmit?: (response: R) => void;
};

type ResponseTo<S> = S extends SymmetryStimulus ? GeoResponse : CanvasResponse;

/** Props of `MirrorFoldBoard`. The response follows the stimulus: `half`, `dots` and `strip` report pencil logs; the
 * `axes`, `design` and `piece` tasks of `SymmetryBoard` report drawing events. */
export type MirrorFoldBoardProps<S extends MirrorFoldStimulus | SymmetryStimulus = MirrorFoldStimulus> = Answering<
  S,
  ResponseTo<S>
>;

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
  const sheet = React.useRef<SVGSVGElement>(null);
  // Moves arrive faster than renders, so they add up here.
  const to = React.useRef(at);
  const { moveProps } = useMove({
    onMove: ({ deltaX, deltaY, pointerType, shiftKey }) => {
      const width = sheet.current?.getBoundingClientRect().width;
      // An arrow key moves 1: a centimetre is too coarse to line up with, so 10 units, or 2 with Shift.
      const k = pointerType === "keyboard" ? (shiftKey ? 2 : 10) : width ? 1000 / width : 1;
      to.current = [
        Math.max(0, Math.min(980, to.current[0] + deltaX * k)),
        Math.max(0, Math.min(570, to.current[1] + deltaY * k)),
      ];
      setAt(to.current);
    },
  });
  return (
    <svg ref={sheet} viewBox="0 0 1000 700" className="pointer-events-none absolute inset-0 size-full">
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
          {...moveProps}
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
    inks: stimulus.inks ?? ["black"],
    // Wide enough to colour a part in.
    line_width: stimulus.items?.some((i) => i.fills?.length) ? 18 : undefined,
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
          {item.fills?.map((f, i) => (
            <polygon key={i} data-fill points={points(f.polygon)} fill={INK_HEX[f.ink]} />
          ))}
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
        {items.flatMap((item) =>
          [item.axis, ...(item.second_axis ? [item.second_axis] : [])].map((axis, i) => (
            <line
              key={`${item.id}-${i}`}
              data-axis={item.id}
              x1={axis[0][0]}
              y1={axis[0][1]}
              x2={axis[1][0]}
              y2={axis[1][1]}
              stroke="#1f5fbf"
              strokeWidth={4}
              strokeDasharray="16 12"
            />
          )),
        )}
        {verdict?.correct &&
          items.flatMap((item) =>
            [item.axis, ...(item.second_axis ? [item.second_axis] : [])].map((axis, n) => (
              <g
                key={`${item.id}-${n}`}
                data-fold-over={item.id}
                className="fold-over"
                style={{ "--fold": reflectionMatrix([...axis[0]], [...axis[1]]) } as React.CSSProperties}
              >
                {item.fills?.map((f, i) => (
                  <polygon key={i} points={points(f.polygon)} fill={INK_HEX[f.ink]} fillOpacity={0.3} />
                ))}
                {item.given?.map((path, i) => (
                  <polyline key={i} points={points(path)} strokeWidth={8} className="fill-primary/20 stroke-primary" />
                ))}
                {item.dots?.map(([x, y], i) => (
                  <circle key={i} cx={x} cy={y} r={16} className="fill-primary/60" />
                ))}
              </g>
            )),
          )}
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
export function MirrorFoldBoard<S extends MirrorFoldStimulus | SymmetryStimulus = MirrorFoldStimulus>(
  props: MirrorFoldBoardProps<S>,
) {
  const { task } = props.stimulus;
  if (task === "axes" || task === "design" || task === "piece")
    return <SymmetryBoard {...(props as unknown as Answering<SymmetryStimulus, GeoResponse>)} />;
  const half = props as unknown as Answering<MirrorFoldStimulus, CanvasResponse>;
  // Keyed by the question: ink and the ruler must not carry into the next one.
  return <Question key={JSON.stringify(half.stimulus)} {...half} />;
}
