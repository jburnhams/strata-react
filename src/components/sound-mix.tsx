import * as React from "react";
import { Play } from "lucide-react";
import { Label, Slider, SliderOutput, SliderThumb, SliderTrack } from "react-aria-components";
import { cn } from "../lib/utils";
import { Button } from "./button";
import { playTone } from "./music";

// Two controls, speed and loudness, to match a heard tune or to change one thing about it (learning-research
// `sound_desk`, "Mix the cues" and "Remix one thing"). Shaped that way because:
// - The desk plays and reports; whether it matches is the server's (strata-python `sound_desk`). The clip's settings are
//   never written on the screen, so it has to be heard.
// - Speed and loudness are separate sliders, judged apart.
// - With sound off (`muted`) each tune is drawn instead: a dot that beats at its speed, as big as it is loud.

/** A setting: beats a minute and a volume from 0 to 1. */
export type MixSetting = { tempo: number; volume: number };

/** Props of `SoundMix`. */
export type SoundMixProps = {
  /** What to do ("Make yours sound like the clip", "Make it slower, but just as quiet"). */
  label: string;
  /** The clip to hear. */
  clip: MixSetting;
  /** The learner's setting (the app's). */
  value: MixSetting;
  onChange: (value: MixSetting) => void;
  /** The tune's notes in Hz, one a beat. */
  notes?: readonly number[];
  muted?: boolean;
  locked?: boolean;
  className?: string;
};

const NOTES = [392, 440, 494, 440, 392, 330, 392, 392];

function Control({
  label,
  onChange,
  ...slider
}: {
  label: string;
  value: number;
  minValue: number;
  maxValue: number;
  step: number;
  isDisabled: boolean;
  onChange: (v: number) => void;
}) {
  return (
    <Slider {...slider} onChange={(v) => onChange(v as number)} className="grid gap-1">
      <div className="flex justify-between gap-2">
        <Label className="type-label">{label}</Label>
        <SliderOutput className="type-label" />
      </div>
      <SliderTrack className="relative h-11 w-full cursor-pointer">
        <div className="absolute top-1/2 h-1 w-full -translate-y-1/2 rounded-pill bg-border" />
        <SliderThumb className="top-1/2 size-6 rounded-pill border-2 border-info bg-card outline-offset-2" />
      </SliderTrack>
    </Slider>
  );
}

/** Hear a tune, then set speed and loudness to match or change it. */
export function SoundMix({
  label,
  clip,
  value,
  onChange,
  notes = NOTES,
  muted = false,
  locked = false,
  className,
}: SoundMixProps) {
  const timers = React.useRef<ReturnType<typeof setTimeout>[]>([]);
  const [beat, setBeat] = React.useState<{ who: "clip" | "mine"; n: number } | null>(null);
  const stop = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  React.useEffect(() => stop, []);
  const play = (who: "clip" | "mine", { tempo, volume }: MixSetting) => {
    stop();
    const gap = 60_000 / tempo;
    notes.forEach((f, n) => {
      timers.current.push(
        setTimeout(() => {
          setBeat({ who, n });
          if (!muted) playTone(f, gap * 0.8, volume);
        }, n * gap),
      );
    });
    timers.current.push(setTimeout(() => setBeat(null), notes.length * gap));
  };
  const drawn = (who: "clip" | "mine", { volume }: MixSetting) =>
    muted && (
      <span aria-hidden className="flex size-12 items-center justify-center">
        <span
          data-pulse={beat?.who === who ? beat.n : undefined}
          className={cn("rounded-pill", beat?.who === who && beat.n % 2 === 0 ? "bg-info" : "bg-muted-foreground")}
          style={{ width: `${12 + volume * 36}px`, height: `${12 + volume * 36}px` }}
        />
      </span>
    );
  return (
    <section aria-label={label} className={cn("grid max-w-md min-w-0 gap-4", className)}>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" onClick={() => play("clip", clip)}>
          <Play aria-hidden className="size-4" /> Hear the clip
        </Button>
        {drawn("clip", clip)}
        <Button variant="outline" onClick={() => play("mine", value)}>
          <Play aria-hidden className="size-4" /> Hear mine
        </Button>
        {drawn("mine", value)}
      </div>
      <Control
        label="Speed (beats a minute)"
        value={value.tempo}
        minValue={60}
        maxValue={200}
        step={5}
        isDisabled={locked}
        onChange={(tempo) => onChange({ ...value, tempo })}
      />
      <Control
        label="Loudness (out of 100)"
        value={Math.round(value.volume * 100)}
        minValue={5}
        maxValue={100}
        step={5}
        isDisabled={locked}
        onChange={(loud) => onChange({ ...value, volume: loud / 100 })}
      />
    </section>
  );
}
