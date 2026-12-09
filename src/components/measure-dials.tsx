import { Slider as AriaSlider, SliderThumb, SliderTrack } from "react-aria-components";
import { format } from "../lib/format";
import { cn } from "../lib/utils";

// Readings from a measuring instrument (issue #511): a thermometer, a scale with a pointer and a measuring jug, the
// pictures behind "read the temperature in degrees Celsius", "measure mass in kilograms and grams" and "measure
// capacity in litres and millilitres". Each can be read (a `value` drawn on a marked scale) or set (an `onChange` makes
// the learner move the reading to a target). Shaped that way because:
// - The skill is reading a scale between its marks, so the scale is drawn with marks every `step` and a number on
//   every `labelEvery`th one; a value between marks is drawn between marks, never rounded to one. A scale with a number
//   on every mark reads as a list, so the labelled marks are a choice the app makes by difficulty.
// - Setting is React Aria's `Slider` (vertical for the thermometer and the jug: the liquid's height is the value),
//   given the picture to sit over, so it has the slider role, the arrow, Home, End and Page keys, and a name. The
//   dial is turned by a slider beside it, not by dragging round the face: React Aria's slider is linear, a drag round a
//   circle would be our own pointer code with no keyboard or screen-reader path of its own, and a turn control that
//   is a plain horizontal slider is both. (Checked in `SliderTrack`: it maps the pointer along one axis only.)
// - The instrument's unit is part of its reading and its name ("23 degrees Celsius", "400 millilitres", "2.5
//   kilograms"), and a round that asks for the reading passes its own `label` so the name never gives it away.
// - Liquid and pointer are theme roles (`info` for liquid, `danger` for the thermometer's column and the pointer), the
//   glass and dial the card colour.

type Common = {
  /** The reading, within the scale. */
  value: number;
  /** Lowest and highest on the scale. */
  min: number;
  max: number;
  /** Distance between marks. */
  step: number;
  /** A number on every this-many marks; default 5 on a 50-mark scale and fewer on a short one: 1 puts a number on every mark. */
  labelEvery?: number;
  /** Makes the reading settable: called with the value, snapped to a mark's `step`. Without it the picture is read-only. */
  onChange?: (value: number) => void;
  /** The name when the picture is set or read: by default the reading with its unit. */
  label?: string;
  className?: string;
};

const MAX_MARKS = 500;

function check(c: Common): void {
  if (!(c.max > c.min) || !(c.step > 0) || !(c.step <= c.max - c.min))
    throw new RangeError("a scale needs min below max and a step that fits in it");
  if (!(c.value >= c.min && c.value <= c.max))
    throw new RangeError(`the reading must be from ${c.min} to ${c.max}, not ${c.value}`);
  if ((c.max - c.min) / c.step > MAX_MARKS) throw new RangeError(`a scale may have at most ${MAX_MARKS} marks`);
  if (c.labelEvery !== undefined && (!Number.isInteger(c.labelEvery) || c.labelEvery < 1))
    throw new RangeError("labelEvery must be a whole number of 1 or more");
}

function marks(c: Common): { value: number; labelled: boolean }[] {
  const count = Math.floor((c.max - c.min) / c.step + 1e-9);
  const every = c.labelEvery ?? (count > 20 ? 5 : count > 10 ? 2 : 1);
  return Array.from({ length: count + 1 }, (_, i) => ({
    value: Math.round((c.min + i * c.step) * 1e6) / 1e6,
    labelled: i % every === 0,
  }));
}

const share = (c: Common, v: number) => (v - c.min) / (c.max - c.min);
// Up to three places so 0.25 kg is not shown as 0.3, in the app's locale like every other number (`format.locale`),
// with no thousands separator: a mark reads 1000 on the scale, as it is printed on one.
const numbers = new Intl.NumberFormat(format.locale, { maximumFractionDigits: 3, useGrouping: false });
// Mark labels keep the six places `marks` rounds to, so 0.0005 and 0.001 stay two different labels.
const markNumbers = new Intl.NumberFormat(format.locale, { maximumFractionDigits: 6, useGrouping: false });
const say = (n: number) => numbers.format(Math.round(n * 1000) / 1000);

