import * as React from "react";
import { ArrowRight, Check } from "lucide-react";
import { cn } from "../lib/utils";
import { isUnjudged } from "../lib/verdict";
import { Button } from "./button";
import { Input } from "./field";
import type { ListBoardProps } from "./list-parts";
import { statusClass, useBoardValue } from "./rule-parts";
import { Solid, type SolidProps } from "./solid";

// The boards of five `strata_python.maths` kinds that send numbers or a shape and expect them back: number_order,
// place_value, roman_numerals, measurement_conversion and shape_properties. The stimulus carries what is asked about
// and the board has to draw all of it. None of these stimuli has a `prompt`; the app's heading says what to do.
//
// - Check is off until every answer is given, except a place-value box that may be left blank before the number starts.
// - A wrong verdict does not lock the board: there may be another try.

/** `strata.maths.number_order@1`. */
export type NumberOrderStimulus = { kind: "number_order"; values: readonly number[]; descending: boolean };
/** The numbers in the order the learner put them. */
export type NumberOrderResponse = { values: number[] };

/** `strata.maths.place_value@1`. */
export type PlaceValueStimulus = {
  kind: "place_value";
  width: number;
  headings: readonly number[];
  prompts: readonly string[];
  blank_leading_zero?: boolean;
};
/** One row of digits for each number, largest place first; null is a box left blank. */
export type PlaceValueResponse = { rows: (number | null)[][] };

/** `strata.maths.roman_numerals@1`. */
export type RomanNumeralsStimulus = { kind: "roman_numerals"; values: readonly (number | string)[]; to_roman: boolean };
/** Numerals when writing Roman, whole numbers when reading it. */
export type RomanNumeralsResponse = { values: (string | number)[] };

/** `strata.maths.measurement_conversion@1`. */
export type MeasurementConversionStimulus = {
  kind: "measurement_conversion";
  dimension: string;
  from_unit: string;
  to_unit: string;
  values: readonly (number | string)[];
};
/** Each amount in the new unit, as typed. */
export type MeasurementConversionResponse = { values: string[] };

/** `strata.maths.shape_properties@1`: a solid, or with `shape: "unit-grid"` a figure of unit squares. */
export type ShapePropertiesStimulus = {
  kind: "shape_properties";
  shape: string;
  property: "faces" | "vertices" | "edges" | "area" | "perimeter";
  rows: readonly string[];
};
export type ShapePropertiesResponse = { value: number };

const off = (p: { disabled?: boolean; verdict?: ListBoardProps<unknown, unknown>["verdict"] }) =>
  Boolean(p.disabled || p.verdict?.correct || isUnjudged(p.verdict ?? null));

function Frame(p: {
  label: string;
  className?: string;
  ready: boolean;
  onCheck?: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      role="group"
      aria-label={p.label}
      className={cn("mx-auto flex w-full max-w-2xl flex-col items-center gap-4", p.className)}
    >
      {p.children}
      {p.onCheck && (
        <Button variant="default" size="lg" disabled={!p.ready} onPress={p.onCheck}>
          <Check aria-hidden />
          Check
        </Button>
      )}
    </div>
  );
}

const TILE = "min-h-(--control-h-touch) min-w-16 type-title tabular-nums";

