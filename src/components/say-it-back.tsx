import * as React from "react";
import { Mic, Square } from "lucide-react";
import { Button } from "./button";
import { InputLevel, useRecorder, type Recording } from "./recorder";
import { useObjectUrl } from "../lib/object-url";
import type { Microphone } from "../lib/microphone";
import { cn } from "../lib/utils";

// A speaking round: the child hears a sentence (or sees picture cards in order) and says it, and what they said is checked
// against the target leniently (issue #540, Flashtap's story rounds). Checked first: `Recorder` and `AutoRecorder` record
// a take and show it, with no target; `SayAgain` and `SayPicture` say a sentence to the child, the other direction;
// `ReadAlong` is the child listening. What is new is the checking, so this is `useRecorder` plus a recogniser seam and a
// pure matcher. Shaped that way because:
// - The component does not own the recogniser. `recognise(recording)` is the app's (strata-python's or strata-models'
//   speech to text, or the browser's), and no audio leaves the page unless that function sends it. It returns the words
//   heard and a confidence; the component judges those against the target and nothing else.
// - `matchSpeech` is the policy, pure and tested apart from any audio: `exact` (the same words, ignoring case and
//   punctuation), `content-words` (the same once small words, "a", "the", "and", are set aside, and the heard text may have
//   more), and `edit-distance` (close enough by letters, for a recogniser that mishears a sound). Each gives `match`, `near`
//   (nearly: the child is asked to try once more) or `miss`, with a score the app can keep. A near miss after a second try
//   counts as a miss; the component never gives a child an endless loop.
// - It never blocks. If the microphone will not open or the recogniser throws, the round does not fail: the grown-up
//   states `Right` or `Not yet` (the same fallback as `OffScreenTask`), and the result says `grown-up`. A child's take can be
//   played back at any time.
// - `showHeard` draws what was heard (off for children, who should not be shown a recogniser's mistakes) and the app can
//   always read it from `onResult`.
// - Retell mode: `cards` are said in order, one take per card, each judged against that card's own target line; `onResult`
//   is called per card and `onDone` with all of them.
// - The microphone comes from `MicrophoneContext` as everywhere (`microphone` overrides it), and permission failures are
//   explained in the recorder's own words (`explainMicrophoneError`), in the `failed` state.

const SMALL_WORDS = new Set([
  "a",
  "an",
  "the",
  "and",
  "of",
  "to",
  "is",
  "was",
  "it",
  "in",
  "on",
  "he",
  "she",
  "they",
  "but",
  "so",
]);

const words = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s']/gu, " ")
    .split(/\s+/)
    .filter(Boolean);

function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0]!;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const keep = row[j]!;
      row[j] = Math.min(row[j]! + 1, row[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = keep;
    }
  }
  return row[b.length]!;
}

/** How speech is matched to its target. */
export type MatchPolicy =
  | { kind: "exact" }
  | { kind: "content-words"; ignore?: ReadonlySet<string> }
  | { kind: "edit-distance"; threshold?: number };

/** How a take matched: `match`, `near` (nearly, try again) or `miss`, and a score from 0 to 1. */
export type SpeechMatch = { outcome: "match" | "near" | "miss"; score: number };

/** Judges what was heard against the target by a policy; case and punctuation never matter. */
export function matchSpeech(
  target: string,
  heard: string,
  policy: MatchPolicy = { kind: "content-words" },
): SpeechMatch {
  const t = words(target);
  const h = words(heard);
  if (t.length === 0) throw new RangeError("a target needs words");
  if (policy.kind === "exact") {
    const same = t.join(" ") === h.join(" ");
    return { outcome: same ? "match" : "miss", score: same ? 1 : 0 };
  }
  if (policy.kind === "content-words") {
    const skip = policy.ignore ?? SMALL_WORDS;
    const need = t.filter((w) => !skip.has(w));
    const wanted = need.length > 0 ? need : t;
    // Each heard word answers one wanted word, so "go go" is not matched by a single "go".
    const heardLeft = [...h];
    const got = wanted.filter((w) => {
      const at = heardLeft.indexOf(w);
      if (at < 0) return false;
      heardLeft.splice(at, 1);
      return true;
    }).length;
    const score = got / wanted.length;
    return { outcome: score === 1 ? "match" : score >= 0.6 ? "near" : "miss", score };
  }
  const a = t.join(" ");
  const b = h.join(" ");
  const off = distance(a, b) / Math.max(a.length, b.length, 1);
  const limit = policy.threshold ?? 0.2;
  return { outcome: off <= limit ? "match" : off <= limit * 2 ? "near" : "miss", score: 1 - off };
}

