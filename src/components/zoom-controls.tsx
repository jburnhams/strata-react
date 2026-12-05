import { Maximize2, ZoomIn, ZoomOut } from "lucide-react";
import { Slider as AriaSlider, SliderThumb, SliderTrack } from "react-aria-components";
import { spanForZoom, zoomForSpan } from "../lib/waveform";
import { cn } from "../lib/utils";
import { IconButton } from "./button";

// The zoom controls of a view over a long file. The Waveform needed visible controls, not only the keys, Ctrl and the
// wheel, which a person does not find. Zoom in, zoom out and show all are buttons; the zoom slider is logarithmic,
// since a view from the whole file down to half a second is a factor of a few thousand and a linear slider would spend
// its length on the top end; the position slider pans, and is drawn only while the view is zoomed.
//
// - **React Aria first**: `Slider` from react-aria-components owns the drag, the keys and the thumb, as
//   `value-controls.tsx` does. The zoom slider's value is a position on the log scale (`spanForZoom` and `zoomForSpan`
//   in lib/waveform), so the component speaks only in seconds.
// - **The app holds the view**: every change is reported in seconds (`onSpan`, `onStart`) or as `onFit`, so a Waveform,
//   a timeline or an app's own view can use the same controls.
// - **Common**: nothing here is about audio. It works for any axis measured in seconds.

export type ZoomControlsProps = {
  /** Names the controls ("Zoom Chorus recording"). */
  label: string;
  /** The length of the whole thing, seconds. */
  duration: number;
  /** The part shown, seconds. */
  span: number;
  /** Where the part shown starts, seconds. */
  start: number;
  /** The least part that can be shown, seconds. Default 0.5. */
  minSpan?: number;
  /** A new length of the part shown. The app keeps its centre or chooses its place. */
  onSpan: (span: number) => void;
  /** A new start of the part shown, seconds. */
  onStart: (start: number) => void;
  /** Show the whole thing. */
  onFit: () => void;
  /** Turns every control off (the view it shows is not the person's to change then). */
  disabled?: boolean;
  className?: string;
};

const ZOOM_STEP = 2;

/** Zoom out, zoom in, show all, a zoom slider and (while zoomed) a position slider: the view of a long file. */
export function ZoomControls({
  label,
  duration,
  span,
  start,
  minSpan = 0.5,
  onSpan,
  onStart,
  onFit,
  disabled = false,
  className,
}: ZoomControlsProps) {
  const least = Math.min(minSpan, duration);
  const whole = span >= duration - 1e-6;
  const zoom = zoomForSpan(span, duration, least);
  const pan = Math.max(duration - span, 0);
  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <div className="flex items-center gap-1">
        <IconButton
          icon={ZoomOut}
          label={`Zoom out ${label}`}
          hint="-"
          disabled={whole || disabled}
          onPress={() => onSpan(Math.min(span * ZOOM_STEP, duration))}
        />
        <IconButton
          icon={ZoomIn}
          label={`Zoom in ${label}`}
          hint="+"
          disabled={span <= least + 1e-6 || disabled}
          onPress={() => onSpan(Math.max(span / ZOOM_STEP, least))}
        />
        <IconButton
          icon={Maximize2}
          label={`Show all of ${label}`}
          hint="0"
          disabled={whole || disabled}
          onPress={onFit}
        />
      </div>
      <AriaSlider
        aria-label={`Zoom ${label}`}
        value={zoom}
        minValue={0}
        maxValue={100}
        step={1}
        isDisabled={duration <= least || disabled}
        onChange={(v) => onSpan(spanForZoom(v as number, duration, least))}
        className="flex min-w-40 flex-1 items-center"
      >
        <Track />
      </AriaSlider>
      {!whole && (
        <AriaSlider
          aria-label={`Position in ${label}`}
          value={Math.min(start, pan)}
          minValue={0}
          maxValue={Math.max(pan, 0.01)}
          step={0.01}
          isDisabled={disabled}
          onChange={(v) => onStart(v as number)}
          className="flex min-w-40 flex-1 items-center"
        >
          <Track />
        </AriaSlider>
      )}
    </div>
  );
}

function Track() {
  return (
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
  );
}