/** Numbers to put in order: tap them one after another, tap a placed one to take it back. */
export function NumberOrderBoard(props: ListBoardProps<NumberOrderStimulus, NumberOrderResponse>) {
  const { stimulus: s, verdict, onSubmit, label, className } = props;
  const [response, set] = useBoardValue<NumberOrderResponse>(props.value, () => ({ values: [] }), props.onChange);
  const locked = off(props);
  // Equal numbers are told apart by where they sit among the tiles.
  const left = [...s.values];
  for (const v of response.values) left.splice(left.indexOf(v), 1);
  const ends = s.descending ? ["Greatest", "Least"] : ["Least", "Greatest"];
  const statuses = verdict?.item_statuses;
  return (
    <Frame
      label={label ?? `Put in order, ${ends[0]!.toLowerCase()} first`}
      className={className}
      ready={!locked && response.values.length === s.values.length}
      onCheck={onSubmit && (() => onSubmit(response))}
    >
      <div className="flex flex-wrap justify-center gap-2">
        {left.map((v, i) => (
          <Button
            key={`${v}-${i}`}
            variant="outline"
            className={TILE}
            disabled={locked}
            onPress={() => set({ values: [...response.values, v] })}
          >
            {v}
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <span className="type-caption">{ends[0]}</span>
        {s.values.map((_, i) => {
          const v = response.values[i];
          return v === undefined ? (
            <span
              key={i}
              role="img"
              aria-label={`Place ${i + 1}, empty`}
              className="min-h-(--control-h-touch) min-w-16 rounded-control border-2 border-dashed border-border"
            />
          ) : (
            <Button
              key={i}
              variant="secondary"
              className={cn(TILE, statusClass(statuses?.[i]))}
              aria-label={`Place ${i + 1}, ${v}, take back`}
              disabled={locked}
              onPress={() => set({ values: response.values.filter((_, k) => k !== i) })}
            >
              {v}
            </Button>
          );
        })}
        <span className="type-caption">{ends[1]}</span>
      </div>
    </Frame>
  );
}

const BOX = "h-(--control-h-touch) text-center type-title tabular-nums";
const HEADINGS: Record<number, string> = {
  1: "Ones",
  10: "Tens",
  100: "Hundreds",
  1000: "Thousands",
  10000: "Ten thousands",
};

/** A row of digit boxes under place headings for each number. */
export function PlaceValueBoard(props: ListBoardProps<PlaceValueStimulus, PlaceValueResponse>) {
  const { stimulus: s, verdict, onSubmit, label, className } = props;
  const empty = () => ({ rows: s.prompts.map(() => Array<number | null>(s.width).fill(null)) });
  const [response, set] = useBoardValue<PlaceValueResponse>(props.value, empty, props.onChange);
  const locked = off(props);
  // A number is written when its units are filled and no box is skipped after its first digit.
  const written = (row: (number | null)[]) => {
    const first = row.findIndex((d) => d !== null);
    return first >= 0 && row.slice(first).every((d) => d !== null) && (s.blank_leading_zero !== false || first === 0);
  };
  const put = (r: number, c: number, text: string) => {
    const digit = /\d$/.exec(text)?.[0];
    set({
      rows: response.rows.map((row, i) =>
        i === r ? row.map((d, k) => (k === c ? (digit === undefined ? null : Number(digit)) : d)) : row,
      ),
    });
  };
  return (
    <Frame
      label={label ?? "Write each number in its columns"}
      className={className}
      ready={!locked && response.rows.every(written)}
      onCheck={onSubmit && (() => onSubmit(response))}
    >
      {s.prompts.map((prompt, r) => (
        <div
          key={r}
          role="group"
          aria-label={prompt}
          className={cn(
            "flex flex-wrap items-end justify-center gap-3 rounded-control p-2",
            statusClass(verdict?.item_statuses?.[r]),
          )}
        >
          <span className="type-heading tabular-nums">{prompt}</span>
          <div className="flex gap-1">
            {s.headings.map((h, c) => (
              <label key={h} className="grid justify-items-center gap-1">
                <span className="type-caption">{HEADINGS[h] ?? h}</span>
                <Input
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  aria-label={`${prompt}, ${HEADINGS[h] ?? h}`}
                  disabled={locked}
                  value={response.rows[r]?.[c] ?? ""}
                  onChange={(e) => put(r, c, e.target.value)}
                  className={cn(BOX, "w-16")}
                />
              </label>
            ))}
          </div>
        </div>
      ))}
    </Frame>
  );
}

/** One labelled box for each thing asked, with what is asked beside it. */
function Asked(props: {
  asked: readonly React.ReactNode[];
  names: readonly string[];
  typed: readonly string[];
  set: (at: number, text: string) => void;
  unit?: string;
  numeric?: "numeric" | "decimal";
  locked: boolean;
  statuses?: readonly ("correct" | "wrong" | undefined)[];
  onFocus?: (at: number) => void;
}) {
  return (
    <div className="grid gap-3">
      {props.asked.map((what, i) => (
        <div key={i} className="flex flex-wrap items-center justify-center gap-2">
          <span className="type-heading tabular-nums">{what}</span>
          <ArrowRight aria-hidden className="size-5" />
          <Input
            type="text"
            inputMode={props.numeric ?? "text"}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={20}
            aria-label={props.names[i]}
            disabled={props.locked}
            value={props.typed[i] ?? ""}
            onFocus={() => props.onFocus?.(i)}
            onChange={(e) => props.set(i, e.target.value)}
            className={cn(BOX, "w-40", statusClass(props.statuses?.[i]))}
          />
          {props.unit && <span className="type-title">{props.unit}</span>}
        </div>
      ))}
    </div>
  );
}

/** Numbers to write in Roman numerals (with keys for the letters), or numerals to write as numbers. */
export function RomanNumeralsBoard(props: ListBoardProps<RomanNumeralsStimulus, RomanNumeralsResponse>) {
  const { stimulus: s, verdict, onSubmit, label, className } = props;
  const [response, set] = useBoardValue<RomanNumeralsResponse>(
    props.value,
    () => ({ values: s.values.map(() => "") }),
    props.onChange,
  );
  const [active, setActive] = React.useState(0);
  const locked = off(props);
  const typed = response.values.map(String);
  const put = (at: number, text: string) =>
    set({
      values: s.values.map((_, i) => {
        if (i !== at) return response.values[i] ?? "";
        if (s.to_roman) return text.toUpperCase().replace(/[^IVXLCDM]/g, "");
        const digits = text.replace(/\D/g, "");
        return digits ? Number(digits) : "";
      }),
    });
  return (
    <Frame
      label={label ?? (s.to_roman ? "Write in Roman numerals" : "Write as numbers")}
      className={className}
      ready={!locked && typed.length === s.values.length && typed.every(Boolean)}
      onCheck={onSubmit && (() => onSubmit(response))}
    >
      <Asked
        asked={s.values}
        names={s.values.map((v) => (s.to_roman ? `${v} in Roman numerals` : `${v} as a number`))}
        typed={typed}
        set={put}
        numeric={s.to_roman ? undefined : "numeric"}
        locked={locked}
        statuses={verdict?.item_statuses}
        onFocus={setActive}
      />
      {s.to_roman && (
        <div role="group" aria-label="Roman letters" className="flex flex-wrap justify-center gap-1">
          {["I", "V", "X", "L", "C", "D", "M"].map((k) => (
            <Button
              key={k}
              variant="outline"
              className={TILE}
              disabled={locked}
              onPress={() => put(active, (typed[active] ?? "") + k)}
            >
              {k}
            </Button>
          ))}
          <Button
            variant="outline"
            className={TILE}
            disabled={locked || !typed[active]}
            onPress={() => put(active, (typed[active] ?? "").slice(0, -1))}
          >
            Delete
          </Button>
        </div>
      )}
    </Frame>
  );
}

/** Amounts in one unit to write in another. */
export function MeasurementConversionBoard(
  props: ListBoardProps<MeasurementConversionStimulus, MeasurementConversionResponse>,
) {
  const { stimulus: s, verdict, onSubmit, label, className } = props;
  const [response, set] = useBoardValue<MeasurementConversionResponse>(
    props.value,
    () => ({ values: s.values.map(() => "") }),
    props.onChange,
  );
  const locked = off(props);
  return (
    <Frame
      label={label ?? `Change ${s.from_unit} to ${s.to_unit}`}
      className={className}
      ready={!locked && response.values.length === s.values.length && response.values.every((v) => v.trim())}
      onCheck={onSubmit && (() => onSubmit(response))}
    >
      <Asked
        asked={s.values.map((v) => `${v} ${s.from_unit}`)}
        names={s.values.map((v) => `${v} ${s.from_unit} in ${s.to_unit}`)}
        typed={response.values}
        set={(at, text) => set({ values: s.values.map((_, i) => (i === at ? text : (response.values[i] ?? ""))) })}
        unit={s.to_unit}
        numeric="decimal"
        locked={locked}
        statuses={verdict?.item_statuses}
      />
    </Frame>
  );
}

const SOLIDS: Record<string, Pick<SolidProps, "shape" | "size">> = {
  cube: { shape: "cube" },
  "tall-cuboid": { shape: "cuboid", size: { width: 0.5 } },
  "thin-cuboid": { shape: "cuboid", size: { height: 0.3 } },
  "triangular-prism": { shape: "prism" },
  "square-based-pyramid": { shape: "pyramid" },
};

/** A solid to count the faces, vertices or edges of, or a figure of unit squares to find the area or perimeter of. */
export function ShapePropertiesBoard(props: ListBoardProps<ShapePropertiesStimulus, ShapePropertiesResponse>) {
  const { stimulus: s, verdict, onSubmit, label, className } = props;
  const [response, set] = useBoardValue<ShapePropertiesResponse | null>(
    props.value,
    () => null,
    props.onChange as ((next: ShapePropertiesResponse | null) => void) | undefined,
  );
  const locked = off(props);
  const words = s.shape.replaceAll("-", " ");
  const solid = SOLIDS[s.shape];
  return (
    <Frame
      label={label ?? `The ${s.property} of the ${words}`}
      className={className}
      ready={!locked && response !== null}
      onCheck={onSubmit && (() => onSubmit(response!))}
    >
      {solid ? (
        <Solid {...solid} label={`A ${words}`} className="w-56" />
      ) : (
        <svg
          role="img"
          aria-label="A figure of unit squares"
          viewBox={`-2 -2 ${(s.rows[0]?.length ?? 0) * 40 + 4} ${s.rows.length * 40 + 4}`}
          style={{ width: `${(s.rows[0]?.length ?? 0) * 2.5}rem` }}
          className="max-w-full"
        >
          {s.rows.flatMap((row, r) =>
            [...row].map((cell, c) =>
              cell === "1" ? (
                <rect
                  key={`${r}-${c}`}
                  data-cell=""
                  x={c * 40}
                  y={r * 40}
                  width={40}
                  height={40}
                  className="fill-primary-3 stroke-foreground"
                  strokeWidth={2}
                />
              ) : null,
            ),
          )}
        </svg>
      )}
      <label className="flex items-center gap-2">
        <span className="type-title">{s.property[0]!.toUpperCase() + s.property.slice(1)}</span>
        <Input
          type="text"
          inputMode="numeric"
          autoComplete="off"
          aria-label={`Number of ${s.property}`}
          disabled={locked}
          value={response?.value ?? ""}
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
            set(digits ? { value: Number(digits) } : null);
          }}
          className={cn(
            BOX,
            "w-24",
            statusClass(verdict?.item_statuses?.[0] ?? (verdict ? (verdict.correct ? "correct" : "wrong") : undefined)),
          )}
        />
      </label>
    </Frame>
  );
}
