import * as React from "react";

// One take of a hit and how each hit of it sounds, shared by `AnimationPlayer` and `LivePlay`.

/** Seconds of the take used from its attack, and faded at its end. */
const TAKE = 0.6;
const FADE = 0.08;

/** How one hit of `speed` sounds beside the hardest: its level, the low-pass cutoff in Hz and the playback rate. */
export function voice(speed: number, hardest: number) {
  const strength = hardest > 0 ? Math.min(Math.max(speed / hardest, 0), 1) : 0;
  return { level: 0.9 * strength ** 1.3, cutoff: 1500 + 9000 * strength ** 2, rate: 1 + 0.08 * (1 - strength) };
}

export type Take = { buffer: AudioBuffer; start: number; peak: number };

/** Where the take's attack is and how loud it gets. */
function measure(buffer: AudioBuffer): Take {
  const samples = buffer.getChannelData(0);
  let peak = 0;
  for (const s of samples) peak = Math.max(peak, Math.abs(s));
  const first = samples.findIndex((s) => Math.abs(s) > 0.2 * peak);
  return { buffer, start: Math.max(0, first / buffer.sampleRate - 0.004), peak: peak || 1 };
}

/** Loads the take once there is one, and gives back what makes the context ready from a press. */
export function useTake(url: string | undefined) {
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

/** Plays the take once, `delay` seconds from now, as a hit of `speed` beside `hardest`. */
export function strike(audio: AudioContext, take: Take, speed: number, hardest: number, delay = 0) {
  const { level, cutoff, rate } = voice(speed, hardest);
  const when = audio.currentTime + delay;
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
}
