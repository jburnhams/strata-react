import { Slider as AriaSlider, SliderThumb, SliderTrack } from "react-aria-components";
import { Lock, LockOpen, Volume2, VolumeX } from "lucide-react";
import { cn } from "../lib/utils";
import { Toggle } from "./toggle";

// The controls at the head of a timeline lane (issue #493, from strata-vid's TrackHeader): mute, lock and a volume. They
// go in `TimelineLane.header`, so a lane of audio or video has the same three controls in every editor. Shaped that way:
// - Each control is shown only when its handler is given, so a lane of kiln bookings that can only be locked has one
//   button, not three disabled ones. Every control is named for its track ("Mute Track 1"), because a column of
//   identical "Mute" buttons is the defect `RowAction` exists to avoid.
// - Mute and lock are `Toggle`s (React Aria's `ToggleButton`: `aria-pressed`, the one pressed look); the icon changes with
//   the state as well as the pressed state, so it never rests on colour alone. Volume is React Aria's `Slider`, 0 to 100
//   in percent steps, spoken as a percent; a muted track keeps its volume (unmuting returns to it) and the slider dims.
// - The app holds all three (`muted`, `locked`, `volume`), as it holds every value the timeline draws.

/** Props of `TrackHeader`. */
export type TrackHeaderProps = {
  /** The track's name, which each control's name ends with: "Mute Track 1". */
  label: string;
  muted?: boolean;
  onMute?: (muted: boolean) => void;
  locked?: boolean;
  onLock?: (locked: boolean) => void;
  /** 0 to 1. */
  volume?: number;
  onVolume?: (volume: number) => void;
  className?: string;
};

/** Mute, lock and volume for one track, named for it: the usual content of a `TimelineLane`'s `header`. */
export function TrackHeader({
  label,
  muted = false,
  onMute,
  locked = false,
  onLock,
  volume = 1,
  onVolume,
  className,
}: TrackHeaderProps) {
  if (!(volume >= 0 && volume <= 1)) throw new RangeError("volume is 0 to 1");
  return (
    <span className={cn("flex items-center gap-1", className)}>
      {onMute && (
        <Toggle
          size="sm"
          iconOnly
          icon={muted ? VolumeX : Volume2}
          label={`Mute ${label}`}
          pressed={muted}
          onChange={onMute}
        />
      )}
      {onLock && (
        <Toggle
          size="sm"
          iconOnly
          icon={locked ? Lock : LockOpen}
          label={`Lock ${label}`}
          pressed={locked}
          onChange={onLock}
        />
      )}
      {onVolume && (
        <AriaSlider
          aria-label={`Volume of ${label}`}
          value={Math.round(volume * 100)}
          minValue={0}
          maxValue={100}
          step={1}
          isDisabled={locked}
          onChange={(v) => onVolume((v as number) / 100)}
          formatOptions={{ style: "unit", unit: "percent" }}
          className={cn("flex w-20 items-center", muted && "opacity-50")}
        >
          <SliderTrack className="relative flex h-(--control-h-sm) min-w-0 flex-1 cursor-pointer items-center disabled:cursor-not-allowed">
            {({ state }) => (
              <>
                <span aria-hidden className="absolute inset-x-0 h-1 rounded-pill bg-muted" />
                <span
                  aria-hidden
                  className="absolute left-0 h-1 rounded-pill bg-primary"
                  style={{ width: `${state.getThumbPercent(0) * 100}%` }}
                />
                <SliderThumb className="top-1/2 size-4 rounded-pill border-2 border-primary bg-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" />
              </>
            )}
          </SliderTrack>
        </AriaSlider>
      )}
    </span>
  );
}
