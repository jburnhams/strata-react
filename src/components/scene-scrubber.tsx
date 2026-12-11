import * as React from "react";
import { Flag } from "lucide-react";
import { Button as AriaButton, Slider as AriaSlider, SliderThumb, SliderTrack } from "react-aria-components";
import { cn } from "../lib/utils";

// A slider along a story's scenes, to see each in turn and to answer "where was it when..." (issue #535, Flashtap's story
// rounds). Checked first: `Slider` (React Aria's, which this is built on) moves through numbers, and the stops here are
// named scenes; `Timeline` and `SequenceTimeline` are lanes of clips on a clock, and a story's scenes are a short list with
// no clock. So this is React Aria's `Slider` with its step set to one stop, plus the stops drawn and named. Shaped that way because:
// - The value is a stop's id, not a number, so the app's state is the story's: the stop the child is on, the stop they
//   flagged. The slider's own number is the stop's index, an implementation detail the app never sees. Arrows, Home, End and
//   Page keys are React Aria's, with the stop's name as the slider's value text, so a screen reader says "the frog is out".
// - Three modes: `explore` (move it; `renderScene` draws the scene for the stop, a `SceneStage` state or a picture),
//   `mark` (the child puts a flag on the stop where an event happened, `onMark`; the flag is drawn on its stop and the app
//   checks it, never the scrubber), `pick` (no thumb: the stops are buttons, the child taps which one, `onChange`).
// - The thumb snaps to the stops, which are drawn as a row of big targets under it: tapping one is the same as moving the
//   thumb there, so a child who prods does not need to drag. Each stop is said when it is reached (`onSay`, on a key, a drag
//   or a tap), and its label can be hidden (`showLabels`, off for listening-only rounds) without hiding its name from a
//   screen reader.
// - Three to six stops. At six the labels become dots with the spoken name (the labels would not fit a phone's width); the
//   name is still the button's, so nothing a person can read is lost.
// - No motion of our own: the thumb snaps, and a scene that changes is the app's to animate or not.

/** One stop: a scene of the story. */
export type ScrubberStop = {
  id: string;
  /** Its name: "The frog is out". */
  label: string;
  /** What is said for it; default `label`. */
  say?: string;
};

/** Props of `SceneScrubber`. */
export type SceneScrubberProps = {
  /** Names the scrubber: "Scenes of the story". */
  label: string;
  /** Three to six stops, in story order. */
  stops: readonly ScrubberStop[];
  /** The stop the child is on; `null` before they have picked one (`pick` mode). */
  value: string | null;
  onChange: (stop: string) => void;
  /** `explore` (default), `mark` or `pick`. */
  mode?: "explore" | "mark" | "pick";
  /** Mark mode: the stop that has the flag, the app's. */
  flag?: string | null;
  /** Mark mode: the child put the flag on this stop. */
  onMark?: (stop: string) => void;
  /** Words for the flag button in mark mode: "Flag this scene". */
  flagLabel?: string;
  /** Draw the labels. Default true; off for listening-only rounds. */
  showLabels?: boolean;
  /** Draws the scene for the stop the child is on (`explore` and `mark`). */
  renderScene?: (stop: ScrubberStop) => React.ReactNode;
  /** A stop was reached: said by the app's speech. */
  onSay?: (say: string) => void;
  className?: string;
};

/** A slider along a story's scenes that snaps to named stops, to explore, to flag the stop an event happened at, or to pick one. */
export function SceneScrubber({
  label,
  stops,
  value,
  onChange,
  mode = "explore",
  flag = null,
  onMark,
  flagLabel,
  showLabels = true,
  renderScene,
  onSay,
  className,
}: SceneScrubberProps) {
  if (stops.length < 3 || stops.length > 6) throw new RangeError(`a scrubber has 3 to 6 stops, not ${stops.length}`);
  if (mode === "mark" && (onMark === undefined || flagLabel === undefined))
    throw new RangeError("`mark` mode needs `onMark` and `flagLabel`");
  if (value === null && mode !== "pick") throw new RangeError("`value` can be null only in `pick` mode");
  const index = value === null ? -1 : stops.findIndex((s) => s.id === value);
  if (value !== null && index < 0) throw new RangeError(`no stop ${value}`);
  const compact = stops.length >= 6;
  const stop = index >= 0 ? stops[index]! : undefined;
  const reach = (s: ScrubberStop) => {
    onSay?.(s.say ?? s.label);
    onChange(s.id);
  };
  const names = showLabels && !compact;
  // React Aria's `Slider` has no prop for what the thumb's value is called, and it would say "1"; its input is given the stop's name
  // after every render (a value change makes it write its own text again).
  const root = React.useRef<HTMLElement>(null);
  React.useLayoutEffect(() => {
    root.current?.querySelector("input[type=range]")?.setAttribute("aria-valuetext", (stop ?? stops[0]!).label);
  });

  const row = (
    <ol className="grid list-none gap-1 p-0" style={{ gridTemplateColumns: `repeat(${stops.length}, minmax(0, 1fr))` }}>
      {stops.map((s) => (
        <li key={s.id} className="grid justify-items-center">
          <AriaButton
            aria-label={flag === s.id ? `${s.label}, flagged` : s.label}
            aria-pressed={mode === "pick" ? s.id === value : undefined}
            data-current={s.id === value || undefined}
            onPress={() => reach(s)}
            className="grid min-h-12 min-w-12 cursor-pointer place-items-center gap-1 rounded-control p-1 text-center outline-offset-2 transition-state press focus-visible:outline-2 focus-visible:outline-ring data-[current]:bg-info-subtle"
          >
            <span
              aria-hidden
              className={cn(
                "grid size-5 place-items-center rounded-pill border-2",
                s.id === value ? "border-primary bg-primary" : "border-border bg-card",
              )}
            >
              {flag === s.id && (
                <Flag className={cn("size-3", s.id === value ? "text-primary-foreground" : "text-primary")} />
              )}
            </span>
            {names && <span className="type-caption break-words">{s.label}</span>}
          </AriaButton>
        </li>
      ))}
    </ol>
  );

  return (
    <section ref={root} aria-label={label} className={cn("grid min-w-0 gap-3", className)}>
      {stop && renderScene && mode !== "pick" && <div data-scene>{renderScene(stop)}</div>}
      {mode !== "pick" && (
        <AriaSlider
          aria-label={label}
          minValue={0}
          maxValue={stops.length - 1}
          step={1}
          value={Math.max(0, index)}
          onChange={(i) => reach(stops[i]!)}
          className="w-full px-3"
        >
          <SliderTrack className="relative flex h-12 w-full cursor-pointer items-center">
            <div className="h-2 w-full rounded-pill bg-muted" />
            <SliderThumb className="top-1/2 size-9 rounded-pill border-2 border-primary bg-card shadow-overlay outline-offset-2 focus-visible:ring-4 focus-visible:ring-primary" />
          </SliderTrack>
        </AriaSlider>
      )}
      {row}
      {mode === "mark" && stop && (
        <div className="flex justify-center">
          <AriaButton
            onPress={() => onMark?.(stop.id)}
            className="type-label inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-control border-2 border-primary px-4 transition-state press hover:bg-info-subtle focus-visible:outline-2 focus-visible:outline-ring"
          >
            <Flag aria-hidden className="size-4" />
            {flagLabel}
          </AriaButton>
        </div>
      )}
    </section>
  );
}