/** What the recogniser gives back. */
export type Recognised = { text: string; confidence: number };

/** The result of one take. `grown-up` means the grown-up marked it, because the microphone or the recogniser could not. */
export type SayResult = {
  outcome: "match" | "near" | "miss" | "grown-up-right" | "grown-up-not-yet";
  heard: string | null;
  score: number | null;
  /** Takes made for this target. */
  attempts: number;
  recording: Recording | null;
  /** The card, in retell mode. */
  card?: string;
};

/** One card of a retell: a picture and the line to say for it. */
export type RetellCard = { id: string; label: string; picture?: React.ReactNode; target: string };

/** Props of `SayItBack`. */
export type SayItBackProps = {
  /** Names the round: "Say the sentence". */
  label: string;
  /** What to say (one sentence); or `cards` for a retell. */
  target?: string;
  cards?: readonly RetellCard[];
  /** Turns a take into words: the app's recogniser. */
  recognise: (recording: Recording) => Promise<Recognised>;
  /** How the words are matched; default `content-words`. */
  match?: MatchPolicy;
  /** Draw what was heard. Default false. */
  showHeard?: boolean;
  /** A take was judged (or the grown-up marked it). */
  onResult?: (result: SayResult) => void;
  /** Retell: every card has a result. */
  onDone?: (results: readonly SayResult[]) => void;
  /** The longest take, in seconds. Default 15. */
  maxSeconds?: number;
  /** Overrides the nearest `MicrophoneContext`. */
  microphone?: Microphone;
  /** Words for the controls and states. */
  labels: {
    record: string;
    stop: string;
    checking: string;
    match: string;
    near: string;
    miss: string;
    hear: string;
    grownUp: string;
    right: string;
    notYet: string;
  };
  className?: string;
};

