import * as React from "react";
import { Ear } from "lucide-react";
import { Button as AriaButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { Button } from "./button";

// A big button the child taps at the moment they hear a target in a sentence read aloud (issue #539, Flashtap's story
// rounds): a swapped word, a sound word ("plink"), a word that starts with a sound. Checked first: `BeatTap` (#501) taps on
// beats, which are evenly spaced and the same for every round, and these targets are words at times the audio gives;
// `StoryReader` and `useMediaElement` supply the word times and the clock but have no tap. So this is the tap and the
// judging, with the clock handed in (`now`, in seconds: the audio's `currentTime`), so it works with any audio the app plays.
// Shaped that way because:
// - Judging is a pure function, `judgeTap`: a tap is a hit on a target word when it falls from that word's start to a
//   tolerance after its end (default 0.6 s), because a child hears a word and then reacts; a hit after the word's end is
//   `late`, drawn to the app as a fact, not a fault. A tap that hits no target is a miss on the sentence (`wordId: null`),
//   `early` when it was within half a second before a target began, so the app can say "wait for it".
// - `summarise` turns the taps into `hits` (targets tapped), `misses` (targets not) and `extras` (taps that hit nothing),
//   and the first extra is forgiven by default (`forgiveExtras`): a child's first accidental tap is practice, not a
//   mistake, and counting it makes an anxious child tap less. The summary is reported once, when the sentence is `done`.
// - Timing is unfair to some children and some devices (a slow Bluetooth speaker puts the sound a quarter of a second
//   late), so `stepMode` replaces the clock: the sentence is played a word at a time (`onSayWord`, the app's speech or clip)
//   with Yes and No for each ("is that the word?"), and the same summary comes out. The app picks the mode, per child.
// - A real button, Space and Enter, pressed on press-start rather than release so the moment is the one the child chose;
//   each tap pulses a ring (`data-pulse`), drawn as a ring and not motion, so it reads under reduced motion.
// - The text can be hidden by the app (it is not drawn here at all): this is the listening-only round's control.

/** One word's time in the audio, in seconds. */
export type ListenWord = { id: string; start: number; end: number };

/** How one tap was judged. */
export type TapJudgement = {
  /** The target word it hit, or null when it hit none. */
  wordId: string | null;
  /** It hit, after the word had ended. */
  late: boolean;
  /** It hit nothing, but a target was about to begin (within `earlyWithin`). */
  early: boolean;
};

/** The default time after a word's end that a tap still counts as for it, in seconds. */
export const TAP_AFTER = 0.6;
/** A miss within this long before a target starts is `early`. */
const EARLY_WITHIN = 0.5;

/** Judges a tap at `time` seconds against the target words: a hit from a target's start to `after` seconds past its end. */
export function judgeTap(
  time: number,
  words: readonly ListenWord[],
  targets: readonly string[],
  after: number = TAP_AFTER,
): TapJudgement {
  // A target being spoken now wins over an earlier target's grace window.
  const hit =
    words.find((w) => targets.includes(w.id) && time >= w.start && time <= w.end) ??
    words.find((w) => targets.includes(w.id) && time > w.end && time <= w.end + after);
  if (hit) return { wordId: hit.id, late: time > hit.end, early: false };
  const coming = words.some((w) => targets.includes(w.id) && w.start > time && w.start - time <= EARLY_WITHIN);
  return { wordId: null, late: false, early: coming };
}

/** How a sentence went. */
export type ListenSummary = { hits: string[]; misses: string[]; extras: number };

/** Counts the taps: the targets hit, the targets not hit and the taps that hit nothing (less the first, if `forgiveExtras`). */
export function summarise(
  taps: readonly TapJudgement[],
  targets: readonly string[],
  forgiveExtras = true,
): ListenSummary {
  const hits = targets.filter((t) => taps.some((k) => k.wordId === t));
  const stray = taps.filter((k) => k.wordId === null).length;
  return {
    hits,
    misses: targets.filter((t) => !hits.includes(t)),
    extras: Math.max(0, stray - (forgiveExtras && stray > 0 ? 1 : 0)),
  };
}

/** Props of `ListenTap`. */
export type ListenTapProps = {
  /** Names the round: "Tap when you hear the odd word". */
  label: string;
  /** The words of the sentence being read, with their times. */
  words: readonly ListenWord[];
  /** The ids of the words that should be tapped. */
  targets: readonly string[];
  /** The audio's current time in seconds, read at each tap (`media.currentTime`). Not needed in `stepMode`. */
  now?: () => number;
  /** Seconds after a target's end a tap still counts. Default 0.6. */
  after?: number;
  /** A tap was made, and how it was judged. */
  onTap?: (judgement: TapJudgement) => void;
  /** The sentence is over: report `summarise` once. Change the component's `key` for the next sentence. */
  done?: boolean;
  onSummary?: (summary: ListenSummary) => void;
  /** Do not count the first tap that hit nothing. Default true. */
  forgiveExtras?: boolean;
  /** Word by word with Yes and No, for a child or a device where timing is unfair. */
  stepMode?: boolean;
  /** Step mode: play one word. */
  onSayWord?: (id: string) => void;
  /** Words for the controls. */
  labels: { tap: string; yes: string; no: string; hear: string };
  className?: string;
};

/** A big tap button for a word heard in a sentence, judged by when the tap falls; or, in step mode, a Yes and No for each word in turn. */
export function ListenTap({
  label,
  words,
  targets,
  now,
  after = TAP_AFTER,
  onTap,
  done = false,
  onSummary,
  forgiveExtras = true,
  stepMode = false,
  onSayWord,
  labels: w,
  className,
}: ListenTapProps) {
  if (!stepMode && now === undefined) throw new RangeError("`now` is needed unless `stepMode`");
  const taps = React.useRef<TapJudgement[]>([]);
  const [pulse, setPulse] = React.useState(false);
  const [step, setStep] = React.useState(0);
  const reported = React.useRef(false);
  const latest = React.useRef({ onSummary, targets, forgiveExtras });
  latest.current = { onSummary, targets, forgiveExtras };

  const finished = done || (stepMode && step >= words.length);
  React.useEffect(() => {
    if (!finished || reported.current) return;
    reported.current = true;
    const l = latest.current;
    l.onSummary?.(summarise(taps.current, l.targets, l.forgiveExtras));
  }, [finished]);
  React.useEffect(() => {
    if (!pulse) return;
    const t = setTimeout(() => setPulse(false), 250);
    return () => clearTimeout(t);
  }, [pulse]);

  const record = (j: TapJudgement) => {
    taps.current.push(j);
    setPulse(true);
    onTap?.(j);
  };
  const current = stepMode && !done ? words[step] : undefined;

  return (
    <section aria-label={label} className={cn("grid min-w-0 justify-items-center gap-4", className)}>
      {stepMode ? (
        current && (
          <div className="grid justify-items-center gap-3">
            <Button variant="outline" size="lg" onClick={() => onSayWord?.(current.id)}>
              <Ear aria-hidden />
              {w.hear}
            </Button>
            <div className="flex gap-3">
              <Button
                variant="default"
                size="lg"
                onClick={() => {
                  record({ wordId: targets.includes(current.id) ? current.id : null, late: false, early: false });
                  setStep(step + 1);
                }}
              >
                {w.yes}
              </Button>
              <Button variant="outline" size="lg" onClick={() => setStep(step + 1)}>
                {w.no}
              </Button>
            </div>
          </div>
        )
      ) : (
        <AriaButton
          isDisabled={done}
          data-pulse={pulse || undefined}
          onPressStart={() => record(judgeTap(now!(), words, targets, after))}
          className="type-title grid min-h-32 w-full max-w-sm cursor-pointer place-items-center gap-1 rounded-overlay border-4 border-primary bg-primary text-primary-foreground outline-offset-2 transition-state press focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-default disabled:opacity-50 data-[pulse]:ring-8 data-[pulse]:ring-ring"
        >
          <Ear aria-hidden className="size-10" />
          {w.tap}
        </AriaButton>
      )}
    </section>
  );
}
