import * as React from "react";
import { Play, Volume2 } from "lucide-react";
import { Button as AriaButton, ToggleButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { Button } from "./button";

// Music pieces for a child's lessons (issue #501): a beat grid to make a rhythm or tune, tapping along to a pulse, and
// comparing sounds (higher, louder, longer). Shaped that way because:
// - Sound comes from one small helper, `playTone`, over Web Audio with no dependency. With no `AudioContext` (a test, a
//   browser that refuses) it does nothing and returns false, so nothing breaks; a lesson must never depend on sound alone,
//   so every sound has a drawn twin: a lit step, a lit beat, a rung whose height is its pitch and whose width is its
//   loudness. Sound off is the app's (`muted` on each piece), and the drawing stays.
// - The app owns state (`steps`, `taps`, the pick) and the check (strata-python `exercises.check_beat`); the pieces draw,
//   play and report. React Aria's `ToggleButton` gives each grid cell its keyboard, focus and `selected` state.
// - Nothing moves for its own sake: the playing step is a colour change, so reduced motion needs no special case.
// - Names are words ("Beat 3, on", "Sound 2, high and loud"), not colours, and theme roles only.

let shared: AudioContext | null = null;

/** Play one tone (Web Audio sine); false when this browser has no audio or the context refuses. Volume 0 to 1, length in ms. */
export function playTone(frequency: number, ms = 400, volume = 0.3): boolean {
  return startTone(frequency, ms, volume) !== null;
}

/** `playTone`, handing back what silences the note before it ends. */
function startTone(frequency: number, ms: number, volume: number): (() => void) | null {
  try {
    const Ctx = typeof AudioContext === "undefined" ? undefined : AudioContext;
    if (!Ctx) return null;
    shared ??= new Ctx();
    const osc = shared.createOscillator();
    const gain = shared.createGain();
    const now = shared.currentTime;
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(Math.max(0, Math.min(1, volume)), now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + ms / 1000);
    osc.connect(gain).connect(shared.destination);
    osc.start(now);
    osc.stop(now + ms / 1000 + 0.05);
    return () => osc.stop();
  } catch {
    return null;
  }
}

/** One row of a `StepSequencer`: a name, and the pitch it plays. */
export type SequencerRow = { label: string; frequency: number };

/** Props of `StepSequencer`. */
export type StepSequencerProps = {
  /** Names the grid: "Make a rhythm". Required. */
  label: string;
  /** The rows (a drum, a note), top to bottom; one row makes a rhythm. */
  rows: readonly SequencerRow[];
  /** What is on: `steps[row][step]`. The app owns it. */
  steps: readonly (readonly boolean[])[];
  onChange: (steps: boolean[][]) => void;
  /** The step playing now (lit), or `null`; the app runs its own clock. */
  active?: number | null;
  /** Play a step's sounds when it is switched on, so a child hears what they made. */
  muted?: boolean;
  /** A Play control, shown only when given. */
  onPlay?: () => void;
  playLabel?: string;
  className?: string;
};

/** A grid of beats to switch on and off, with its sounds and a lit step as the picture of time. */
export function StepSequencer({
  label,
  rows,
  steps,
  onChange,
  active = null,
  muted = false,
  onPlay,
  playLabel = "Play",
  className,
}: StepSequencerProps) {
  const count = steps[0]?.length ?? 0;
  if (rows.length === 0 || steps.length !== rows.length || steps.some((r) => r.length !== count) || count === 0)
    throw new RangeError("StepSequencer needs a row of steps for each row");
  const toggle = (r: number, s: number) => {
    const next = steps.map((row) => [...row]);
    next[r]![s] = !next[r]![s];
    if (next[r]![s] && !muted) playTone(rows[r]!.frequency, 250);
    onChange(next);
  };
  return (
    <div role="group" aria-label={label} className={cn("flex flex-col gap-2", className)}>
      {rows.map((row, r) => (
        <div key={row.label} role="group" aria-label={row.label} className="flex items-center gap-1">
          <span className="type-caption w-16 shrink-0 text-muted-foreground">{row.label}</span>
          {Array.from({ length: count }, (_, s) => (
            <ToggleButton
              key={s}
              isSelected={steps[r]![s]}
              onChange={() => toggle(r, s)}
              aria-label={`${row.label}, beat ${s + 1}, ${steps[r]![s] ? "on" : "off"}`}
              data-active={active === s ? "" : undefined}
              className={cn(
                "transition-state press h-(--control-h) min-w-10 flex-1 rounded-control border border-border bg-surface",
                s % 4 === 0 && "border-l-2 border-l-foreground",
                "selected:bg-primary selected:text-primary-foreground",
                active === s && "ring-2 ring-info",
              )}
            />
          ))}
        </div>
      ))}
      {onPlay ? (
        <Button variant="outline" onClick={onPlay} className="self-start">
          <Play aria-hidden className="size-4" /> {playLabel}
        </Button>
      ) : null}
    </div>
  );
}

/** How each tap landed against its beat: its offset in ms (negative early) and whether it was within `tolerance`. */
export type TapScore = { beat: number; offset: number | null; hit: boolean };

/** Score taps against a pulse: each beat takes the nearest unused tap within `tolerance` ms; pure, so the app can check it too. */
export function scoreTaps(taps: readonly number[], pulse: number, beats: number, tolerance = pulse / 4): TapScore[] {
  if (!(pulse > 0) || beats < 1) throw new RangeError("scoreTaps needs a pulse over 0 and at least one beat");
  const used = new Set<number>();
  return Array.from({ length: beats }, (_, beat) => {
    const due = beat * pulse;
    let best = -1;
    taps.forEach((t, i) => {
      if (
        !used.has(i) &&
        Math.abs(t - due) <= tolerance &&
        (best < 0 || Math.abs(t - due) < Math.abs(taps[best]! - due))
      )
        best = i;
    });
    if (best < 0) return { beat, offset: null, hit: false };
    used.add(best);
    return { beat, offset: Math.round(taps[best]! - due), hit: true };
  });
}

/** Props of `BeatTap`. */
export type BeatTapProps = {
  /** Names the exercise: "Tap with the beat". Required. */
  label: string;
  /** Milliseconds between beats. */
  pulse: number;
  /** How many beats. */
  beats: number;
  /** The learner pressed Start; the app gets the taps (ms from the first beat) when the last beat has passed. */
  onFinish: (taps: number[]) => void;
  muted?: boolean;
  startLabel?: string;
  tapLabel?: string;
  className?: string;
};

/** A pulse you tap along to: the beats light in turn (and click unless `muted`), and each tap is timed against the first beat. */
export function BeatTap({
  label,
  pulse,
  beats,
  onFinish,
  muted = false,
  startLabel = "Start",
  tapLabel = "Tap",
  className,
}: BeatTapProps) {
  const [current, setCurrent] = React.useState<number | null>(null);
  const [running, setRunning] = React.useState(false);
  const taps = React.useRef<number[]>([]);
  const t0 = React.useRef(0);
  const finish = React.useRef(onFinish);
  finish.current = onFinish;
  // `muted` is read when a sound is made, never an effect dependency: switching it mid-run must not restart the clock.
  const quiet = React.useRef(muted);
  quiet.current = muted;
  React.useEffect(() => {
    if (!running) return;
    let beat = 0;
    t0.current = performance.now();
    const step = () => {
      setCurrent(beat);
      if (!quiet.current) playTone(beat === 0 ? 880 : 660, 80);
      beat += 1;
    };
    step();
    const id = setInterval(() => {
      if (beat >= beats) {
        clearInterval(id);
        setRunning(false);
        setCurrent(null);
        finish.current([...taps.current]);
        return;
      }
      step();
    }, pulse);
    return () => clearInterval(id);
  }, [running, pulse, beats]);
  return (
    <div role="group" aria-label={label} className={cn("flex flex-col items-start gap-3", className)}>
      <ol aria-label="Beats" className="flex gap-2">
        {Array.from({ length: beats }, (_, i) => (
          <li
            key={i}
            aria-label={`Beat ${i + 1}${current === i ? ", now" : ""}`}
            className={cn("size-8 rounded-pill border border-border", current === i ? "bg-primary" : "bg-surface")}
          />
        ))}
      </ol>
      <div className="flex gap-2">
        <Button
          variant="outline"
          disabled={running}
          onClick={() => {
            taps.current = [];
            setRunning(true);
          }}
        >
          {startLabel}
        </Button>
        <AriaButton
          isDisabled={!running}
          // The moment of the press, not of its release (`onPress` fires on release, late by however long it was held).
          onPressStart={() => {
            taps.current.push(Math.round(performance.now() - t0.current));
            if (!quiet.current) playTone(440, 60, 0.15);
          }}
          className="transition-state press h-(--control-h) rounded-control bg-primary px-6 text-primary-foreground disabled:opacity-50"
        >
          {tapLabel}
        </AriaButton>
      </div>
    </div>
  );
}

/** One sound to compare: one note, or `beats` of it starting `gap` ms apart (how fast it goes). */
export type LadderTone = { key: string; frequency: number; volume: number; ms: number; beats?: number; gap?: number };

/** Props of `PitchLadder`. */
export type PitchLadderProps = {
  /** Names the question: "Which sound is higher?". Required. */
  label: string;
  tones: readonly LadderTone[];
  /** The learner chose a sound. */
  onPick: (key: string) => void;
  /** Which are picked, right or wrong once the app has checked; default all open. */
  state?: (key: string) => "open" | "picked" | "right" | "wrong";
  /** Words for the states. */
  marks: { picked: string; right: string; wrong: string };
  muted?: boolean;
  /** Names the Hear button ("Hear sound 2"); default "Hear". */
  hearLabel?: string;
  locked?: boolean;
  /** The question is answered by listening: no rung is drawn and no name says what a sound is like, so neither gives it away. */
  byEar?: boolean;
  className?: string;
};

const pitchWords = (f: number) => (f >= 700 ? "high" : f >= 350 ? "middle" : "low");
const durationWords = (ms: number, longest: number) =>
  ms >= longest * 0.75 ? "long" : ms >= longest * 0.4 ? "medium length" : "short";
const loudWords = (v: number) => (v >= 0.5 ? "loud" : v >= 0.2 ? "medium" : "quiet");

/** Sounds side by side: each is heard (a button) and drawn (height for pitch, width for loudness and length, a dot a beat for speed), then one is picked. */
export function PitchLadder({
  label,
  tones,
  onPick,
  state,
  marks,
  muted = false,
  hearLabel = "Hear",
  locked = false,
  byEar = false,
  className,
}: PitchLadderProps) {
  if (tones.length < 2) throw new RangeError("PitchLadder needs at least two sounds");
  const lo = Math.min(...tones.map((t) => t.frequency));
  const hi = Math.max(...tones.map((t) => t.frequency));
  const longest = Math.max(...tones.map((t) => t.ms));
  // The note sounding and the beats still to come of the sound last asked for: another Hear, or muting, ends them.
  const due = React.useRef<ReturnType<typeof setTimeout>[]>([]);
  const sounding = React.useRef<(() => void) | null>(null);
  const stop = () => {
    due.current.splice(0).forEach(clearTimeout);
    sounding.current?.();
    sounding.current = null;
  };
  React.useEffect(() => stop, []);
  React.useEffect(() => {
    if (muted) stop();
  }, [muted]);
  const hear = ({ frequency, ms, volume, beats = 1, gap = ms }: LadderTone) => {
    stop();
    if (muted) return;
    const beat = () => (sounding.current = startTone(frequency, ms, volume));
    beat();
    for (let n = 1; n < beats; n++) due.current.push(setTimeout(beat, n * gap));
  };
  // Speed is told only where the sounds differ in it.
  const gaps = tones.map((t) => t.gap ?? t.ms);
  const speedWords = (gap: number) => {
    const [fast, slow] = [Math.min(...gaps), Math.max(...gaps)];
    return fast === slow || !tones.some((t) => (t.beats ?? 1) > 1)
      ? ""
      : `, ${gap === fast ? "fast" : gap === slow ? "slow" : "medium speed"}`;
  };
  return (
    <div role="group" aria-label={label} className={cn("flex flex-wrap items-end gap-4", className)}>
      {tones.map((t, i) => {
        const st = state?.(t.key) ?? "open";
        const name = `Sound ${i + 1}`;
        const height = hi === lo ? 50 : 20 + (80 * (t.frequency - lo)) / (hi - lo);
        return (
          <div key={t.key} data-state={st} className="flex flex-col items-center gap-2">
            {byEar ? null : (
              <div className="flex h-28 items-end">
                <div
                  aria-hidden
                  data-rung
                  style={{
                    height: `${height}%`,
                    width: `${Math.round(8 + 32 * (t.ms / longest))}px`,
                    opacity: 0.35 + 0.65 * Math.min(1, t.volume),
                  }}
                  className="rounded-control bg-primary"
                />
              </div>
            )}
            {byEar || (t.beats ?? 1) < 2 ? null : (
              // A dot for each beat, as far apart as the beats come.
              <div aria-hidden data-beats className="flex" style={{ gap: `${Math.round((t.gap ?? t.ms) / 40)}px` }}>
                {Array.from({ length: t.beats as number }, (_, n) => (
                  <span key={n} className="size-2 rounded-full bg-primary" />
                ))}
              </div>
            )}
            <Button variant="outline" onClick={() => hear(t)} aria-label={`${hearLabel} ${name.toLowerCase()}`}>
              <Volume2 aria-hidden className="size-4" /> {name}
            </Button>
            <AriaButton
              isDisabled={locked}
              onPress={() => onPick(t.key)}
              aria-label={`Pick ${name.toLowerCase()}${byEar ? "" : `, ${pitchWords(t.frequency)}, ${loudWords(t.volume)} and ${durationWords(t.ms, longest)}${speedWords(t.gap ?? t.ms)}`}${st === "open" ? "" : `: ${marks[st]}`}`}
              className={cn(
                "transition-state press rounded-control border px-4 py-2",
                st === "picked" && "border-info bg-info-subtle",
                st === "right" && "border-success bg-success-subtle",
                st === "wrong" && "border-danger bg-danger-subtle",
              )}
            >
              {st === "open" ? "Pick" : marks[st]}
            </AriaButton>
          </div>
        );
      })}
    </div>
  );
}
