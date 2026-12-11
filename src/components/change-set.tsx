import * as React from "react";
import { Play } from "lucide-react";
import { cn } from "../lib/utils";
import { numberWord } from "../lib/number-words";
import { useReducedMotion } from "../lib/beckon";
import { Button } from "./button";
import { NumberAnswers } from "./count-objects";

// A set that changes in front of the child, then the total chosen (issue #541's add and take-away mode, Flashtap's story
// number sentences: "3 ducks, 2 more come"). `CountObjects` has the child count a set that stays still; here the set moves
// and the child keeps track. Considered `SceneStage` (#534), which the issue names: it plays a scripted scene with named
// actors, and a change of a few identical things in a line is `start` and `change`, so it would make the app write a scene
// for what is one number; the animation is the same two moves (appear, leave) done here with named transitions. Shaped so:
// - `start` things are shown, `change` is signed (+2 comes, -2 goes), and Play runs it one thing per `stepMs`, so the child
//   can follow each. The things that come appear at the end of the line; the ones that go leave from the end of it.
// - Each step says the new total (`onSay`, "four"), so the child hears the number change as it changes. The app owns the
//   sentence for a screen reader (`describe`): "4 ducks".
// - The app judges the answer; the total can be chosen only once it has been watched (`played`), and not while it plays.
// - Reduced motion: no moving, the set jumps to its end and the total can be chosen.
// - Changing `start` or `change` is a new round and rewinds it.

/** Props of `ChangeSet`. */
export type ChangeSetProps = {
  /** Names the round: "How many ducks now?". */
  label: string;
  /** How many things there are to begin with (0 to 20). */
  start: number;
  /** Things that come (positive) or go (negative); at least one thing changes, and a set never goes below none. */
  change: number;
  /** The picture of the `i`th thing, counted from the start of the line. */
  renderThing: (index: number) => React.ReactNode;
  /** Words for the button that runs the change: "Watch". */
  playLabel: string;
  /** How long each thing takes to come or go, in ms (default 700). */
  stepMs?: number;
  /** Says the new total, as a number word, at each step. */
  onSay?: (word: string) => void;
  /** What is on the screen now, for a screen reader: "4 ducks". Called with the number of things shown. */
  describe: (shown: number) => string;
  /** The change has finished playing. */
  onPlayed?: () => void;
  /** The totals to choose from. */
  answers: readonly number[];
  chosen?: number | null;
  onAnswer?: (n: number) => void;
  /** Nothing can be pressed. */
  locked?: boolean;
  className?: string;
};

/** A set that gains or loses things one at a time in front of the child, then the total chosen. */
export function ChangeSet({
  label,
  start,
  change,
  renderThing,
  playLabel,
  stepMs = 700,
  onSay,
  describe,
  onPlayed,
  answers,
  chosen = null,
  onAnswer,
  locked = false,
  className,
}: ChangeSetProps) {
  if (!Number.isInteger(start) || start < 0 || start > 20)
    throw new RangeError("`start` is a whole number from 0 to 20");
  if (!Number.isInteger(change) || change === 0) throw new RangeError("`change` is a whole number, not 0");
  if (start + change < 0) throw new RangeError("a set cannot go below none");
  if (start + Math.max(0, change) > 20) throw new RangeError("a set holds up to 20 things");
  const reduced = useReducedMotion();
  const total = start + change;
  const slots = Math.max(start, total);
  // How many of the change has happened: 0 to |change|.
  const [step, setStep] = React.useState(0);
  const [playing, setPlaying] = React.useState(false);
  const latest = React.useRef({ onSay, onPlayed });
  latest.current = { onSay, onPlayed };

  const run = React.useRef<ReturnType<typeof setInterval> | null>(null);
  const settle = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const stop = () => {
    if (run.current !== null) clearInterval(run.current);
    if (settle.current !== null) clearTimeout(settle.current);
    run.current = null;
    settle.current = null;
  };
  React.useEffect(() => stop, []);

  // A new round rewinds it, and a change still running belongs to the old round: stop it so it says and reports nothing more.
  React.useEffect(() => {
    stop();
    setStep(0);
    setPlaying(false);
  }, [start, change]);

  // A thing takes no longer than a step to come or go (so a fast `stepMs` does not overlap two), and at most 300 ms.
  const fade = Math.min(300, stepMs);
  const size = Math.abs(change);
  const played = step === size;
  const shown = start + Math.sign(change) * step;
  const play = () => {
    stop();
    if (reduced) {
      setStep(size);
      latest.current.onSay?.(numberWord(total) ?? String(total));
      latest.current.onPlayed?.();
      return;
    }
    setStep(0);
    setPlaying(true);
    let at = 0;
    run.current = setInterval(() => {
      at += 1;
      setStep(at);
      const now = start + Math.sign(change) * at;
      latest.current.onSay?.(numberWord(now) ?? String(now));
      if (at >= size) {
        // The last thing is still arriving or leaving: the round is over, and the answers open, when it has finished.
        if (run.current !== null) clearInterval(run.current);
        run.current = null;
        settle.current = setTimeout(() => {
          settle.current = null;
          setPlaying(false);
          latest.current.onPlayed?.();
        }, fade);
      }
    }, stepMs);
  };

  return (
    <section aria-label={label} className={cn("grid min-w-0 justify-items-center gap-4", className)}>
      <div
        className="@container relative w-full max-w-md"
        style={{ aspectRatio: `${Math.max(1, slots)} / 1` }}
        data-shown={shown}
      >
        {Array.from({ length: slots }, (_, i) => {
          // A thing is there while it is inside the shown count; one that has gone or not yet come is faded and small.
          const there = i < shown;
          return (
            <span
              key={i}
              aria-hidden
              data-there={there || undefined}
              style={{
                transitionDuration: reduced ? undefined : `${fade}ms`,
                left: `${(i / slots) * 100}%`,
                width: `${100 / slots}%`,
                fontSize: `${(100 / Math.max(slots, 1)) * 0.8}cqmin`,
              }}
              className={cn(
                "absolute inset-y-0 grid place-items-center p-1 leading-none transition-state",
                there ? "scale-100 opacity-100" : "scale-75 opacity-0",
              )}
            >
              <span className="grid size-full place-items-center [&>img]:size-full [&>img]:object-contain [&>svg]:size-full">
                {renderThing(i)}
              </span>
            </span>
          );
        })}
      </div>
      <p role="status" className="type-body-sm text-muted-foreground">
        {describe(shown)}
      </p>
      <Button variant="outline" onClick={play} disabled={locked || playing}>
        <Play aria-hidden />
        {playLabel}
      </Button>
      <NumberAnswers
        label={label}
        answers={answers}
        chosen={chosen}
        onAnswer={onAnswer}
        locked={locked || playing || !played}
      />
    </section>
  );
}
