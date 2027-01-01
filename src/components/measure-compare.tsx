import { isFinal } from "../lib/verdict";
import * as React from "react";
import { Label, Slider, SliderThumb, SliderTrack } from "react-aria-components";
import { joinedBoxes, markedBox, type StrokeXY } from "../lib/gesture";
import { cn } from "../lib/utils";
import type { SceneData } from "../lib/scene";
import { Act, Chip, NumberKeys, toggled } from "./answer-chips";
import { Field, Input } from "./field";
import { FillLevel } from "./fill-level";
import { LengthBar } from "./length-bar";
import { CountDots, CutStrip, DrawBox, LinedUp, MarkRuler, RulerToStart, type BoxDrawing } from "./measure-parts";
import { PictureScene } from "./picture-scene";
import { QuestionFrame, type QuestionBoardProps } from "./question-frame";
import { useDraft } from "./use-draft";
import { Connectors, gestureBoxes, LiveStroke, useStroke } from "./use-stroke";

// Ordering, measuring, placing, cutting, colouring, joining, levels and steps (`strata.maths.measure_compare@1`).
// Lines and the ruler are a `PictureScene` in one coordinate system, so a ruler reads true at any width; sizes to order
// are `LengthBar`s and `FillLevel`s. No measured length is printed. It reports what was done and never judges. What a
// pen would do on paper can be done: draw arrows and joins, ring or tick a picture, cut the strip, mark the ruler, drag
// the water level, scribble the cells, finish a drawing; each has a button or slider too. After a wrong answer it shows
// how to look (line up, ruler to 0, count one at a time) and which pair or side is wrong, never its value.

/** `strata.maths.measure_compare@1` stimulus. */
export type MeasureCompareStimulus = {
  kind: "measure_compare";
  task: "order" | "measure" | "locate" | "cuts" | "strip" | "match_tool" | "level" | "steps";
  prompt: string;
  instruction: string;
  attribute: "length" | "height" | "mass" | "capacity" | "time";
  direction: "shorter_to_longer" | "longer_to_shorter" | "rank_tallest_1";
  items: readonly { id: string; magnitude: number | null; kind: string | null }[];
  /** An item the learner draws, taller than another. */
  draw?: { id: string; taller_than: string } | null;
  pick: boolean;
  scene: SceneData | null;
  segments: readonly string[];
  ask_total: boolean;
  total_only: boolean;
  paths: Readonly<Record<string, readonly string[]>>;
  ruler_cm: number | null;
  divisions: number | null;
  cells: number;
  colours: readonly string[];
  equations: readonly string[];
  tools: readonly { id: string; label: string }[];
};

/** `strata.maths.measure_compare@1` response: which fields depends on `task` (`steps` uses the segment ids). */
export type MeasureCompareResponse = {
  pairs?: [string, string][];
  rank?: Record<string, number>;
  picked?: string;
  lengths?: Record<string, number>;
  total?: number;
  shortest?: string;
  cm?: number;
  at_cm?: number[];
  count?: number;
  level?: number;
  cells?: (string | null)[];
  equation?: number;
  joins?: [string, string][];
  drawing?: [number, number][][];
  [segment: string]: unknown;
};

/** Props of `MeasureCompareBoard`. */
export type MeasureCompareBoardProps = QuestionBoardProps<MeasureCompareStimulus, MeasureCompareResponse>;

const PAINT: Readonly<Record<string, string>> = {
  red: "bg-danger-subtle",
  blue: "bg-info-subtle",
  green: "bg-success-subtle",
  yellow: "bg-warning-subtle",
};

function NumberBox({
  label,
  value,
  onValue,
  disabled,
  wrong,
}: {
  label: string;
  value: number | undefined;
  onValue: (n: number | undefined) => void;
  disabled: boolean;
  wrong?: boolean;
}) {
  return (
    <Field label={label} error={wrong ? "Measure this one again." : undefined}>
      <Input
        type="number"
        inputMode="decimal"
        min={0}
        step="any"
        className="h-(--control-h-touch) w-28"
        disabled={disabled}
        value={value ?? ""}
        onChange={(e) => onValue(e.target.value === "" ? undefined : Number(e.target.value))}
      />
    </Field>
  );
}