/** Says a sentence (or retells picture cards) into the microphone and checks the words leniently against the target; never blocks on a failed microphone or recogniser. */
export function SayItBack({
  label,
  target,
  cards,
  recognise,
  match = { kind: "content-words" },
  showHeard = false,
  onResult,
  onDone,
  maxSeconds = 15,
  microphone,
  labels: w,
  className,
}: SayItBackProps) {
  if ((target === undefined) === (cards === undefined) || cards?.length === 0)
    throw new RangeError("give `target` or a non-empty `cards`, not both or neither");
  for (const line of cards ? cards.map((c) => c.target) : [target!])
    if (words(line).length === 0) throw new RangeError(`a target needs words, not "${line}"`);
  const recorder = useRecorder({ maxSeconds, microphone });
  const [index, setIndex] = React.useState(0);
  const [phase, setPhase] = React.useState<"idle" | "checking" | "near" | "done" | "grown-up">("idle");
  const [attempts, setAttempts] = React.useState(0);
  const [last, setLast] = React.useState<{ recording: Recording | null; heard: string | null; outcome: string } | null>(
    null,
  );
  const results = React.useRef<SayResult[]>([]);
  const url = useObjectUrl(last?.recording?.wav);
  const card = cards?.[index];
  const line = card?.target ?? target!;

  const finish = (r: Omit<SayResult, "card" | "attempts">, tries: number) => {
    const full: SayResult = { ...r, attempts: tries, card: card?.id };
    results.current.push(full);
    onResult?.(full);
    setLast({ recording: r.recording, heard: r.heard, outcome: r.outcome });
    if (cards && index + 1 < cards.length) {
      setIndex(index + 1);
      setAttempts(0);
      setPhase("idle");
    } else {
      setPhase("done");
      if (cards) onDone?.(results.current);
    }
  };

  const take = async () => {
    const recording = await recorder.start();
    if (recording === null) {
      setLast({ recording: null, heard: null, outcome: "grown-up" });
      return setPhase("grown-up");
    }
    const tries = attempts + 1;
    setAttempts(tries);
    setPhase("checking");
    let heard: Recognised;
    try {
      heard = await recognise(recording);
    } catch {
      setLast({ recording, heard: null, outcome: "grown-up" });
      return setPhase("grown-up");
    }
    const m = matchSpeech(line, heard.text, match);
    if (m.outcome === "near" && tries < 2) {
      setLast({ recording, heard: heard.text, outcome: "near" });
      return setPhase("near");
    }
    finish({ outcome: m.outcome === "near" ? "miss" : m.outcome, heard: heard.text, score: m.score, recording }, tries);
  };

  const mark = (right: boolean) =>
    finish(
      {
        outcome: right ? "grown-up-right" : "grown-up-not-yet",
        heard: null,
        score: null,
        recording: last?.recording ?? null,
      },
      Math.max(attempts, 1),
    );

  const state = recorder.state;
  const word =
    phase === "near"
      ? w.near
      : phase === "checking"
        ? w.checking
        : phase === "done"
          ? last?.outcome === "match" || last?.outcome === "grown-up-right"
            ? w.match
            : w.miss
          : null;

  return (
    <section aria-label={label} className={cn("grid min-w-0 justify-items-center gap-4", className)}>
      {cards && (
        <ol className="flex list-none flex-wrap justify-center gap-3 p-0">
          {cards.map((c, i) => (
            <li
              key={c.id}
              aria-current={i === index && phase !== "done" ? "step" : undefined}
              className={cn(
                "grid min-w-20 justify-items-center gap-1 rounded-overlay border-2 p-2",
                i === index && phase !== "done" ? "border-primary" : "border-border opacity-70",
              )}
            >
              {c.picture !== undefined && (
                <span aria-hidden className="grid size-14 place-items-center">
                  {c.picture}
                </span>
              )}
              <span className="type-caption">{c.label}</span>
            </li>
          ))}
        </ol>
      )}
      {phase !== "done" && phase !== "grown-up" && (
        <Button
          variant="default"
          size="lg"
          onClick={() => (recorder.recording ? recorder.stop() : void take())}
          disabled={phase === "checking" || recorder.state.phase === "opening"}
        >
          {recorder.recording ? <Square aria-hidden /> : <Mic aria-hidden />}
          {recorder.recording ? w.stop : w.record}
        </Button>
      )}
      {state.phase === "recording" && (
        <InputLevel level={state.level} seconds={state.seconds} maxSeconds={maxSeconds} className="w-full max-w-sm" />
      )}
      {state.phase === "failed" && (
        <p role="alert" className="type-body-sm text-danger">
          {state.reason}
        </p>
      )}
      {word && (
        <p role="status" className="type-heading">
          {word}
        </p>
      )}
      {showHeard && last?.heard != null && <p className="type-body text-muted-foreground">{last.heard}</p>}
      {phase === "grown-up" && (
        <div role="group" aria-label={w.grownUp} className="grid justify-items-center gap-2">
          <p className="type-body">{w.grownUp}</p>
          <div className="flex gap-3">
            <Button variant="default" onClick={() => mark(true)}>
              {w.right}
            </Button>
            <Button variant="outline" onClick={() => mark(false)}>
              {w.notYet}
            </Button>
          </div>
        </div>
      )}
      {url && <audio controls src={url} aria-label={w.hear} className="w-full max-w-sm" />}
    </section>
  );
}
