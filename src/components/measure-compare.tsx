import * as React from "react";
import { Label, Slider, SliderThumb, SliderTrack } from "react-aria-components";
import { cn } from "../lib/utils";
import type { SceneData } from "../lib/scene";
import { Act, Chip, NumberKeys, toggled } from "./answer-chips";
import { Field, Input } from "./field";
import { FillLevel } from "./fill-level";
import { LengthBar } from "./length-bar";
import { PictureScene } from "./picture-scene";
import { QuestionFrame, type QuestionBoardProps } from "./question-frame";
import { useDraft } from "./use-draft";

// Ordering, measuring, placing, cutting, colouring, joining, levels and steps (`strata.maths.measure_compare@1`).
// Lines and the ruler are a `PictureScene` in one coordinate system, so a ruler reads true at any width; sizes to order
// are `LengthBar`s and `FillLevel`s. No measured length is printed. It reports what was done and never judges.

/** `strata.maths.measure_compare@1` stimulus. */
export type MeasureCompareStimulus = {
  kind: "measure_compare";
  task: "order" | "measure" | "locate" | "cuts" | "strip" | "match_tool" | "level" | "steps";
  prompt: string;
  instruction: string;
  attribute: "length" | "height" | "mass" | "capacity" | "time";
  direction: "shorter_to_longer" | "longer_to_shorter" | "rank_tallest_1";
  items: readonly { id: string; magnitude: number; kind: string | null }[];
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
}: {
  label: string;
  value: number | undefined;
  onValue: (n: number | undefined) => void;
  disabled: boolean;
}) {
  return (
    <Field label={label}>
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
  const off = disabled || !!verdict;
  const { task, items, segments, scene } = stimulus;

  const itemName = (id: string) => `picture ${items.findIndex((i) => i.id === id) + 1}`;
  const toolName = (id: string) => stimulus.tools.find((t) => t.id === id)?.label ?? id;
  const join = (id: string, key: "pairs" | "joins") => {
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
    if (stimulus.pick) ready = ready && response.picked !== undefined;
    body = (
      <>
        <ul aria-label="Pictures" className={cn("grid w-full gap-2", upright ? "grid-cols-4" : "grid-cols-1")}>
          {items.map((item) => (
            <li
              key={item.id}
              className="grid min-w-0 content-end justify-items-center gap-1 rounded-surface border border-border p-1"
            >
              {stimulus.attribute === "capacity" ? (
                <FillLevel level={item.magnitude / 100} label={itemName(item.id)} className="max-w-32" />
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
                  Arrow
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
        <PictureScene scene={scene!} alt="Lines to measure, with a ruler you can move" disabled={off} />
        <div className="flex flex-wrap justify-center gap-3">
          {need.map((s) => (
            <NumberBox
              key={s}
              label={`Side ${s} in cm`}
              disabled={off}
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
      <CmSlider
        label="Mark in cm"
        max={max}
        step={0.5}
        value={response.cm}
        disabled={off}
        onValue={(cm) => set({ cm })}
      />
    );
  } else if (task === "cuts") {
    const length = stimulus.ruler_cm ?? 2;
    const cuts = response.at_cm ?? [];
    ready = response.count !== undefined;
    body = (
      <>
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
        <FillLevel level={(response.level ?? divisions) / divisions} label="Your new level" className="max-w-32" />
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
        <PictureScene scene={scene!} alt="Paths with a dot at each step" />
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
        <div role="group" aria-label="Strip" className="flex flex-wrap justify-center gap-0.5">
          {cells.map((c, i) => (
            <Chip
              key={i}
              disabled={off}
              label={`Cell ${i + 1}, ${c ?? "blank"}`}
              className={c ? PAINT[c] : undefined}
              onPress={() =>
                set({ ...response, cells: cells.map((x, k) => (k === i ? (x === paint ? null : paint) : x)) })
              }
            >
              {c ? c[0] : ""}
            </Chip>
          ))}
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
        <div role="group" aria-label="Things and tools" className="grid w-full grid-cols-2 gap-1">
          {stimulus.tools.map((t) => (
            <Chip key={t.id} on={first === t.id} disabled={off} onPress={() => join(t.id, "joins")}>
              {t.label}
            </Chip>
          ))}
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

/** A measuring or ordering question. */
export function MeasureCompareBoard(props: MeasureCompareBoardProps) {
  // Keyed by the question: the draft and what is picked up must not carry into the next one.
  return <Question key={JSON.stringify(props.stimulus)} {...props} />;
}
