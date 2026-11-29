import * as React from "react";
import {
  I18nProvider,
  Input as AriaInput,
  NumberField as AriaNumberField,
  Slider as AriaSlider,
  SliderOutput,
  SliderThumb,
  SliderTrack,
} from "react-aria-components";
import { useFieldControl } from "./field";
import { AsyncButton, useAsyncAction } from "./async-button";
import { Button } from "./button";
import { Toolbar } from "./toolbar";
import { NBSP, format } from "../lib/format";
import { contrastRatio, parseHex } from "../lib/number-input";
import { cn } from "../lib/utils";
import { controlHeight, type ControlSize } from "../lib/control";

// Controls for setting a number or a colour precisely (strata-react issue #73, from moving
// strata-vid onto Strata: opacity, rotation, volume, bitrate, a line colour). The native ones fail
// in the same few ways, and each rule below answers one:
//
// - `parseFloat(e.target.value)` turns an empty field into NaN. Here a value that is not known is
//   `null`, stays `null`, and prints `format.missing`; a typed value outside the limits is NOT
//   clamped and NOT passed on: React Aria's field runs with `commitBehavior="validate"` (it keeps
//   what was typed instead of snapping 600 to 500), and the control tells the surrounding `Field`
//   what is wrong ("Enter a value from 0% to 500%."), the same place a server's 422 appears. The
//   callback only ever receives a number inside the limits, or null.
// - The unit lives inside the control, muted. A slider's spoken value carries it ("40%", "90°")
//   when `Intl` knows the unit (percent, degree, millisecond, megabit-per-second and the like):
//   React Aria builds `aria-valuetext` from an `Intl.NumberFormat`, so "px" or "steps" are in the
//   printed value and the label but cannot be in the spoken one.
// - Digits are the locale's: what is printed and what is read back go through `Intl` (React Aria's
//   `NumberParser`), so 12,5 works in a de-DE app, and the message is in the same digits.
// - Behaviour is React Aria's: arrows step, PageUp/PageDown take ten steps, Home/End jump to the
//   limits, a field commits on Enter and blur. Nothing animates when a value changes: these are
//   dragged and stepped dozens of times a minute (character.md, the frequency budget).
// - A colour a person picks for their own content (a route's line) is content, not theme, so it is
//   the one place a raw colour value is right; `against` checks it against what it is drawn on.
//   The colour field's text box is ours: React Aria's colour field puts the old colour back when
//   the text is not a colour, where this one says so under the control; the swatch opens the
//   platform picker.
//
// A value that is set a little at a time, or that costs work to change (strata-react issue #224,
// from strata-360's camera clock offset, which re-times everything) gets three options on
// `NumberField`, each an extension of React Aria's field, not a new control:
// - `nudge={[0.1, 1, 10]}`: a `Toolbar` of "−10 −1 −0.1 +0.1 +1 +10" beside the field, each named
//   ("Subtract 1 s"). A press steps once at once; held, the first repeat comes after 400 ms and then
//   every 60 ms (React Aria's own stepper buttons repeat too, but it exposes no hook to put that
//   on buttons of ours, checked in `useNumberField`/`useSpinButton`; the timer here is the same
//   idea). The result is rounded to the field's places (0.1 + 0.2 is 0.3) and held at `min`/`max`;
//   a button that would go past a limit is disabled.
// - `suggestion={{ value, label, reason }}`: a row under the field that says what the app suggests
//   and why, in text, with "Use this value". It never changes the field by itself, and it goes
//   away once the field holds the suggestion.
// - `preview`: the field stops committing as it goes. `value` is the saved one, an entry or nudge
//   is only pending, and while it differs the preview (a node, or a function of the pending value)
//   is shown with Apply, the view's one filled button, and Revert. `onChange` is called once, by
//   Apply, and may return a promise, which Apply shows through `AsyncButton`.

const box =
  "flex w-full min-w-0 items-center rounded-control border border-input bg-background px-3 type-body text-foreground transition-state disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-70 has-[input:disabled]:cursor-not-allowed has-[input:disabled]:bg-muted has-[input:disabled]:opacity-70 aria-invalid:border-danger has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-ring";

