// Short everyday sounds made with Web Audio, for rounds where the sound is the question (`heard_count`) and for a throw.
// Synthesised rather than shipped as clips because:
// - No file to fetch, no licence to check, and the same on every machine.
// - A clap, a stamp and a knock must be told apart by ear: a clap is a bright burst of noise, a stamp a low thud with a
//   little grit, a knock a short wooden ring.
// - Times are scheduled on the audio clock, so a busy page cannot bunch two sounds into one.

/** The sounds there are. */
export type EffectSound = "clap" | "stamp" | "knock";

let shared: AudioContext | null = null;

function context(): AudioContext | null {
  if (typeof AudioContext === "undefined") return null;
  try {
    shared ??= new AudioContext();
    return shared;
  } catch {
    return null;
  }
}

function burst(audio: AudioContext, at: number, seconds: number, hz: number, q: number, level: number) {
  const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * seconds), audio.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 7;
  for (let i = 0; i < data.length; i++) {
    seed = (seed * 16807) % 2147483647;
    data[i] = (seed / 2147483647) * 2 - 1;
  }
  const source = audio.createBufferSource();
  source.buffer = buffer;
  const filter = audio.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = hz;
  filter.Q.value = q;
  const gain = audio.createGain();
  gain.gain.setValueAtTime(level, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + seconds);
  source.connect(filter).connect(gain).connect(audio.destination);
  source.start(at);
  return source;
}

function thud(audio: AudioContext, at: number, seconds: number, from: number, to: number, level: number) {
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + seconds);
  gain.gain.setValueAtTime(level, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + seconds);
  osc.connect(gain).connect(audio.destination);
  osc.start(at);
  osc.stop(at + seconds + 0.02);
  return osc;
}

function sound(audio: AudioContext, kind: EffectSound, at: number, kept: AudioScheduledSourceNode[]) {
  const parts: (() => AudioScheduledSourceNode)[] =
    kind === "clap"
      ? [() => burst(audio, at, 0.03, 1500, 1, 0.7), () => burst(audio, at + 0.012, 0.12, 1200, 0.8, 0.9)]
      : kind === "stamp"
        ? [() => thud(audio, at, 0.18, 140, 55, 0.9), () => burst(audio, at, 0.08, 300, 0.7, 0.5)]
        : [() => thud(audio, at, 0.09, 620, 430, 0.6), () => burst(audio, at, 0.03, 900, 6, 0.8)];
  return parts.map((make) => {
    const node = make();
    kept.push(node);
    return node;
  });
}

/** Sounds now being played. */
export type Playing = { stop: () => void };

/**
 * Play `kind` once at each of `times` (ms from now). `onEnd` is called when the last of them has sounded, `onFail` when
 * they never will (the browser would not start its audio). `null` when this browser cannot make sound, so the caller can
 * say so rather than show a picture instead.
 */
export function playSounds(
  kind: EffectSound,
  times: readonly number[],
  onEnd?: () => void,
  onFail?: () => void,
): Playing | null {
  const audio = context();
  if (!audio) return null;
  const nodes: AudioScheduledSourceNode[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  let over = false;
  const stop = () => {
    over = true;
    clearTimeout(timer);
    for (const node of nodes) {
      try {
        node.stop();
      } catch {
        // Already over.
      }
    }
  };
  const fail = () => {
    if (over) return;
    stop();
    onFail?.();
  };
  try {
    if (audio.state !== "running") audio.resume().catch(fail);
    const start = audio.currentTime + 0.05;
    let left = 0;
    // The sources say when they are done: a clock would also count time the audio stood still.
    const ended = () => {
      if (--left > 0 || over) return;
      over = true;
      clearTimeout(timer);
      onEnd?.();
    };
    for (const ms of times)
      for (const node of sound(audio, kind, start + ms / 1000, nodes)) {
        left++;
        node.onended = ended;
      }
    timer = setTimeout(fail, Math.max(0, ...times) + 2000);
    return { stop };
  } catch {
    stop();
    return null;
  }
}
