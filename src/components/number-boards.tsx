import * as React from "react";
import { ArrowRight, Check } from "lucide-react";
import { cn } from "../lib/utils";
import { isUnjudged } from "../lib/verdict";
import { Button } from "./button";
import { Input } from "./field";
import type { ListBoardProps } from "./list-parts";
import { statusClass, useBoardValue } from "./rule-parts";
import { Solid, solidParts, type SolidProps } from "./solid";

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

type Spot = { id: string; at: readonly [number, number]; to?: readonly [number, number]; square?: boolean };

/** The parts of a figure of unit squares, 40 to a square: its squares (area) or the sides round it (perimeter). */
function gridSpots(rows: readonly string[], property: string): Spot[] {
  const full = (r: number, c: number) => rows[r]?.[c] === "1";
  return rows.flatMap((row, r) =>
    [...row].flatMap((cell, c): Spot[] => {
      if (cell !== "1") return [];
      const [x, y] = [c * 40, r * 40];
      if (property === "area") return [{ id: `${r}-${c}`, at: [x, y], square: true }];
      const sides: (Spot & { open: boolean })[] = [
        { id: `${r}-${c}-top`, at: [x, y], to: [x + 40, y], open: !full(r - 1, c) },
        { id: `${r}-${c}-right`, at: [x + 40, y], to: [x + 40, y + 40], open: !full(r, c + 1) },
        { id: `${r}-${c}-bottom`, at: [x, y + 40], to: [x + 40, y + 40], open: !full(r + 1, c) },
        { id: `${r}-${c}-left`, at: [x, y], to: [x, y + 40], open: !full(r, c - 1) },
      ];
      return sides.filter((side) => side.open);
    }),
  );
}

// Every one of a kind has the same name, so hearing them does not count them.
const SPOT_WORD: Record<ShapePropertiesStimulus["property"], string> = {
  faces: "face",
  vertices: "corner",
  edges: "edge",
  area: "square",
  perimeter: "side",
};

/** Parts of a drawing that are pressed to count them, each marked with its number. `reach` is how wide a press lands. */
function CountSpots(p: {
  spots: readonly Spot[];
  name: string;
  marked: readonly string[];
  reach: number;
  locked: boolean;
  onPress: (id: string) => void;
}) {
  return p.spots.map((spot) => {
    const at = p.marked.indexOf(spot.id);
    const [x, y] = spot.at;
    const [x2, y2] = spot.to ?? spot.at;
    const [cx, cy] = spot.square ? [x + 20, y + 20] : [(x + x2) / 2, (y + y2) / 2];
    const shared = {
      role: "button",
      tabIndex: p.locked ? -1 : 0,
      "aria-label": p.name,
      "aria-pressed": at >= 0,
      "aria-disabled": p.locked || undefined,
      onClick: () => !p.locked && p.onPress(spot.id),
      onKeyDown: (e: React.KeyboardEvent) => {
        if (p.locked || (e.key !== "Enter" && e.key !== " ")) return;
        e.preventDefault();
        if (e.repeat) return; // a key held down is one press, not a mark put on and taken off
        p.onPress(spot.id);
      },
    };
    const paint = (kind: "fill" | "stroke") =>
      kind === "fill"
        ? "cursor-pointer fill-transparent stroke-none hover:fill-ring/30 focus-visible:fill-ring/40"
        : "cursor-pointer fill-none stroke-transparent hover:stroke-ring/30 focus-visible:stroke-ring/40";
    return (
      <g key={spot.id}>
        {at >= 0 && spot.to && (
          <line x1={x} y1={y} x2={x2} y2={y2} strokeWidth={5} strokeLinecap="round" className="stroke-primary" />
        )}
        {at >= 0 && (
          <g aria-hidden className="pointer-events-none">
            <circle cx={cx} cy={cy} r={p.reach * 0.6} className="fill-primary stroke-none" />
            <text
              x={cx}
              y={cy}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={p.reach * 0.75}
              className="fill-primary-foreground stroke-none font-semibold tabular-nums"
            >
              {at + 1}
            </text>
          </g>
        )}
        {spot.square ? (
          <rect x={x} y={y} width={40} height={40} {...shared} className={paint("fill")} />
        ) : spot.to ? (
          <line x1={x} y1={y} x2={x2} y2={y2} strokeWidth={p.reach} {...shared} className={paint("stroke")} />
        ) : (
          <circle cx={x} cy={y} r={p.reach} {...shared} className={paint("fill")} />
        )}
      </g>
    );
  });
}

