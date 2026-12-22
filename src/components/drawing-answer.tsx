import * as React from "react";
import { Button as AriaButton } from "react-aria-components";
import type { Stroke, StrokePoint } from "../lib/drawing";
import { emptyDrawing } from "../lib/drawing";
import { cn } from "../lib/utils";
import { Button } from "./button";
import { useDrawing } from "./drawing";
import { SketchPad } from "./sketch-pad";

// A shape drawn as an answer (`OpenAnswerBoard`, `input: "drawing"`). Shaped that way because:
// - `SketchPad` already draws with pen, finger and mouse and refuses a resting palm, so free drawing is its job.
// - Drawing cannot be done from a keyboard, so the same answer can be made by joining dots: each dot after the first
//   draws a straight line from the last, and choosing the first dot again closes the shape.

/** One drawn line, as `strata_python.rubric` reads it. */
export type DrawnStroke = { points: number[][] };

const SIZE = 500;
const DOTS = 5;
const at = (i: number) => 50 + i * 100;
// Ink on the pad's white paper in either theme: a stroke's colour is part of the drawing, not a theme role.
const BRUSH = {
  kind: "pen",
  colour: "#1b1b1f",
  width: 6,
  opacity: 1,
  hardness: 1,
  nib: "round",
  pressure: false,
} as const;

/** The lines of a saved answer as a drawing to go on with. */
const drawingOf = (lines: readonly DrawnStroke[]) => ({
  ...emptyDrawing(SIZE, SIZE),
  strokes: lines.map((s, i) => ({
    id: `saved-${i}`,
    brush: BRUSH,
    points: s.points.map(([x, y]) => [x!, y!] as const),
  })),
});

/** Free drawing and dot joining, reporting the lines drawn. */
export function DrawingAnswer({
  strokes,
  onChange,
  disabled,
}: {
  strokes: readonly DrawnStroke[];
  onChange: (next: DrawnStroke[]) => void;
  disabled: boolean;
}) {
  // `strokes` is read once: the board remounts this for a new question or an answer set from outside.
  const state = useDrawing({ initial: () => drawingOf(strokes) });
  const [dots, setDots] = React.useState(false);
  const [path, setPath] = React.useState<number[][]>([]);
  const drawn = state.drawing.strokes;
  const report = React.useRef(onChange);
  report.current = onChange;
  const mounted = React.useRef(false);
  React.useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    const lines = drawn.map((s: Stroke) => ({ points: s.points.map((p: StrokePoint) => [p[0], p[1]]) }));
    report.current(path.length > 1 ? [...lines, { points: path }] : lines);
  }, [drawn, path]);
  const clear = () => {
    for (const s of drawn) state.remove(s.id);
    setPath([]);
    onChange([]);
  };
  const join = (x: number, y: number) => {
    const last = path[path.length - 1];
    if (last?.[0] === x && last[1] === y) return;
    setPath([...path, [x, y]]);
  };
  return (
    <div className="grid justify-items-center gap-2">
      <div className="relative aspect-square w-full max-w-sm overflow-hidden rounded-surface border border-border">
        {!dots && !disabled ? (
          <SketchPad state={state} brush={BRUSH} label="Your drawing" fixedSize />
        ) : (
          <svg viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden className="size-full bg-card">
            {strokes.map((s, i) => (
              <polyline
                key={i}
                points={s.points.map((p) => `${p[0]},${p[1]}`).join(" ")}
                fill="none"
                strokeWidth={6}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="stroke-foreground"
              />
            ))}
          </svg>
        )}
        {dots &&
          Array.from({ length: DOTS * DOTS }, (_, i) => {
            const column = i % DOTS;
            const row = Math.floor(i / DOTS);
            const x = at(column);
            const y = at(row);
            const used = path.some((p) => p[0] === x && p[1] === y);
            return (
              <AriaButton
                key={i}
                aria-label={`Dot column ${column + 1}, row ${row + 1}`}
                aria-pressed={used}
                isDisabled={disabled}
                onPress={() => join(x, y)}
                style={{ left: `${(x / SIZE) * 100}%`, top: `${(y / SIZE) * 100}%` }}
                className="absolute flex size-11 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-pill"
              >
                <span
                  className={cn("size-3 rounded-pill bg-muted-foreground", used && "size-4 bg-primary")}
                  aria-hidden
                />
              </AriaButton>
            );
          })}
      </div>
      <p role="status" className="type-body-sm">
        {strokes.length === 1 ? "1 line drawn" : `${strokes.length} lines drawn`}
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button aria-pressed={dots} disabled={disabled} onPress={() => setDots(!dots)}>
          Join dots
        </Button>
        <Button disabled={disabled || !strokes.length} onPress={clear}>
          Start again
        </Button>
      </div>
    </div>
  );
}
