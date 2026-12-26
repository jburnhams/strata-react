import * as React from "react";
import { cn } from "../lib/utils";
import { frameDocument, shape } from "./animation-frame";
import { strike, useTake, type Take } from "./animation-sound";
import { TimelinePlayer } from "./timeline-player";
import { useTimeline } from "./use-timeline";

// A drawing that moves by itself (an SVG with CSS keyframes, as strata-etch bakes a bouncing ball or a swing) under the control
// bar a video has, with the sound of its impacts. Checked: `MediaPlayer` plays media files and `TimelinePlayer` draws the bar for a
// stage the app owns, so this is that player with the stage and the clock's sound written. React Aria has neither part. Shaped so:
// - The SVG sits in a sandboxed frame with no `allow-scripts` and a policy that loads nothing from elsewhere: it is a document the
//   app was sent, and its ids and `<style>` must not meet the page's. `allow-same-origin` is what lets the player reach its
//   animations (`getAnimations`), which are held paused and moved to the clock's time, so seek, step and speed are exact.
// - Its `prefers-reduced-motion` rules are taken out: nothing moves until play is pressed, which is the person asking for motion.
// - The sound is one take for every impact, as etch's video mixes it: a weaker hit is quieter, duller and a little higher. A
//   different take for a soft hit sounds like a different object. Speed changes when the hits land, not their pitch.

/** When something hit, in seconds from the start, and how fast (any unit; hits are compared with the hardest). */
export type AnimationImpact = { t: number; speed: number };

export type AnimationPlayerProps = {
  /** Names the player, the picture and the controls: "Beach ball bouncing". */
  label: string;
  /** The animated SVG's text. */
  svg: string;
  /** Seconds of one run. */
  duration: number;
  /** The hits to sound, from the baked motion. */
  impacts?: readonly AnimationImpact[];
  /** A recording of one hit (WAV or anything the browser decodes). Without it, or without Web Audio, the player is silent. */
  sound?: string;
  /** Start again at the end. Default false. */
  loop?: boolean;
  /** Keys legend under the bar. */
  legend?: boolean;
  className?: string;
};

const RATES = [0.25, 0.5, 1] as const;

/** Queues the hits from `time` on and gives back what silences them. */
function schedule(audio: AudioContext, take: Take, impacts: readonly AnimationImpact[], time: number, speed: number) {
  const hardest = Math.max(0, ...impacts.map((h) => h.speed));
  const sources = impacts
    .filter((h) => h.t >= time - 0.02)
    .map((hit) => strike(audio, take, hit.speed, hardest, Math.max(0, hit.t - time) / speed));
  return () => sources.forEach((s) => s.stop());
}
/** A moving drawing (an animated SVG) with a video's controls: play, seek, step, speed, and the sound of its impacts. */
export function AnimationPlayer({
  label,
  svg,
  duration,
  impacts = [],
  sound,
  loop = false,
  legend = false,
  className,
}: AnimationPlayerProps) {
  const [rate, setRate] = React.useState(1);
  const clock = useTimeline({ duration, rate, loop });
  const { context, take, wake } = useTake(sound);

  const frame = React.useRef<HTMLIFrameElement>(null);
  const [loaded, setLoaded] = React.useState(0);
  const document_ = React.useMemo(() => frameDocument(svg), [svg]);
  React.useLayoutEffect(() => {
    // At exactly the run's length a repeating animation is back at its start, so the end is held just short of it.
    const at = Math.min(clock.time, Math.max(0, clock.duration - 0.001)) * 1000;
    for (const animation of frame.current?.contentDocument?.getAnimations?.() ?? []) {
      animation.pause();
      animation.currentTime = at;
    }
  }, [clock.time, clock.duration, loaded, document_]);

  // Hits are queued when play starts, and again after anything that moves them: a new lap, another speed.
  const before = React.useRef(clock.time);
  const [lap, setLap] = React.useState(0);
  React.useEffect(() => {
    if (clock.playing && clock.time < before.current) setLap((n) => n + 1);
    before.current = clock.time;
  }, [clock.playing, clock.time]);
  const latest = React.useRef({ time: clock.time, impacts });
  latest.current = { time: clock.time, impacts };
  // By value: an app (or the default) may hand over a new array each render, which must not restart the queue.
  const hits = impacts.map((h) => `${h.t}:${h.speed}`).join();
  React.useEffect(() => {
    if (!clock.playing || !take || !context.current) return;
    return schedule(context.current, take, latest.current.impacts, latest.current.time, rate);
  }, [clock.playing, lap, rate, take, context, hits]);

  // A browser lets sound start from a press, so the context is woken in the press, not after it.
  const awake = {
    ...clock,
    play: () => {
      wake();
      clock.play();
    },
    toggle: () => {
      wake();
      clock.toggle();
    },
  };
  return (
    <TimelinePlayer
      clock={awake}
      label={label}
      rates={RATES}
      onRateChange={setRate}
      legend={legend}
      className={className}
      stage={
        <iframe
          ref={frame}
          title={label}
          sandbox="allow-same-origin"
          srcDoc={document_}
          tabIndex={-1}
          onLoad={() => setLoaded((n) => n + 1)}
          style={{ aspectRatio: shape(svg) }}
          className={cn("pointer-events-none block w-full rounded-surface border-0")}
        />
      }
    />
  );
}
