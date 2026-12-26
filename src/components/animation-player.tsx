import * as React from "react";
import { cn } from "../lib/utils";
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
/** Seconds of the take used from its attack, and faded at its end. */
const TAKE = 0.6;
const FADE = 0.08;

const POLICY = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:";

function frameDocument(svg: string) {
  const still = svg.replace(/@media\s*\(\s*prefers-reduced-motion[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, "");
  return (
    `<!doctype html><meta http-equiv="Content-Security-Policy" content="${POLICY}">` +
    `<style>html,body{margin:0;height:100%;overflow:hidden}body>svg{display:block;width:100%;height:100%}</style>${still}`
  );
}

/** Width over height, from the drawing's `viewBox`; square when it has none. */
function shape(svg: string) {
  const box = /<svg\b[^>]*?\bviewBox\s*=\s*["']\s*[-\d.e]+[\s,]+[-\d.e]+[\s,]+([\d.e]+)[\s,]+([\d.e]+)/i.exec(svg);
  const ratio = box ? Number(box[1]) / Number(box[2]) : 1;
  return Number.isFinite(ratio) && ratio > 0 ? ratio : 1;
}

/** How one hit of `speed` sounds beside the hardest: its level, the low-pass cutoff in Hz and the playback rate. */
function voice(speed: number, hardest: number) {
  const strength = hardest > 0 ? Math.min(Math.max(speed / hardest, 0), 1) : 0;
  return { level: 0.9 * strength ** 1.3, cutoff: 1500 + 9000 * strength ** 2, rate: 1 + 0.08 * (1 - strength) };
}

type Take = { buffer: AudioBuffer; start: number; peak: number };

/** Where the take's attack is and how loud it gets. */
function measure(buffer: AudioBuffer): Take {
  const samples = buffer.getChannelData(0);
  let peak = 0;
  for (const s of samples) peak = Math.max(peak, Math.abs(s));
  const first = samples.findIndex((s) => Math.abs(s) > 0.2 * peak);
  return { buffer, start: Math.max(0, first / buffer.sampleRate - 0.004), peak: peak || 1 };
}

/** Loads the take once there is one, and gives back what makes the context ready from a press. */
function useTake(url: string | undefined) {
  const context = React.useRef<AudioContext | null>(null);
  const [take, setTake] = React.useState<Take | null>(null);
  React.useEffect(() => {
    if (!url || typeof window.AudioContext !== "function") return;
    const audio = new AudioContext();
    context.current = audio;
    const stop = new AbortController();
    // A take that cannot be had leaves the player silent; the picture is what was asked for.
    fetch(url, { signal: stop.signal })
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((bytes) => audio.decodeAudioData(bytes))
      .then((buffer) => !stop.signal.aborted && setTake(measure(buffer)))
      .catch(() => {});
    return () => {
      stop.abort();
      setTake(null);
      context.current = null;
      void audio.close();
    };
  }, [url]);
  const wake = React.useCallback(() => void context.current?.resume(), []);
  return { context, take, wake };
}

/** Queues the hits from `time` on and gives back what silences them. */
function schedule(audio: AudioContext, take: Take, impacts: readonly AnimationImpact[], time: number, speed: number) {
  const hardest = Math.max(0, ...impacts.map((h) => h.speed));
  const sources = impacts
    .filter((h) => h.t >= time - 0.02)
    .map((hit) => {
      const { level, cutoff, rate } = voice(hit.speed, hardest);
      const when = audio.currentTime + Math.max(0, hit.t - time) / speed;
      const length = Math.min(TAKE, take.buffer.duration - take.start) / rate;
      const source = audio.createBufferSource();
      source.buffer = take.buffer;
      source.playbackRate.value = rate;
      const tone = audio.createBiquadFilter();
      tone.type = "lowpass";
      tone.frequency.value = cutoff;
      const gain = audio.createGain();
      gain.gain.setValueAtTime(level / take.peak, when);
      gain.gain.setValueAtTime(level / take.peak, when + Math.max(0, length - FADE));
      gain.gain.linearRampToValueAtTime(0, when + length);
      source.connect(tone).connect(gain).connect(audio.destination);
      source.start(when, take.start);
      source.stop(when + length);
      return source;
    });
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
