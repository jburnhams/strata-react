import * as React from "react";

// A whole-second count down, for the 3-2-1 before something happens by itself: Flashtap's Next, which
// moves on to the next round, and `Glimpse`, which shows its pictures after it. It came from Flashtap
// (its PlayScreen kept the same hook) once a second screen needed it.
// - The count is reset in render when it starts (React's "adjust state on a prop change"), not in the
//   effect, so the first frame of a second run draws its first number, never the last run's 1.
// - `onDone` is read through a ref, so a caller's new function on each render does not restart it.
// - It returns null while it is not counting, so a caller cannot draw a stale number by mistake.
// - `hold` makes the end wait (Flashtap's owner, 2026-11-29: "the delay should be greatest of countdown and time
//   to say post question speech"): Next passes `useSpeaking()`, so the round moves on when both the count and the
//   answer's words have ended, whichever is later, and the count stays on 1 meanwhile. A hold is given up after
//   `holdAtMost` ms, because a browser voice that never fires its end (a known speechSynthesis failure) must not
//   stop the game.

/** What can make a countdown's end wait. */
export type CountdownOptions = {
  /** While true, the end waits: `onDone` is called once the count has run out and `hold` is false. */
  hold?: boolean;
  /** The longest the end waits for `hold`, in ms, after the count has run out. Default 10000. */
  holdAtMost?: number;
};

/**
 * Counts down `seconds` whole seconds while `running`, then calls `onDone` once (after `hold` is false, if given): the
 * seconds left (never below 1), or null when not counting (not running, or 0 seconds: the caller waits for a tap
 * instead). Running false and true again starts again from `seconds`, and so does a new `run` while it counts (a new
 * look begun before the last one showed).
 */
export function useCountdown(
  running: boolean,
  seconds: number,
  onDone: () => void,
  run?: unknown,
  { hold = false, holdAtMost = 10_000 }: CountdownOptions = {},
): number | null {
  const counting = running && seconds > 0;
  const [left, setLeft] = React.useState(seconds);
  const [overdue, setOverdue] = React.useState(false);
  // Set once `onDone` has been called, until the next run: a hold that comes back and goes again after the end
  // (the next prompt, said by `onDone` itself) must not call it twice (Codex on #432).
  const [fired, setFired] = React.useState(false);
  const [was, setWas] = React.useState<{ counting: boolean; run: unknown }>({ counting: false, run });
  if (counting !== was.counting || (counting && run !== was.run)) {
    setWas({ counting, run });
    if (counting) {
      setLeft(seconds);
      setOverdue(false);
      setFired(false);
    }
  }
  const latest = React.useRef(onDone);
  React.useEffect(() => {
    latest.current = onDone;
  });
  React.useEffect(() => {
    if (!counting) return;
    let n = seconds;
    const t = setInterval(() => {
      n -= 1;
      setLeft(n);
      if (n <= 0) clearInterval(t);
    }, 1000);
    return () => clearInterval(t);
  }, [counting, seconds, run]);
  const ranOut = counting && left <= 0;
  React.useEffect(() => {
    if (!ranOut || !hold) return;
    const t = setTimeout(() => setOverdue(true), holdAtMost);
    return () => clearTimeout(t);
  }, [ranOut, hold, holdAtMost]);
  const due = ranOut && (!hold || overdue) && !fired;
  React.useEffect(() => {
    if (!due) return;
    setFired(true);
    latest.current();
  }, [due]);
  return counting ? Math.max(left, 1) : null;
}
