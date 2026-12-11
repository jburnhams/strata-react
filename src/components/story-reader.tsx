import * as React from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import { Button as AriaButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { IconButton } from "./button";
import { useMediaElement } from "./media-player";

// A story read aloud, the spoken word lit (issue #526, Flashtap's story rounds, 2026-12-11): a few paragraphs, a paragraph may
// be one sentence, shown with play, pause and replay, each word lit for as long as it is said and the light frozen by a
// pause. The two things that looked close were checked first. `TranscriptView` follows timed text against a recording
// for an editor (phrases, speakers, doubtful words, corrections, marking); a story a child listens to needs none of it and
// needs things it lacks (sentence ids, one sentence replayed alone, stop points, a count of replays). `ReadAlong` lights
// a part of a short run said one at a time by the app's speech, with no timing of its own. What this adds is the clock:
// the story's own recording, found a word at a time with `wordAt` (the lookup `TranscriptView` uses), driven by
// `useMediaElement`'s window (`playWindow`) so a sentence plays alone, stops at its end and is one more play of the same
// element: its group rules, its blocked-autoplay handling and its frame loop come with it. Shaped that way because:
// - Time is the audio's. A sentence is its words with `start` and `end` (seconds in its source) and either the story's one
//   `src` or its own (a clip from the app's library, times from the clip's start), so a story recorded whole and a story
//   joined from per-sentence clips are the same data. Nothing is guessed from the text.
// - The light is a word's, for the length of that word, then off in the gap; a pause freezes it where it is (a child
//   looking at the word that was said), and the end of a sentence clears it. It is a ring and a tint on the word, never
//   motion, so reduced motion changes nothing and a screenshot at rest shows the same.
// - The reader plays the story through (sentence after sentence) from `play()`, and stops at each id in `stops` (a
//   prediction: "what will happen next?"), saying nothing more until `resume()`. `playSentence(id)` plays one sentence
//   alone (a clue repeated) and goes no further. The app drives all of it through the handle (`ref`), because the round
//   decides when to stop and what to ask; the buttons on screen are the same calls.
// - `onFinished` is called once, when the last sentence of a run through ends (listening to the whole story counts as
//   taking part). `onSentenceEnd(id)` after each sentence. `onReplay(count)` each time a sentence that has already been
//   heard is played again, by the buttons, a tap or the handle, so the app can record replays and hints apart from the
//   first answer. The first time a sentence plays is never a replay.
// - `hideText` draws bars the length of each word in place of the words (a round the learner only listens to); the words
//   stay in the list for a screen reader, so nothing is lost but the picture of the letters. The lit bar still moves, so
//   the rhythm is seen.
// - The sentences are an ordered, labelled list (`ol`), a paragraph break being only more space before a sentence that
//   starts one; Space plays and pauses when focus is anywhere in the reader that is not a control of its own.
// - A word (`onPressWord`) or a sentence (`onPressSentence`) can be a button, to hear it again; off by default, since a
//   round may not want a child to be able to ask for the answer. The app decides what a press does, and may call
//   `playWord` or `playSentence` on the handle.
// React Aria first, checked: the controls are React Aria's `Button` (through `IconButton`) and the word and sentence
// presses its `Button`; there is no React Aria part for a spoken text, and `useMediaElement` is this library's own.

/** One spoken word of a sentence: its text and the seconds it is heard, in the sentence's source. */
export type StoryWord = { text: string; start: number; end: number };

/** One sentence of a story. */
export type StorySentence = {
  /** Names the sentence for `playSentence`, `stops` and the callbacks. */
  id: string;
  words: readonly StoryWord[];
  /** Its own recording (a clip), when the story is not one file; the times are then from the clip's start. */
  src?: string;
  /** The paragraph it belongs to (any value; a change starts a new one). Without one, each sentence is its own paragraph. */
  paragraph?: string | number;
};

/** What the app calls on a `StoryReader` through its `ref`. */
export type StoryReaderHandle = {
  /** Reads the story through from `id` (default: the first sentence, or where it stopped), stopping at each stop point and at the end. */
  play: (id?: string) => void;
  /** Plays one sentence alone and goes no further. */
  playSentence: (id: string) => void;
  /** Plays one word alone (a word of a sentence, by its index). */
  playWord: (id: string, index: number) => void;
  pause: () => void;
  /** Carries on after a stop point, with the sentence after it, or after a pause. */
  resume: () => void;
};

/** The words on the buttons, for an app in another language or that words them its own way. */
export type StoryReaderLabels = { play: string; pause: string; resume: string; replay: string };

/** Props of `StoryReader`. */
export type StoryReaderProps = {
  /** Names the list: the story's title ("The duck's bag"). */
  label: string;
  sentences: readonly StorySentence[];
  /** The story's one recording, for sentences with no `src` of their own. */
  src?: string;
  /** Do not draw the words: a bar the length of each. They stay in the list for a screen reader. */
  hideText?: boolean;
  /** Sentence ids where a run through stops after the sentence, for a prediction. `resume()` goes on. */
  stops?: readonly string[];
  /** Buttons' words. Default "Play the story", "Pause", "Go on", "Hear the story again". */
  labels?: Partial<StoryReaderLabels>;
  /** A sentence has been said, to its end: by a run through or alone. */
  onSentenceEnd?: (id: string) => void;
  /** The last sentence of a run through has ended (once per run). */
  onFinished?: () => void;
  /** A sentence already heard was played again: how many times so far this reader has played one again. */
  onReplay?: (count: number) => void;
  /** A word was pressed: words are buttons. The app says what it does (often `playWord` on the handle). */
  onPressWord?: (sentenceId: string, index: number) => void;
  /** A sentence was pressed: each sentence is one button (words are not). */
  onPressSentence?: (sentenceId: string) => void;
  /** Draws a word in place of its text, for a word that is something to do (a `WordBlend inline` to tap its sounds); return `undefined` to leave the word as it is. The light still goes round it. It wins over `hideText` for that word, so a round that hides the text can leave one word to do. Not with `onPressSentence`, whose button cannot hold another. */
  renderWord?: (sentenceId: string, index: number) => React.ReactNode | undefined;
  /** Hide the play, pause and replay buttons, for a round whose app drives the reader itself. Default: drawn. */
  hideControls?: boolean;
  ref?: React.Ref<StoryReaderHandle>;
  className?: string;
};

const DEFAULT_LABELS: StoryReaderLabels = {
  play: "Play the story",
  pause: "Pause",
  resume: "Go on",
  replay: "Hear the story again",
};

// A word is heard from its start up to, not including, its end; the gap between two is nobody's.
const litAt = (words: readonly StoryWord[], time: number) => words.findIndex((w) => w.start <= time && time < w.end);
const windowOf = (s: StorySentence) => ({ start: s.words[0]!.start, end: s.words[s.words.length - 1]!.end });
const textOf = (s: StorySentence) => s.words.map((w) => w.text).join(" ");

type Run = { mode: "through" | "alone"; id: string };
type Lit = { id: string; word: number } | null;

/** A story whose sentences are said from a recording, each word lit as it is spoken, with play, pause and replay, one sentence replayed alone and stop points for a prediction. */
export function StoryReader({
  label,
  sentences,
  src,
  hideText = false,
  renderWord,
  stops = [],
  labels,
  onSentenceEnd,
  onFinished,
  onReplay,
  onPressWord,
  onPressSentence,
  hideControls = false,
  ref,
  className,
}: StoryReaderProps) {
  const words = { ...DEFAULT_LABELS, ...labels };
  for (const s of sentences) if (s.words.length === 0) throw new RangeError(`the sentence ${s.id} has no words`);
  const audio = React.useRef<HTMLAudioElement>(null);
  const [lit, setLit] = React.useState<Lit>(null);
  const [state, setState] = React.useState<"idle" | "playing" | "paused" | "waiting">("idle");
  // What is being played now, read by the element's events between renders.
  const run = React.useRef<Run | null>(null);
  const heard = React.useRef(new Set<string>());
  const replays = React.useRef(0);
  const props = React.useRef({ sentences, stops, onSentenceEnd, onFinished, onReplay });
  props.current = { sentences, stops, onSentenceEnd, onFinished, onReplay };
  // The sentence that a pause or a stop point left off at, for `resume`.
  const resumeAt = React.useRef<string | null>(null);
  const wordRun = React.useRef(false);
  const startRef = React.useRef<(id: string, mode: Run["mode"]) => void>(() => {});

  const media = useMediaElement(audio, {
    onTimeUpdate: (time) => {
      const r = run.current;
      if (r === null) return;
      const s = props.current.sentences.find((q) => q.id === r.id);
      if (s === undefined) return;
      const i = litAt(s.words, time);
      // Between two words nothing is lit; a pause stops calling, so the last word stays.
      setLit((was) =>
        was?.id === r.id && was.word === i ? was : i < 0 ? { id: r.id, word: -1 } : { id: r.id, word: i },
      );
    },
    onWindowEnd: () => {
      const r = run.current;
      if (r === null) return;
      const { sentences: all, stops: halts } = props.current;
      setLit(null);
      if (wordRun.current) {
        wordRun.current = false;
        run.current = null;
        setState("idle");
        return;
      }
      props.current.onSentenceEnd?.(r.id);
      const at = all.findIndex((q) => q.id === r.id);
      if (r.mode === "alone") {
        run.current = null;
        setState("idle");
        return;
      }
      const next = all[at + 1];
      if (next === undefined) {
        run.current = null;
        resumeAt.current = null;
        setState("idle");
        props.current.onFinished?.();
      } else if (halts.includes(r.id)) {
        resumeAt.current = next.id;
        run.current = null;
        setState("waiting");
      } else startRef.current(next.id, "through");
    },
  });
  const playWindow = media.playWindow;

  // Points the one element at the sentence's recording, then plays its stretch.
  const begin = (s: StorySentence, w: { start: number; end: number }) => {
    const el = audio.current;
    const want = s.src ?? src;
    if (el !== null && want !== undefined && el.getAttribute("src") !== want) el.src = want;
    void playWindow(w);
  };
  const start = (id: string, mode: Run["mode"]) => {
    const s = props.current.sentences.find((q) => q.id === id);
    if (s === undefined) throw new RangeError(`no sentence with the id ${id}`);
    if (heard.current.has(id)) {
      replays.current += 1;
      props.current.onReplay?.(replays.current);
    }
    heard.current.add(id);
    wordRun.current = false;
    run.current = { mode, id };
    resumeAt.current = null;
    setLit({ id, word: -1 });
    setState("playing");
    begin(s, windowOf(s));
  };
  startRef.current = start;

  // The element can be stopped from outside: another player in a `MediaGroup` started, or the file failed to load or play.
  // The reader's own state follows it, so the button never says Pause over silence. A check on the next tick, so the
  // gap between one sentence ending and the next starting (the element is paused for an instant) is not taken for it.
  React.useEffect(() => {
    if (media.playing || state !== "playing") return;
    const id = setTimeout(() => {
      if (audio.current?.paused && run.current !== null) setState("paused");
    }, 0);
    return () => clearTimeout(id);
  }, [media.playing, state]);
  React.useEffect(() => {
    if (media.error === null) return;
    run.current = null;
    setLit(null);
    setState("idle");
  }, [media.error]);

  const handle: StoryReaderHandle = {
    play: (id) => start(id ?? resumeAt.current ?? sentences[0]?.id ?? "", "through"),
    playSentence: (id) => start(id, "alone"),
    playWord: (id, index) => {
      const s = sentences.find((q) => q.id === id);
      const w = s?.words[index];
      if (s === undefined || w === undefined) throw new RangeError(`no word ${index} in the sentence ${id}`);
      // A word of a sentence already heard is a replay too, and the sentence is heard once a word of it has been.
      if (heard.current.has(id)) {
        replays.current += 1;
        props.current.onReplay?.(replays.current);
      }
      heard.current.add(id);
      wordRun.current = true;
      run.current = { mode: "alone", id };
      setLit({ id, word: index });
      setState("playing");
      begin(s, { start: w.start, end: w.end });
    },
    pause: () => {
      if (run.current === null) return;
      media.pause();
      setState("paused");
    },
    resume: () => {
      if (state === "paused") {
        setState("playing");
        void media.play();
      } else if (resumeAt.current !== null) start(resumeAt.current, "through");
    },
  };
  React.useImperativeHandle(ref, () => handle);

  const toggle = () => {
    if (state === "playing") handle.pause();
    else if (state === "paused" || state === "waiting") handle.resume();
    else handle.play();
  };
  const playLabel = state === "playing" ? words.pause : state === "idle" ? words.play : words.resume;

  return (
    <section
      aria-label={label}
      onKeyDown={(e) => {
        // Space belongs to a focused control; anywhere else in the reader it plays and pauses.
        if (e.key !== " " || (e.target as HTMLElement).closest("button, a, input, select, textarea") !== null) return;
        e.preventDefault();
        toggle();
      }}
      // Focusable so Space has somewhere to be pressed when no control has focus.
      tabIndex={0}
      className={cn("grid min-w-0 gap-4 outline-none focus-visible:outline-2 focus-visible:outline-ring", className)}
    >
      <audio
        ref={audio}
        preload="auto"
        src={src ?? sentences.find((s) => s.src !== undefined)?.src}
        className="hidden"
      />
      {!hideControls && (
        <div role="group" aria-label="Story controls" className="flex items-center justify-center gap-2">
          <IconButton
            icon={state === "playing" ? Pause : Play}
            label={playLabel}
            variant="outline"
            onPress={toggle}
            aria-pressed={state === "playing"}
          />
          <IconButton
            icon={RotateCcw}
            label={words.replay}
            onPress={() => {
              if (sentences[0] !== undefined) start(sentences[0].id, "through");
            }}
          />
        </div>
      )}
      {media.error !== null && (
        <p role="alert" className="type-body text-center text-danger">
          {media.error.message}
        </p>
      )}
      <ol aria-label={label} className="grid min-w-0 list-none gap-1 p-0">
        {sentences.map((s, i) => {
          const newParagraph = i > 0 && (s.paragraph === undefined || sentences[i - 1]!.paragraph !== s.paragraph);
          const current = lit?.id === s.id;
          // The words the app draws itself (never inside a sentence button, which cannot hold another control).
          const owns = s.words.map((_, j) => (onPressSentence === undefined ? renderWord?.(s.id, j) : undefined));
          const anyOwn = owns.some((o) => o !== undefined);
          const drawn = (
            <>
              {s.words.map((w, j) => {
                const on = current && lit.word === j;
                const own = owns[j];
                const face =
                  own !== undefined ? (
                    own
                  ) : hideText ? (
                    <span
                      aria-hidden
                      className="inline-block h-4 rounded-pill bg-muted align-middle"
                      style={{ width: `${Math.max(2, w.text.length)}ch` }}
                    />
                  ) : (
                    w.text
                  );
                const look = cn(
                  "inline-block rounded-control px-1 transition-state",
                  on && "bg-accent text-accent-foreground ring-2 ring-primary",
                  on && hideText && "[&>span]:bg-primary",
                );
                return (
                  <React.Fragment key={j}>
                    {j > 0 && " "}
                    {onPressWord && onPressSentence === undefined && own === undefined ? (
                      <AriaButton
                        data-word={j}
                        data-lit={on || undefined}
                        aria-label={w.text}
                        onPress={() => onPressWord(s.id, j)}
                        className={cn(look, "cursor-pointer press hover:bg-muted")}
                      >
                        <span aria-hidden>{face}</span>
                      </AriaButton>
                    ) : (
                      <span data-word={j} data-lit={on || undefined} className={look}>
                        {own !== undefined ? (
                          face
                        ) : (
                          <>
                            <span aria-hidden>{face}</span>
                            {/* With a word drawn by the app, each other word carries its own text, so the sentence is heard in order. */}
                            {anyOwn && <span className="sr-only">{w.text}</span>}
                          </>
                        )}
                      </span>
                    )}
                  </React.Fragment>
                );
              })}
              {/* The words, once, for a screen reader, whatever is drawn. */}
              {/* The words, once, for a screen reader, whatever is drawn; with words the app draws they are read in place, above. */}
              {!(onPressWord && onPressSentence === undefined) && !anyOwn && (
                <span className="sr-only">{textOf(s)}</span>
              )}
            </>
          );
          return (
            <li
              key={s.id}
              data-sentence={s.id}
              data-current={current || undefined}
              className={cn("type-heading", newParagraph && "mt-4")}
            >
              {onPressSentence ? (
                <AriaButton
                  aria-label={textOf(s)}
                  onPress={() => onPressSentence(s.id)}
                  className="cursor-pointer rounded-control text-left press hover:bg-muted"
                >
                  <span aria-hidden>{drawn}</span>
                </AriaButton>
              ) : (
                drawn
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