function CmSlider({
  label,
  max,
  step,
  value,
  onValue,
  disabled,
}: {
  label: string;
  max: number;
  step: number;
  value: number | undefined;
  onValue: (n: number) => void;
  disabled: boolean;
}) {
  return (
    <Slider
      className="grid w-full max-w-md gap-1"
      minValue={0}
      maxValue={max}
      step={step}
      value={value ?? 0}
      onChange={(v) => onValue(v as number)}
      isDisabled={disabled}
    >
      <Label className="type-label">
        {label}: <span className="tabular-nums">{value ?? "not set"}</span>
      </Label>
      <SliderTrack className="relative mx-6 h-(--control-h-touch) cursor-pointer before:absolute before:top-1/2 before:h-1 before:w-full before:-translate-y-1/2 before:rounded-pill before:bg-border">
        <SliderThumb className="top-1/2 size-12 rounded-pill border-2 border-primary bg-card" />
      </SliderTrack>
      {/* The marks to read the thumb against, where there are few enough to print. Inset by half the thumb's width. */}
      {max <= 20 && (
        <div aria-hidden className="relative mx-6 h-5 type-caption tabular-nums">
          {Array.from({ length: max + 1 }, (_, i) => (
            <span key={i} className="absolute -translate-x-1/2" style={{ left: `${(i / max) * 100}%` }}>
              {max <= 10 || i % 5 === 0 ? i : "·"}
            </span>
          ))}
        </div>
      )}
    </Slider>
  );
}