/** A number with its unit joined by a non-breaking space; `%` and `°` stay attached. */
function withUnit(text: string, unit?: string) {
  if (!unit) return text;
  return unit === "%" || unit === "°" ? text + unit : text + NBSP + unit;
}

// Units `Intl` can speak, by the symbol an app prints. Anything else is printed but not spoken.
const intlUnits: Record<string, string> = {
  "%": "percent",
  "°": "degree",
  ms: "millisecond",
  s: "second",
  kB: "kilobyte",
  MB: "megabyte",
  GB: "gigabyte",
  kbps: "kilobit-per-second",
  Mbps: "megabit-per-second",
};

function decimalsOf(n: number): number {
  const s = String(n);
  if (s.includes("e-")) return Number(s.split("e-")[1]) + (s.split("e-")[0].split(".")[1]?.length ?? 0);
  return s.split(".")[1]?.length ?? 0;
}

function useNumberText(locale: string, places: number) {
  return React.useMemo(() => {
    const f = new Intl.NumberFormat(locale, { maximumFractionDigits: places, minimumFractionDigits: 0 });
    return (n: number) => f.format(n);
  }, [locale, places]);
}

function formatOptionsFor(places: number, unit?: string): Intl.NumberFormatOptions {
  const base: Intl.NumberFormatOptions = { maximumFractionDigits: places, minimumFractionDigits: 0 };
  const known = unit ? intlUnits[unit] : undefined;
  return known ? { ...base, style: "unit", unit: known, unitDisplay: "narrow" } : base;
}

/** Props shared by the number field and the slider. */
export type RangeProps = {
  min?: number;
  max?: number;
  /** The size of one arrow-key step. Default 1. */
  step?: number;
  /** The unit shown with the value: "%", "°", "Mbps", "px". Spoken too when `Intl` has it (%, °, ms, s, kB, MB, GB, kbps, Mbps). */
  unit?: string;
  /** The locale for digits and the decimal mark. Default the app's `format` locale. */
  locale?: string;
};

/** Props for `NumberField`. */
export type NumberFieldProps = RangeProps & {
  /** The current value; `null` when it is not known (shown as an en dash, not 0). */
  value: number | null;
  /** Receives a number inside the limits, or `null` when the field is cleared. Never NaN, never out of range. With `preview`, only Apply calls it, and it may return a promise. */
  onChange: (value: number | null) => void | Promise<unknown>;
  /** Decimal places to show and keep. Default the places in `step` (and `min`). */
  places?: number;
  /** An empty field is an error ("Enter a value.") rather than `null`. */
  required?: boolean;
  disabled?: boolean;
  /** Names the control when it is used without a `Field`. */
  "aria-label"?: string;
  id?: string;
  name?: string;
  /** `sm` is --control-h-sm, the height of a small `Toggle` or `IconButton` beside it. Default --control-h. */
  size?: ControlSize;
  /** Step buttons beside the field, each a size in the field's unit: `[0.1, 1, 10]` draws "−10 −1 −0.1 +0.1 +1 +10". Held, they repeat. They honour `min` and `max`. */
  nudge?: readonly number[];
  /** What the app suggests, drawn as a row under the field with "Use this value". `label` is the value as the person reads it ("+2.4 s"); `reason` says why, in words. Choosing it sets the field's value, which `preview` still holds back until Apply. */
  suggestion?: { value: number; label?: string; reason: string };
  /** Hold changes back until the person applies them: shown while the value differs from `value` (the saved one), as a node or a function of the pending value. `onChange` is then called by Apply only. */
  preview?: React.ReactNode | ((pending: number | null) => React.ReactNode);
  /** Apply's words in preview mode, the same verb through its states. Default "Apply" → "Applying…" → "Applied". */
  applyLabels?: { idle: string; pending: string; done: string };
  className?: string;
};