/** A solid to count the faces, vertices or edges of, or a figure of unit squares to find the area or perimeter of. The
 * corners, edges, squares and sides are pressed on the drawing and counted as they are. */
export function ShapePropertiesBoard(props: ListBoardProps<ShapePropertiesStimulus, ShapePropertiesResponse>) {
  // Keyed by the question: what was pressed must not carry into the next drawing.
  return <ShapeProperties key={JSON.stringify(props.stimulus)} {...props} />;
}

function ShapeProperties(props: ListBoardProps<ShapePropertiesStimulus, ShapePropertiesResponse>) {
  const { stimulus: s, verdict, onSubmit, label, className } = props;
  const [response, set] = useBoardValue<ShapePropertiesResponse | null>(
    props.value,
    () => null,
    props.onChange as ((next: ShapePropertiesResponse | null) => void) | undefined,
  );
  const [pressed, setPressed] = React.useState<readonly string[]>([]);
  const locked = off(props);
  const words = s.shape.replaceAll("-", " ");
  const solid = SOLIDS[s.shape];
  // A solid's faces are typed: the back ones cannot be seen to be pressed.
  const spots: Spot[] = !solid
    ? gridSpots(s.rows, s.property)
    : s.property === "vertices"
      ? solidParts(solid).corners.map((at, i) => ({ id: `corner-${i}`, at }))
      : s.property === "edges"
        ? solidParts(solid).edges.map(([at, to], i) => ({ id: `edge-${i}`, at, to }))
        : [];
  // Marks that no longer agree with the number (it was typed over, or the app cleared it) are not drawn.
  const marked = response?.value === pressed.length ? pressed : [];
  const press = (id: string) => {
    const next = marked.includes(id) ? marked.filter((m) => m !== id) : [...marked, id];
    setPressed(next);
    set(next.length ? { value: next.length } : null);
  };
  const over = (reach: number) => (
    <CountSpots
      spots={spots}
      name={SPOT_WORD[s.property]}
      marked={marked}
      reach={reach}
      locked={locked}
      onPress={press}
    />
  );
  const columns = s.rows[0]?.length ?? 0;
  const box = { viewBox: `-12 -12 ${columns * 40 + 24} ${s.rows.length * 40 + 24}`, className: "block w-full" };
  return (
    <Frame
      label={label ?? `The ${s.property} of the ${words}`}
      className={className}
      ready={!locked && response !== null}
      onCheck={onSubmit && (() => onSubmit(response!))}
    >
      {solid ? (
        <div className="relative w-80 max-w-full">
          <Solid {...solid} label={`A ${words}`} />
          {spots.length > 0 && (
            <svg
              role="group"
              aria-label={`The ${s.property} to count`}
              viewBox="0 0 200 200"
              className="absolute inset-0 size-full overflow-visible"
            >
              {over(s.property === "edges" ? 14 : 15)}
            </svg>
          )}
        </div>
      ) : (
        <div className="relative max-w-full" style={{ width: `${columns * 4}rem` }}>
          <svg role="img" aria-label="A figure of unit squares" {...box}>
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
          <svg
            role="group"
            aria-label={`The ${s.property} to count`}
            viewBox={box.viewBox}
            className="absolute inset-0 size-full"
          >
            {over(16)}
          </svg>
        </div>
      )}
      <label className="flex items-center gap-2">
        <span className="type-title">{s.property[0]!.toUpperCase() + s.property.slice(1)}</span>
        <Input
          type="text"
          inputMode="numeric"
          autoComplete="off"
          // Pressing the drawing writes the number, so `TypingPad` has nothing to add.
          data-own-keys={spots.length ? "" : undefined}
          aria-label={`Number of ${s.property}`}
          disabled={locked}
          value={response?.value ?? ""}
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
            setPressed([]);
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