function Question({
  stimulus,
  value,
  onChange,
  onSubmit,
  verdict,
  disabled = false,
  label = "Measuring question",
  className,
}: MeasureCompareBoardProps) {
  const [response, set] = useDraft<MeasureCompareResponse>(value, () => ({}), onChange);
  const [first, setFirst] = React.useState<string | null>(null);
  const [paint, setPaint] = React.useState<string>(stimulus.colours[0] ?? "");
  const off = disabled || isFinal(verdict);
  const { task, items, segments, scene } = stimulus;

  const itemName = (id: string) => `picture ${items.findIndex((i) => i.id === id) + 1}`;
  const toolName = (id: string) => stimulus.tools.find((t) => t.id === id)?.label ?? id;
  const wrong = !!verdict && !verdict.correct;
  const statuses = verdict?.item_statuses;
  const stroke = useStroke(
    (points: StrokeXY[], _, surface) => {
      const boxes = gestureBoxes(surface);
      if (task === "strip") {
        const cells = response.cells ?? Array<string | null>(stimulus.cells).fill(null);
        const hit = new Set<number>();
        points.forEach((b, i) => {
          const a = points[i - 1] ?? b;
          for (let k = 1; k <= 8; k++) {
            const p = [a[0] + ((b[0] - a[0]) * k) / 8, a[1] + ((b[1] - a[1]) * k) / 8] as const;
            for (const box of boxes)
              if (p[0] >= box.left && p[0] <= box.right && p[1] >= box.top && p[1] <= box.bottom)
                hit.add(Number(box.id));
          }
        });
        if (hit.size) set({ ...response, cells: cells.map((c, i) => (hit.has(i) ? paint : c)) });
        return;
      }
      const ends = joinedBoxes(boxes, points);
      if (ends && !(task === "order" && stimulus.direction === "rank_tallest_1")) {
        const key = task === "order" ? "pairs" : "joins";
        if (!response[key]?.some(([a, b]) => a === ends[0] && b === ends[1]))
          set({ ...response, [key]: [...(response[key] ?? []), ends] });
        setFirst(null);
        return;
      }
      // A ring or tick on one picture picks it.
      const picked = stimulus.pick ? markedBox(boxes, points) : null;
      if (picked) set({ ...response, picked });
    },
    off || !["order", "match_tool", "strip"].includes(task),
  );
  const join = (id: string, key: "pairs" | "joins") => {
    if (stroke.dragged()) return;
    if (first === null) return setFirst(id);
    if (first !== id) set({ ...response, [key]: [...(response[key] ?? []), [first, id]] });
    setFirst(null);
  };
  const joined = (key: "pairs" | "joins", word: string, name: (id: string) => string) => (
    <ul aria-label="Joined" className="flex flex-wrap justify-center gap-1">
      {(response[key] ?? []).map(([a, b], k) => (
        <li key={`${a}-${b}-${k}`}>
          <Act
            disabled={off}
            label={`Remove ${name(a)} ${word} ${name(b)}`}
            onPress={() => set({ ...response, [key]: response[key]!.filter((_, j) => j !== k) })}
          >
            {name(a)} → {name(b)} ✕
          </Act>
        </li>
      ))}
    </ul>
  );

  let body: React.ReactNode = null;
  let ready = Object.keys(response).length > 0;

  if (task === "order") {
    const ranking = stimulus.direction === "rank_tallest_1";
    const upright = stimulus.attribute === "height";
    ready = ranking ? Object.keys(response.rank ?? {}).length === items.length : !!response.pairs?.length;
    if (stimulus.draw) ready = ready && !!response.drawing?.length;
    if (stimulus.pick) ready = ready && response.picked !== undefined;
    body = (
      <>
        {!ranking && <p className="type-body-sm">Tap where an arrow starts, then where it ends.</p>}
        <div {...stroke.handlers} className="relative w-full touch-none">
          <ul aria-label="Pictures" className={cn("grid w-full gap-2", upright ? "grid-cols-4" : "grid-cols-1")}>
            {items.map((item) => (
              <li
                key={item.id}
                data-gesture={item.id}
                className="grid min-w-0 content-end justify-items-center gap-1 rounded-surface border border-border p-1"
              >
                {stimulus.attribute === "capacity" ? (
                  <FillLevel level={(item.magnitude ?? 0) / 100} label={itemName(item.id)} className="max-w-32" />
                ) : item.magnitude === null ? (
                  <DrawBox
                    label={itemName(item.id)}
                    value={response.drawing ?? []}
                    disabled={off}
                    onValue={(drawing: BoxDrawing) => set({ ...response, drawing })}
                  />
                ) : (
                  <LengthBar
                    length={item.magnitude}
                    max={100}
                    upright={upright}
                    label={itemName(item.id)}
                    className="max-w-40"
                  />
                )}
                {ranking ? (
                  <div role="group" aria-label={`Number for ${itemName(item.id)}`} className="flex flex-wrap gap-1">
                    {items.map((_, n) => (
                      <Chip
                        key={n}
                        on={response.rank?.[item.id] === n + 1}
                        disabled={off}
                        label={`${itemName(item.id)} is number ${n + 1}`}
                        onPress={() => set({ ...response, rank: { ...response.rank, [item.id]: n + 1 } })}
                      >
                        {n + 1}
                      </Chip>
                    ))}
                  </div>
                ) : (
                  <Chip
                    on={first === item.id}
                    disabled={off}
                    label={`Arrow ${itemName(item.id)}`}
                    onPress={() => join(item.id, "pairs")}
                  >
                    {first === item.id ? "From here" : first ? "To here" : "Arrow"}
                  </Chip>
                )}
                {stimulus.pick && (
                  <Chip
                    on={response.picked === item.id}
                    disabled={off}
                    label={`Pick ${itemName(item.id)}`}
                    onPress={() => set({ ...response, picked: item.id })}
                  >
                    Pick
                  </Chip>
                )}
              </li>
            ))}
          </ul>
          {!ranking && (
            <Connectors
              pairs={response.pairs ?? []}
              arrows
              tones={statuses?.map((s) => (s === "wrong" ? "stroke-danger" : undefined))}
            />
          )}
          <LiveStroke points={stroke.live} />
        </div>
        {wrong && <LinedUp sizes={items.flatMap((i) => (i.magnitude === null ? [] : [i.magnitude]))} />}
        {!ranking && joined("pairs", "to", itemName)}
      </>
    );
  } else if (task === "measure") {
    const need = stimulus.total_only ? [] : segments;
    ready =
      need.every((s) => response.lengths?.[s] !== undefined) &&
      (!stimulus.ask_total || response.total !== undefined) &&
      (!Object.keys(stimulus.paths).length || response.shortest !== undefined);
    body = (
      <>
        <div className="relative w-full">
          <PictureScene scene={scene!} alt="Lines to measure, with a ruler you can move" disabled={off} />
          {wrong && <RulerToStart scene={scene!} id={segments[Math.max(0, statuses?.indexOf("wrong") ?? 0)]!} />}
        </div>
        <div className="flex flex-wrap justify-center gap-3">
          {need.map((s) => (
            <NumberBox
              key={s}
              label={`Side ${s} in cm`}
              disabled={off}
              wrong={statuses?.[segments.indexOf(s)] === "wrong"}
              value={response.lengths?.[s]}
              onValue={(n) => {
                const lengths = { ...response.lengths };
                if (n === undefined) delete lengths[s];
                else lengths[s] = n;
                set({ ...response, lengths });
              }}
            />
          ))}
          {stimulus.ask_total && (
            <NumberBox
              label="Altogether in cm"
              disabled={off}
              value={response.total}
              onValue={(total) => set({ ...response, total })}
            />
          )}
        </div>
        {Object.entries(stimulus.paths).length > 0 && (
          <div role="group" aria-label="Shortest way" className="flex flex-wrap justify-center gap-1">
            {Object.entries(stimulus.paths).map(([id, parts]) => (
              <Chip
                key={id}
                on={response.shortest === id}
                disabled={off}
                onPress={() => set({ ...response, shortest: id })}
              >
                {parts.join(" then ")}
              </Chip>
            ))}
          </div>
        )}
      </>
    );
  } else if (task === "locate") {
    const max = stimulus.ruler_cm ?? 30;
    ready = response.cm !== undefined;
    body = (
      <>
        <MarkRuler length={max} value={response.cm} disabled={off} onValue={(cm) => set({ cm })} />
        <CmSlider
          label="Mark in cm"
          max={max}
          step={0.5}
          value={response.cm}
          disabled={off}
          onValue={(cm) => set({ cm })}
        />
      </>
    );
  } else if (task === "cuts") {
    const length = stimulus.ruler_cm ?? 2;
    const cuts = response.at_cm ?? [];
    ready = response.count !== undefined;
    body = (
      <>
        <CutStrip
          length={length}
          cuts={cuts}
          disabled={off}
          count={wrong}
          onCuts={(at_cm) => set({ ...response, at_cm })}
        />
        <div role="group" aria-label={`A strip ${length} cm long`} className="flex flex-wrap justify-center gap-1">
          {Array.from({ length: length - 1 }, (_, i) => i + 1).map((cm) => (
            <Chip
              key={cm}
              on={cuts.includes(cm)}
              disabled={off}
              label={`Cut at ${cm} cm`}
              onPress={() => set({ ...response, at_cm: toggled(cuts, cm).sort((a, b) => a - b) })}
            >
              {cm}
            </Chip>
          ))}
        </div>
        <NumberKeys
          label="How many cuts"
          value={response.count}
          max={Math.max(20, length - 1)}
          disabled={off}
          onValue={(count) => set({ at_cm: cuts, count })}
        />
      </>
    );
  } else if (task === "level") {
    const divisions = stimulus.divisions ?? 20;
    ready = response.level !== undefined;
    body = (
      <>
        <PictureScene scene={scene!} alt="A full bottle with marks up its side" className="max-w-xs" />
        <LevelDrag
          divisions={divisions}
          value={response.level}
          disabled={off}
          count={wrong}
          onValue={(level) => set({ level })}
        />
        <CmSlider
          label="Water at mark"
          max={divisions}
          step={1}
          value={response.level}
          disabled={off}
          onValue={(level) => set({ level })}
        />
      </>
    );
  } else if (task === "steps") {
    ready = segments.every((s) => typeof response[s] === "number");
    body = (
      <>
        <div className="relative w-full">
          <PictureScene scene={scene!} alt="Paths with a dot at each step" />
          {wrong && <CountDots scene={scene!} segments={segments} />}
        </div>
        <div className="flex flex-wrap justify-center gap-3">
          {segments.map((s) => (
            <NumberBox
              key={s}
              label={`Steps for ${s}`}
              disabled={off}
              value={response[s] as number | undefined}
              onValue={(n) => {
                const next = { ...response };
                if (n === undefined) delete next[s];
                else next[s] = n;
                set(next);
              }}
            />
          ))}
        </div>
      </>
    );
  } else if (task === "strip") {
    const cells = response.cells ?? Array<string | null>(stimulus.cells).fill(null);
    ready = cells.every((c) => c !== null) && response.equation !== undefined;
    body = (
      <>
        <div role="group" aria-label="Colours" className="flex gap-1">
          {stimulus.colours.map((c) => (
            <Chip key={c} on={paint === c} disabled={off} onPress={() => setPaint(c)}>
              {c}
            </Chip>
          ))}
        </div>
        <div {...stroke.handlers} className="relative touch-none">
          <div role="group" aria-label="Strip" className="flex flex-wrap justify-center gap-0.5">
            {cells.map((c, i) => (
              <span
                // Keyed by the verdict too, so the cells are counted again each time.
                key={`${i}-${wrong}`}
                data-gesture={i}
                style={wrong ? { animationDelay: `${i * 0.3}s` } : undefined}
                className={cn(wrong && "appear")}
              >
                <Chip
                  disabled={off}
                  label={`Cell ${i + 1}, ${c ?? "blank"}`}
                  className={c ? PAINT[c] : undefined}
                  onPress={() => {
                    if (stroke.dragged()) return;
                    set({ ...response, cells: cells.map((x, k) => (k === i ? (x === paint ? null : paint) : x)) });
                  }}
                >
                  {c ? c[0] : ""}
                </Chip>
              </span>
            ))}
          </div>
          <LiveStroke points={stroke.live} />
        </div>
        <div role="group" aria-label="Number sentences" className="flex flex-wrap justify-center gap-1">
          {stimulus.equations.map((eq, i) => (
            <Chip
              key={eq}
              on={response.equation === i}
              disabled={off}
              onPress={() => set({ ...response, cells, equation: i })}
            >
              {eq}
            </Chip>
          ))}
        </div>
      </>
    );
  } else {
    ready = !!response.joins?.length;
    body = (
      <>
        <div {...stroke.handlers} className="relative w-full touch-none">
          <div role="group" aria-label="Things and tools" className="grid w-full grid-cols-2 gap-x-12 gap-y-1">
            {stimulus.tools.map((t) => (
              <Chip key={t.id} gesture={t.id} on={first === t.id} disabled={off} onPress={() => join(t.id, "joins")}>
                {t.label}
              </Chip>
            ))}
          </div>
          <Connectors pairs={response.joins ?? []} />
          <LiveStroke points={stroke.live} />
        </div>
        {joined("joins", "joined to", toolName)}
      </>
    );
  }

  return (
    <QuestionFrame
      label={label}
      prompt={stimulus.prompt}
      verdict={verdict}
      ready={ready}
      disabled={off}
      submit={onSubmit && (() => onSubmit(response))}
      className={className}
    >
      {body}
    </QuestionFrame>
  );
}

