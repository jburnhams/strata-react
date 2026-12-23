import { Check } from "lucide-react";
import * as React from "react";
import { cn } from "../lib/utils";
import { verdictSentence } from "../lib/verdict";
import { Button } from "./button";
import type { ExerciseVerdict } from "./exercise-board";
import { SayAgain } from "./say-again";
import { SetClock, type ClockTime } from "./set-clock";
import { useDraft } from "./use-draft";

// "Set the clock to 9 o'clock" (`strata.maths.manipulatives@1`, `variant="clock"`, stimulus `clock_set`). It draws the
// hands where they start and reports where they are left; it never judges and never has the target. Shaped that way
// because:
// - The clock is `SetClock`, so it looks and moves like the clocks a child has set elsewhere.
// - `step_minutes` snaps the long hand. At 60 it can only be on 12, so only the short hand moves (a press anywhere
//   takes it there); at 12:00 both lengths are still drawn.
// - The button says Done and is always there: a target equal to the start is confirmed by pressing it, and the server
//   tells an untouched clock from a confirmed one by the `done` event.
// - A cancelled pointer (a palm, a system gesture) puts the hands back where the press found them.

/** `clock_set` stimulus payload (`strata_python.clock.stimulus`). */
export type ClockSetStimulus = {
  kind: "clock_set";
  prompt: string;
  instruction: string;
  clock: { numerals: readonly number[]; hour: number; minute: number };
  step_minutes: number;
  hands: "both" | "hour";
};

/** One thing done to the clock. */
export type ClockSetEvent = {
  t: number;
  input: "touch" | "pen" | "mouse" | "key";
  type: "set" | "done";
  hand?: "hour" | "minute";
  value?: number;
};

/** The response `strata_python.clock.grade` reads. */
export type ClockSetResponse = { hour: number; minute: number; events: ClockSetEvent[] };

/** Props of `ClockSetBoard`. */
export type ClockSetBoardProps = {
  stimulus: ClockSetStimulus;
  value?: ClockSetResponse;
  onChange?: (next: ClockSetResponse) => void;
  onSubmit?: (response: ClockSetResponse) => void;
  verdict?: ExerciseVerdict | null;
  disabled?: boolean;
  label?: string;
  className?: string;
};

const MAX_EVENTS = 500;

function Question({
  stimulus,
  value,
  onChange,
  onSubmit,
  verdict,
  disabled = false,
  label = "Clock question",
  className,
}: ClockSetBoardProps) {
  const start = { hour: stimulus.clock.hour, minute: stimulus.clock.minute };
  const [response, setResponse] = useDraft<ClockSetResponse>(value, () => ({ ...start, events: [] }), onChange);
  const off = disabled || !!verdict;
  const by = React.useRef<ClockSetEvent["input"]>("mouse");
  const shown = React.useRef<number | null>(null);
  React.useEffect(() => {
    shown.current ??= performance.now();
  }, []);
  const latest = React.useRef(response);
  latest.current = response;
  const before = React.useRef<ClockSetResponse | null>(null);
  const event = (type: ClockSetEvent["type"], extra: Partial<ClockSetEvent> = {}): ClockSetEvent => ({
    t: Math.max(0, Math.round(performance.now() - (shown.current ?? performance.now()))),
    input: by.current,
    type,
    ...extra,
  });
  const change = (time: ClockTime) => {
    const was = latest.current;
    const hand = time.minutes === was.minute ? "hour" : "minute";
    const next = {
      hour: time.hours,
      minute: time.minutes,
      events: [...was.events, event("set", { hand, value: hand === "hour" ? time.hours : time.minutes })].slice(
        -MAX_EVENTS,
      ),
    };
    latest.current = next;
    setResponse(next);
  };
  return (
    <section
      aria-label={label}
      className={cn("grid min-w-0 justify-items-center gap-4", className)}
      onPointerDownCapture={(e) => {
        by.current = e.pointerType === "pen" || e.pointerType === "touch" ? e.pointerType : "mouse";
        before.current = latest.current;
      }}
      onPointerCancelCapture={() => {
        if (before.current && before.current !== latest.current) {
          latest.current = before.current;
          setResponse(before.current);
        }
      }}
      onKeyDownCapture={() => (by.current = "key")}
    >
      <div className="flex items-center gap-2">
        <p className="type-heading">{stimulus.prompt}</p>
        <SayAgain text={stimulus.prompt} />
      </div>
      <SetClock
        value={{ hours: response.hour, minutes: response.minute }}
        onChange={change}
        step={stimulus.step_minutes}
        numbers={
          stimulus.clock.numerals.length === 0 ? "none" : stimulus.clock.numerals.length === 4 ? "quarters" : "all"
        }
        moves={stimulus.hands === "hour" || stimulus.step_minutes >= 60 ? "hour" : "both"}
        isDisabled={off}
        label="Clock"
        className="w-full max-w-xs"
      />
      {verdict && <p role="status">{verdictSentence(verdict)}</p>}
      {onSubmit && (
        <Button
          variant="default"
          size="lg"
          disabled={off}
          onPress={() => onSubmit({ ...latest.current, events: [...latest.current.events, event("done")] })}
        >
          <Check aria-hidden />
          Done
        </Button>
      )}
    </section>
  );
}

/** A clock to set to a time, with a Done button. */
export function ClockSetBoard(props: ClockSetBoardProps) {
  // Keyed by the question, so a half-set clock never carries into the next one.
  return <Question key={JSON.stringify(props.stimulus)} {...props} />;
}