/** A reading in words: "23 degrees Celsius", "1 degree Celsius". */
export function temperatureWords(value: number): string {
  return `${say(value)} ${Math.abs(value) === 1 ? "degree" : "degrees"} Celsius`;
}
/** A reading in words: "400 millilitres", "1 litre" (a thousand or more in litres). */
export function capacityWords(ml: number): string {
  return ml >= 1000
    ? `${say(ml / 1000)} ${ml === 1000 ? "litre" : "litres"}`
    : `${say(ml)} ${ml === 1 ? "millilitre" : "millilitres"}`;
}
/** A reading in words: "2.5 kilograms", "500 grams" (under a kilogram, in grams). */
export function massWords(kg: number): string {
  return kg < 1 && kg > 0
    ? `${say(kg * 1000)} ${Math.round(kg * 1000 * 1000) / 1000 === 1 ? "gram" : "grams"}`
    : `${say(kg)} ${kg === 1 ? "kilogram" : "kilograms"}`;
}

// A vertical set control laid over a picture, so the liquid's height is what the learner moves. Its track is inset by
// the scale's own margins (TOP and VIEW_H - BOT of the drawing's height), so the thumb sits on the mark it stands for.
function Setter({ c, name }: { c: Common; name: string }) {
  if (!c.onChange) return null;
  return (
    <AriaSlider
      orientation="vertical"
      aria-label={name}
      minValue={c.min}
      maxValue={c.max}
      step={c.step}
      value={c.value}
      onChange={c.onChange}
      className="absolute inset-x-0"
      style={{ top: `${(TOP / VIEW_H) * 100}%`, bottom: `${((VIEW_H - BOT) / VIEW_H) * 100}%` }}
    >
      <SliderTrack className="relative h-full w-full cursor-pointer">
        <SliderThumb className="absolute left-1/2 size-8 -translate-x-1/2 translate-y-1/2 rounded-pill border-2 border-primary bg-card shadow-overlay outline-offset-2 focus-visible:ring-4 focus-visible:ring-primary" />
      </SliderTrack>
    </AriaSlider>
  );
}

const VIEW_H = 220;
const TOP = 16;
const BOT = VIEW_H - 16;
const yOf = (c: Common, v: number) => BOT - (BOT - TOP) * share(c, v);

/** Props of `Thermometer`. */
export type ThermometerProps = Common;

/** A thermometer: a tube with its marks and a red column to the reading, in degrees Celsius; settable with `onChange`. */
export function Thermometer(props: ThermometerProps) {
  check(props);
  const name = props.label ?? temperatureWords(props.value);
  return (
    <div className={cn("relative w-24", props.className)}>
      <svg
        viewBox={`0 0 100 ${VIEW_H}`}
        role={props.onChange ? undefined : "img"}
        aria-label={props.onChange ? undefined : name}
        aria-hidden={props.onChange ? true : undefined}
        className="block h-auto w-full"
      >
        <rect
          x={44}
          y={TOP - 6}
          width={16}
          height={BOT - TOP + 12}
          rx={8}
          className="fill-card stroke-foreground"
          strokeWidth={2}
        />
        <rect
          x={49}
          y={yOf(props, props.value)}
          width={6}
          height={BOT - yOf(props, props.value) + 6}
          className="fill-danger"
        />
        {marks(props).map((m) => (
          <g key={m.value}>
            <line
              x1={m.labelled ? 30 : 36}
              x2={42}
              y1={yOf(props, m.value)}
              y2={yOf(props, m.value)}
              className="stroke-foreground"
              strokeWidth={m.labelled ? 1.5 : 1}
            />
            {m.labelled && (
              <text x={28} y={yOf(props, m.value) + 4} textAnchor="end" fontSize={11} className="fill-foreground">
                {markNumbers.format(m.value)}
              </text>
            )}
          </g>
        ))}
      </svg>
      <Setter c={props} name={name} />
    </div>
  );
}

/** Props of `MeasuringJug`. */
export type MeasuringJugProps = Common;