// Where `FillLevel` draws its water, as shares of its height.
const WATER_TOP = 20 / 200;
const WATER_BOTTOM = 185 / 200;

/** The water drawn in a bottle: tap or drag on it to set the level. */
function LevelDrag({
  divisions,
  value,
  onValue,
  disabled,
  count,
}: {
  divisions: number;
  value: number | undefined;
  onValue: (level: number) => void;
  disabled: boolean;
  count: boolean;
}) {
  const down = React.useRef(false);
  React.useEffect(() => {
    if (disabled) down.current = false;
  }, [disabled]);
  const at = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    if (!box.height) return;
    // The water's own bounds inside the glass, not the picture's: the rim is full and the bottom empty.
    const share = (box.top + box.height * WATER_BOTTOM - e.clientY) / (box.height * (WATER_BOTTOM - WATER_TOP));
    onValue(Math.round(Math.max(0, Math.min(1, share)) * divisions));
  };
  return (
    <div
      data-level-drag
      className="relative w-full max-w-32 cursor-pointer touch-none"
      onPointerDown={(e) => {
        if (disabled || e.button > 0 || e.isPrimary === false) return;
        down.current = true;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        at(e);
      }}
      onPointerMove={(e) => !disabled && down.current && at(e)}
      onPointerUp={() => (down.current = false)}
      onPointerCancel={() => (down.current = false)}
    >
      <FillLevel level={(value ?? divisions) / divisions} label="Your new level" className="max-w-32" />
      {count && (
        <div
          aria-hidden
          data-divisions
          style={{ top: `${WATER_TOP * 100}%`, bottom: `${(1 - WATER_BOTTOM) * 100}%` }}
          className="absolute inset-x-0 flex flex-col-reverse justify-between"
        >
          {Array.from({ length: divisions + 1 }, (_, i) => (
            <span key={i} style={{ animationDelay: `${i * 0.2}s` }} className="appear h-0.5 w-4 bg-primary" />
          ))}
        </div>
      )}
    </div>
  );
}

/** A measuring or ordering question. */
export function MeasureCompareBoard(props: MeasureCompareBoardProps) {
  // Keyed by the question: the draft and what is picked up must not carry into the next one.
  return <Question key={JSON.stringify(props.stimulus)} {...props} />;
}