function describeRange(min: number | undefined, max: number | undefined, show: (n: number) => string, unit?: string) {
  const a = min === undefined ? "" : withUnit(show(min), unit);
  const b = max === undefined ? "" : withUnit(show(max), unit);
  if (min !== undefined && max !== undefined) return `Enter a value from ${a} to ${b}.`;
  if (min !== undefined) return `Enter ${a} or more.`;
  if (max !== undefined) return `Enter ${b} or less.`;
  return "Enter a number.";
}

const REPEAT_AFTER_MS = 400;
const REPEAT_EVERY_MS = 60;

const round = (n: number, places: number) => Number(n.toFixed(places));
const signed = (n: number) => (n < 0 ? "\u2212" : "+") + String(Math.abs(n));

/** A number with a unit on React Aria's number field: typed input is validated, not clamped, so an out-of-range value is explained in the surrounding `Field` and never passed on; empty stays `null`. `nudge` adds step buttons that repeat when held, `suggestion` a value the app proposes with its reason, and `preview` holds changes back behind Apply and Revert. */
export function NumberField({
  value,
  onChange,
  min,
  max,
  step = 1,
  places,
  unit,
  locale = format.locale,
  required = false,
  disabled,
  id: idProp,
  name,
  size = "default",
  nudge,
  suggestion,
  preview,
  applyLabels = { idle: "Apply", pending: "Applying…", done: "Applied" },
  className,
  "aria-label": ariaLabel,
}: NumberFieldProps) {
  const { field, report } = useFieldControl();
  const digits =
    places ?? Math.max(decimalsOf(step), min === undefined ? 0 : decimalsOf(min), ...(nudge ?? []).map(decimalsOf));
  const show = useNumberText(locale, digits);
  const [own, setOwn] = React.useState(false); // invalid, when there is no Field to say so
  const unitId = React.useId();
  // What the field shows. It follows `value`, but also holds an entry we refused, so the person sees
  // (and can correct) what they typed instead of the field snapping back to the old value.
  const [local, setLocal] = React.useState<number>(value ?? Number.NaN);
  const [seen, setSeen] = React.useState(value);
  // With `preview`: the accepted entry that is not applied yet. `undefined` is none; `null` is "cleared".
  const [pending, setPending] = React.useState<number | null | undefined>(undefined);
  if (seen !== value) {
    setSeen(value);
    setLocal(value ?? Number.NaN);
    setPending(undefined);
  }
  const held = preview !== undefined;
  const latest = React.useRef(local);
  latest.current = local;

  const fail = (message: string) => {
    setOwn(true);
    report(message);
  };
  const ok = () => {
    setOwn(false);
    report(undefined);
  };

  const accept = (n: number | null) => {
    if (held) setPending(n === value ? undefined : n);
    else if (n !== value) void onChange(n);
  };
  const handle = (n: number) => {
    latest.current = n;
    setLocal(n);
    if (Number.isNaN(n)) {
      if (required) return fail("Enter a value.");
      ok();
      accept(null);
      return;
    }
    if ((min !== undefined && n < min) || (max !== undefined && n > max))
      return fail(describeRange(min, max, show, unit));
    ok();
    accept(n);
  };

  const apply = useAsyncAction(async () => {
    if (pending === undefined) return;
    await onChange(pending);
  });
  const revert = () => {
    setLocal(value ?? Number.NaN);
    setPending(undefined);
    ok();
  };

  // Nudging: from what the field shows (a refused entry counts), held at the limits.
  const timers = React.useRef<{ first?: number; every?: number }>({});
  const stopNudge = React.useCallback(() => {
    window.clearTimeout(timers.current.first);
    window.clearInterval(timers.current.every);
  }, []);
  React.useEffect(() => stopNudge, [stopNudge]);
  const stepBy = (delta: number) => {
    const base = Number.isNaN(latest.current) ? 0 : latest.current;
    let next = round(base + delta, digits);
    if (min !== undefined) next = Math.max(next, min);
    if (max !== undefined) next = Math.min(next, max);
    if (next === base) return stopNudge();
    handle(next);
  };
  const startNudge = (delta: number) => {
    stopNudge();
    stepBy(delta);
    timers.current.first = window.setTimeout(() => {
      timers.current.every = window.setInterval(() => stepBy(delta), REPEAT_EVERY_MS);
    }, REPEAT_AFTER_MS);
  };

  const invalid = field?.invalid || own;
  const name_ = ariaLabel ?? field?.label ?? "value";
  const current = Number.isNaN(local) ? null : local;
  const field_ = (
    <I18nProvider locale={locale}>
      <AriaNumberField
        value={local}
        onChange={handle}
        minValue={min}
        maxValue={max}
        step={step}
        formatOptions={{ maximumFractionDigits: digits, minimumFractionDigits: 0 }}
        commitBehavior="validate"
        isDisabled={disabled}
        isInvalid={invalid || undefined}
        name={name}
        aria-label={ariaLabel ?? field?.label}
        className={cn(
          box,
          controlHeight[size],
          nudge ? "min-w-32 flex-1" : undefined,
          !nudge && !suggestion && !held && className,
        )}
      >
        <AriaInput
          id={idProp ?? field?.id}
          placeholder={format.missing}
          aria-describedby={[field?.describedBy, unit ? unitId : undefined].filter(Boolean).join(" ") || undefined}
          className="min-w-0 flex-1 bg-transparent tabular-nums outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
        />
        {unit && (
          <span id={unitId} className="ml-2 shrink-0 type-body-sm text-muted-foreground">
            <span aria-hidden>{unit}</span>
            <span className="sr-only">{intlUnits[unit] ? intlUnits[unit].replace(/-/g, " ") : unit}</span>
          </span>
        )}
      </AriaNumberField>
    </I18nProvider>
  );
  if (!nudge && !suggestion && !held) return field_;

  const sizes = [...new Set(nudge ?? [])].filter((n) => n > 0).sort((a, b) => a - b);
  const steps = [
    ...sizes
      .slice()
      .reverse()
      .map((n) => -n),
    ...sizes,
  ];
  const row = (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      {field_}
      {steps.length > 0 && (
        <Toolbar label={`Nudge ${name_}`} className="gap-1">
          {steps.map((delta) => {
            const base = current ?? 0;
            const atLimit = delta < 0 ? min !== undefined && base <= min : max !== undefined && base >= max;
            return (
              <Button
                key={delta}
                size={size === "sm" ? "sm" : "default"}
                className="tabular-nums"
                disabled={disabled || atLimit}
                aria-label={`${delta < 0 ? "Subtract" : "Add"} ${withUnit(show(Math.abs(delta)), unit)}`}
                onPressStart={() => startNudge(delta)}
                onPressEnd={stopNudge}
              >
                {signed(delta)}
              </Button>
            );
          })}
        </Toolbar>
      )}
    </div>
  );
  const shown = suggestion && current !== suggestion.value ? suggestion : undefined;
  const suggestionId = `${unitId}-suggestion`;
  const label = shown && (shown.label ?? withUnit(show(shown.value), unit));
  return (
    <div className={cn("grid min-w-0 gap-2", className)}>
      {row}
      {shown && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <p id={suggestionId} className="min-w-0 flex-1 type-body-sm text-muted-foreground">
            <span className="text-foreground">Suggested {label}:</span> {shown.reason}
          </p>
          <Button size="sm" disabled={disabled} aria-describedby={suggestionId} onPress={() => handle(shown.value)}>
            Use this value
          </Button>
        </div>
      )}
      {held && pending !== undefined && (
        <div
          role="group"
          aria-label="Change not applied yet"
          className="grid gap-3 rounded-surface bg-surface-sunken p-3"
        >
          {typeof preview === "function" ? preview(pending) : preview}
          <div className="flex flex-wrap items-center gap-2">
            <AsyncButton
              variant="default"
              size="sm"
              phase={apply.phase}
              error={apply.error}
              labels={applyLabels}
              disabled={disabled || invalid}
              onPress={() => void apply.run()}
            />
            <Button size="sm" variant="ghost" disabled={apply.phase === "pending"} onPress={revert}>
              Revert
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Props for `Slider`. */
export type SliderProps = RangeProps & {
  value: number;
  onChange: (value: number) => void;
  /** Both limits are required: a slider with no ends is not a slider. */
  min: number;
  max: number;
  /** Replace the printed value with a `NumberField` beside the track, so an exact value can be typed. */
  editable?: boolean;
  /** Hide the printed value (when something else beside it already shows it). */
  hideValue?: boolean;
  /** Decimal places in the printed and spoken value. Default the places in `step`. */
  places?: number;
  disabled?: boolean;
  /** Names the slider when it is used without a `Field`. */
  "aria-label"?: string;
  className?: string;
};

/** A slider on React Aria with its current value always printed beside the track (and spoken with the unit when `Intl` knows it); `editable` adds a number field to type an exact value. */
export function Slider({
  value,
  onChange,
  min,
  max,
  step = 1,
  unit,
  locale = format.locale,
  editable = false,
  hideValue = false,
  places,
  disabled,
  className,
  "aria-label": ariaLabel,
}: SliderProps) {
  const { field } = useFieldControl();
  const digits = places ?? Math.max(decimalsOf(step), decimalsOf(min));
  const show = useNumberText(locale, digits);
  const name = ariaLabel ?? field?.label ?? "Value";
  const text = withUnit(show(value), unit);
  return (
    <I18nProvider locale={locale}>
      <AriaSlider
        value={value}
        onChange={(v) => onChange(v as number)}
        minValue={min}
        maxValue={max}
        step={step}
        formatOptions={formatOptionsFor(digits, unit)}
        isDisabled={disabled}
        aria-label={name}
        aria-describedby={field?.describedBy}
        className={cn("flex min-w-0 items-center gap-3", className)}
      >
        <SliderTrack className="relative flex h-(--control-h) min-w-0 flex-1 cursor-pointer items-center disabled:cursor-not-allowed disabled:opacity-50">
          {({ state }) => (
            <>
              <span aria-hidden className="absolute inset-x-0 h-1.5 rounded-pill bg-muted" />
              <span
                aria-hidden
                className="absolute left-0 h-1.5 rounded-pill bg-primary"
                style={{ width: `${state.getThumbPercent(0) * 100}%` }}
              />
              <SliderThumb className="top-1/2 size-5 rounded-pill border-2 border-primary bg-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" />
            </>
          )}
        </SliderTrack>
        {editable ? (
          <NumberField
            className="w-28 shrink-0"
            aria-label={`${name}, exact value`}
            value={value}
            onChange={(v) => {
              if (v !== null) onChange(v);
            }}
            min={min}
            max={max}
            step={step}
            unit={unit}
            locale={locale}
            places={digits}
            required
            disabled={disabled}
          />
        ) : (
          !hideValue && (
            <SliderOutput aria-hidden className="w-16 shrink-0 text-right type-body-sm tabular-nums text-foreground">
              {text}
            </SliderOutput>
          )
        )}
      </AriaSlider>
    </I18nProvider>
  );
}

/** Props for `RangeSlider`. */
export type RangeSliderProps = RangeProps & {
  /** [lowest, highest] chosen, `min <= low <= high <= max`. */
  value: readonly [number, number];
  /** Receives the new pair, ordered: the thumbs cannot cross. Called on every step of a drag. */
  onChange: (value: [number, number]) => void;
  /** Called once when a drag or key press ends, with the final pair: the place to start a request or write the URL, instead of doing it on every step. */
  onChangeEnd?: (value: [number, number]) => void;
  /** Both limits are required, as for `Slider`. */
  min: number;
  max: number;
  /** Decimal places in the printed and spoken values. Default the places in `step`. */
  places?: number;
  /** Words for the two thumbs; React Aria joins each with the slider's name, so a screen reader says "Lowest Score". Default "Lowest" and "Highest"; "At least" and "At most" read better for a filter. */
  thumbLabels?: readonly [string, string];
  disabled?: boolean;
  /** Names the slider when it is used without a `Field`. */
  "aria-label"?: string;
  className?: string;
};

// A range is not a stretched `Slider`: React Aria's Slider already holds two thumbs that cannot cross
// (value is an array, each `SliderThumb` takes an `index`), so this extends it as `Slider` does, with our
// track, the filled part between the thumbs, and the pair always printed beside it ("0.50 – 0.90"). Each thumb gets
// its own name, because a screen reader meeting two unnamed "slider"s cannot tell which end it holds (issue
// from strata-filecat's score filter). No `editable` here: two number fields beside a track is a layout of its
// own, and a filter that needs exact ends is better served by two `NumberField`s in a `Field`.

/** A two-thumb range on React Aria's slider: choose the lowest and highest of a value, with both ends printed beside the track and each thumb named for a screen reader. */
export function RangeSlider({
  value,
  onChange,
  onChangeEnd,
  min,
  max,
  step = 1,
  unit,
  locale = format.locale,
  places,
  thumbLabels = ["Lowest", "Highest"],
  disabled,
  className,
  "aria-label": ariaLabel,
}: RangeSliderProps) {
  const { field } = useFieldControl();
  const digits = places ?? Math.max(decimalsOf(step), decimalsOf(min));
  const show = useNumberText(locale, digits);
  const name = ariaLabel ?? field?.label ?? "Range";
  return (
    <I18nProvider locale={locale}>
      <AriaSlider
        value={[...value]}
        onChange={(v) => {
          const [lo, hi] = v as number[];
          onChange([lo, hi]);
        }}
        onChangeEnd={
          onChangeEnd &&
          ((v) => {
            const [lo, hi] = v as number[];
            onChangeEnd([lo, hi]);
          })
        }
        minValue={min}
        maxValue={max}
        step={step}
        formatOptions={formatOptionsFor(digits, unit)}
        isDisabled={disabled}
        aria-label={name}
        aria-describedby={field?.describedBy}
        className={cn("flex min-w-0 items-center gap-3", className)}
      >
        <SliderTrack className="relative flex h-(--control-h) min-w-0 flex-1 cursor-pointer items-center disabled:cursor-not-allowed disabled:opacity-50">
          {({ state }) => (
            <>
              <span aria-hidden className="absolute inset-x-0 h-1.5 rounded-pill bg-muted" />
              <span
                aria-hidden
                className="absolute h-1.5 rounded-pill bg-primary"
                style={{
                  left: `${state.getThumbPercent(0) * 100}%`,
                  width: `${(state.getThumbPercent(1) - state.getThumbPercent(0)) * 100}%`,
                }}
              />
              {[0, 1].map((i) => (
                <SliderThumb
                  key={i}
                  index={i}
                  aria-label={thumbLabels[i]}
                  className="top-1/2 size-5 rounded-pill border-2 border-primary bg-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                />
              ))}
            </>
          )}
        </SliderTrack>
        <SliderOutput aria-hidden className="w-32 shrink-0 text-right type-body-sm tabular-nums text-foreground">
          {withUnit(show(value[0]), unit)} – {withUnit(show(value[1]), unit)}
        </SliderOutput>
      </AriaSlider>
    </I18nProvider>
  );
}

/** Props for `ColorField`. */
export type ColorFieldProps = {
  /** `#rrggbb`, or `null` when no colour is set. */
  value: string | null;
  /** Receives a valid `#rrggbb` (lower case) or `null` when cleared; never a half-typed value. */
  onChange: (value: string | null) => void;
  /** A short list the app suggests, as `#rrggbb`. Pressing one chooses it. */
  suggestions?: readonly string[];
  /** The colour this will be drawn on, `#rrggbb`: a note appears when the contrast would be low. */
  against?: string;
  /** What it is drawn on, in words: "the map". Completes the note. */
  againstLabel?: string;
  /** The lowest contrast ratio accepted before the note shows. Default 3, the WCAG minimum for graphics. */
  minContrast?: number;
  disabled?: boolean;
  "aria-label"?: string;
  id?: string;
  className?: string;
};

/** Choose a colour with the platform picker, see and type its hex value, pick from the app's suggestions, and get a note when it would be hard to see on `against`. A half-typed value is never passed on. */
export function ColorField({
  value,
  onChange,
  suggestions,
  against,
  againstLabel = "the background",
  minContrast = 3,
  disabled,
  id: idProp,
  className,
  "aria-label": ariaLabel,
}: ColorFieldProps) {
  const { field, report } = useFieldControl();
  // Named for the `aria-label` or, failing that, the surrounding Field's label, so two colour fields in one panel never share a name (issue #116).
  const label = ariaLabel ?? field?.label;
  const pickerName = label ? `${label}, picker` : "Colour picker";
  const [draft, setDraft] = React.useState<string | null>(null);
  const [own, setOwn] = React.useState(false);
  const text = draft ?? value ?? "";
  const ratio = value && against ? contrastRatio(value, against) : null;

  const commitText = (t: string): boolean => {
    if (t.trim() === "") {
      setOwn(false);
      report(undefined);
      if (value !== null) onChange(null);
      return true;
    }
    const hex = parseHex(t);
    if (!hex) {
      setOwn(true);
      report("Enter a colour like #1a7f64.");
      return false;
    }
    setOwn(false);
    report(undefined);
    if (hex !== value) onChange(hex);
    return true;
  };

  const pick = (hex: string) => {
    setDraft(null);
    setOwn(false);
    report(undefined);
    if (hex !== value) onChange(hex);
  };

  const invalid = field?.invalid || own;
  return (
    <div className={cn("grid min-w-0 gap-2", className)}>
      <div className={cn(box, controlHeight.default, "gap-2 px-2")} aria-invalid={invalid || undefined}>
        <span className="relative size-6 shrink-0 overflow-hidden rounded-control border border-input">
          {/* The swatch is the chosen colour itself: user content, not a theme role. */}
          <span
            aria-hidden
            className={cn("absolute inset-0", value === null && "bg-muted")}
            style={value ? { background: value } : undefined}
          />
          <input
            type="color"
            aria-label={pickerName}
            value={value ?? "#000000"}
            disabled={disabled}
            onChange={(e) => pick(e.target.value)}
            className="absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
          />
        </span>
        <input
          id={idProp ?? field?.id}
          type="text"
          autoComplete="off"
          spellCheck={false}
          disabled={disabled}
          aria-label={ariaLabel}
          aria-describedby={field?.describedBy}
          aria-invalid={invalid || undefined}
          placeholder={format.missing}
          value={text}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => {
            if (draft !== null && commitText(draft)) setDraft(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && draft !== null && commitText(draft)) setDraft(null);
            if (e.key === "Escape" && draft !== null) {
              setDraft(null);
              setOwn(false);
              report(undefined);
            }
          }}
          className="min-w-0 flex-1 bg-transparent tabular-nums outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
        />
      </div>
      {suggestions && suggestions.length > 0 && (
        <div role="group" aria-label="Suggested colours" className="flex flex-wrap gap-1.5">
          {suggestions.map((hex) => (
            <button
              key={hex}
              type="button"
              disabled={disabled}
              aria-label={hex}
              aria-pressed={value === hex}
              onClick={() => pick(hex)}
              className="size-6 cursor-pointer rounded-control border border-input transition-state aria-pressed:outline-2 aria-pressed:outline-offset-2 aria-pressed:outline-foreground disabled:cursor-not-allowed disabled:opacity-50"
              style={{ background: hex }}
            />
          ))}
        </div>
      )}
      {ratio !== null && ratio < minContrast && (
        <p className="type-body-sm text-warning">
          Hard to see on {againstLabel}: contrast {format.decimal(ratio)}:1, aim for {format.decimal(minContrast)}:1 or
          more.
        </p>
      )}
    </div>
  );
}