/** A measuring jug: a jug with its marks in millilitres and liquid up to the reading; settable with `onChange`. */
export function MeasuringJug(props: MeasuringJugProps) {
  check(props);
  const name = props.label ?? capacityWords(props.value);
  const top = yOf(props, props.value);
  return (
    <div className={cn("relative w-32", props.className)}>
      <svg
        viewBox={`0 0 120 ${VIEW_H}`}
        role={props.onChange ? undefined : "img"}
        aria-label={props.onChange ? undefined : name}
        aria-hidden={props.onChange ? true : undefined}
        className="block h-auto w-full"
      >
        <rect x={50} y={top} width={56} height={BOT - top} className="fill-info-subtle" data-liquid />
        <path d={`M50 ${TOP} V${BOT} H106 V${TOP}`} fill="none" strokeWidth={3} className="stroke-foreground" />
        {marks(props).map((m) => (
          <g key={m.value}>
            <line
              x1={50}
              x2={m.labelled ? 66 : 60}
              y1={yOf(props, m.value)}
              y2={yOf(props, m.value)}
              className="stroke-foreground"
              strokeWidth={m.labelled ? 1.5 : 1}
            />
            {m.labelled && (
              <text x={46} y={yOf(props, m.value) + 4} textAnchor="end" fontSize={11} className="fill-foreground">
                {markNumbers.format(m.value)}
              </text>
            )}
          </g>
        ))}
      </svg>
      <Setter c={props} name={name} />
    </div>
  );
}

/** Props of `ScaleDial`. */
export type ScaleDialProps = Common;

const SWEEP = 270;
const CX = 100;
const CY = 100;
const angleOf = (c: Common, v: number) => -135 + SWEEP * share(c, v);
const at = (deg: number, r: number) =>
  [CX + r * Math.sin((deg * Math.PI) / 180), CY - r * Math.cos((deg * Math.PI) / 180)] as const;

/** A kitchen scale's dial: a round face with marks and a pointer to the reading in kilograms; `onChange` adds a slider that turns it. */
export function ScaleDial(props: ScaleDialProps) {
  check(props);
  const name = props.label ?? massWords(props.value);
  const [px, py] = at(angleOf(props, props.value), 62);
  return (
    <div className={cn("flex w-56 flex-col items-center gap-2", props.className)}>
      <svg
        viewBox="0 0 200 200"
        role={props.onChange ? undefined : "img"}
        aria-label={props.onChange ? undefined : name}
        aria-hidden={props.onChange ? true : undefined}
        className="block h-auto w-full"
      >
        <circle cx={CX} cy={CY} r={92} className="fill-card stroke-foreground" strokeWidth={3} />
        {marks(props).map((m) => {
          const a = angleOf(props, m.value);
          const [x1, y1] = at(a, m.labelled ? 70 : 76);
          const [x2, y2] = at(a, 84);
          const [tx, ty] = at(a, 58);
          return (
            <g key={m.value}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} className="stroke-foreground" strokeWidth={m.labelled ? 2 : 1} />
              {m.labelled && (
                <text x={tx} y={ty + 4} textAnchor="middle" fontSize={11} className="fill-foreground">
                  {markNumbers.format(m.value)}
                </text>
              )}
            </g>
          );
        })}
        <line
          x1={CX}
          y1={CY}
          x2={px}
          y2={py}
          strokeWidth={3}
          strokeLinecap="round"
          className="stroke-danger"
          data-pointer
        />
        <circle cx={CX} cy={CY} r={5} className="fill-danger" />
      </svg>
      {props.onChange && (
        <AriaSlider
          aria-label={name}
          minValue={props.min}
          maxValue={props.max}
          step={props.step}
          value={props.value}
          onChange={props.onChange}
          className="w-full"
        >
          <SliderTrack className="relative flex h-8 w-full cursor-pointer items-center">
            <div className="h-1 w-full rounded-pill bg-muted" />
            <SliderThumb className="top-1/2 size-7 rounded-pill border-2 border-primary bg-card shadow-overlay outline-offset-2 focus-visible:ring-4 focus-visible:ring-primary" />
          </SliderTrack>
        </AriaSlider>
      )}
    </div>
  );
}
