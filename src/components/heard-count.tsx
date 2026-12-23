import * as React from "react";
import { Play } from "lucide-react";
import { playSounds, type EffectSound, type Playing } from "../lib/sound-effects";
import { cn } from "../lib/utils";
import { Alert } from "./alert";
import { Button } from "./button";
import { judged, type ListBoardProps } from "./list-parts";
import { CheckRow, DigitBox, useBoardValue } from "./rule-parts";
import { SayAgain } from "./say-again";
import { WriteNumber } from "./write-number";

// Hear claps, stamps or knocks and write how many, or how many more or fewer (`strata.maths.heard_count@1`, MEP
// `other-interactions`). Shaped that way because:
// - The sound is the question: nothing on screen counts, lights or moves with it, and `times_ms` is never drawn.
// - The box opens after one whole play. A play cut off (the app hidden) does not count and starts again from the first.
// - With no sound there is no round: the board says so and never draws the claps instead.

/** `strata.maths.heard_count@1` stimulus payload. */
export type HeardCountStimulus = {
  kind: "heard_count";
  sound: EffectSound;
  times_ms: readonly number[];
  needs_sound?: boolean;
  prompt: string;
};

/** The response `check()` reads. */
export type HeardCountResponse = { heard: number | null };

type Props = ListBoardProps<HeardCountStimulus, HeardCountResponse> & {
  /** Sound cannot be made here, so the app should skip the round. */
  onUnavailable?: () => void;
};

function Board({
  stimulus: s,
  value,
  onChange,
  onSubmit,
  onUnavailable,
  verdict,
  disabled = false,
  label,
  className,
}: Props) {
  const [response, set] = useBoardValue<HeardCountResponse>(value, () => ({ heard: null }), onChange);
  const [state, setState] = React.useState<"ready" | "playing" | "heard" | "unavailable">(
    value?.heard != null ? "heard" : "ready",
  );
  const [wasHeard, setWasHeard] = React.useState(value?.heard != null);
  const playing = React.useRef<Playing | null>(null);
  const { off } = judged(verdict, disabled);
  React.useEffect(() => {
    const hidden = () => {
      if (document.visibilityState !== "hidden" || !playing.current) return;
      playing.current.stop();
      playing.current = null;
      setState("ready");
    };
    document.addEventListener("visibilitychange", hidden);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      playing.current?.stop();
    };
  }, []);
  const unavailable = () => {
    playing.current = null;
    // Once heard, a replay that fails takes nothing away.
    if (wasHeard) return setState("heard");
    setState("unavailable");
    onUnavailable?.();
  };
  const play = () => {
    playing.current?.stop();
    playing.current = playSounds(
      s.sound,
      s.times_ms,
      () => {
        playing.current = null;
        setWasHeard(true);
        setState("heard");
      },
      unavailable,
    );
    if (playing.current) setState("playing");
    else unavailable();
  };
  const boxOff = off || !wasHeard;
  return (
    <div
      role="group"
      aria-label={label ?? s.prompt}
      className={cn("flex w-full flex-col items-center gap-4", className)}
    >
      <div className="flex items-center gap-2">
        <SayAgain text={s.prompt} />
        <p className="type-heading">{s.prompt}</p>
      </div>
      {state === "unavailable" ? (
        <Alert tone="warning" announce>
          Sound is not available here, so this one cannot be played.
        </Alert>
      ) : (
        <>
          <Button size="lg" variant="outline" disabled={state === "playing" || disabled} onPress={play}>
            <Play aria-hidden />
            {state === "playing" ? "Playing…" : wasHeard ? "Play again" : "Play"}
          </Button>
          <DigitBox label="Your number" value={response.heard} disabled={boxOff} onValue={(heard) => set({ heard })} />
          <WriteNumber
            into={boxOff ? null : "Your number"}
            disabled={boxOff}
            onUse={(digits) => set({ heard: Number(digits) })}
          />
          <CheckRow value={response} onSubmit={onSubmit} disabled={off || response.heard === null} />
        </>
      )}
    </div>
  );
}

/** Listen, then write how many were heard. */
export function HeardCountBoard(props: Props) {
  return <Board key={JSON.stringify(props.stimulus)} {...props} />;
}
