import * as React from "react";

// Whether anything on the page is still being shown to the person: an answer counted along, days walked one at a time.
// `useSpeaking` is not enough for something that waits for a round's ending (Flashtap's Next, the owner, 2027-01-01: "the
// next button countdown cut off the round finishing speech / animation"): a walk says one word a step with a gap
// between, and some animations say nothing at all. A page-wide count, as speech has one page-wide turn, because what
// waits (the app's button) is nowhere near what is being shown (a board's feedback).

let held = 0;
const listeners = new Set<() => void>();
const changed = () => {
  for (const listener of listeners) listener();
};

/** Says that something is being shown until the returned function is called (once; calling it again does nothing). */
export function beginShowing(): () => void {
  held += 1;
  if (held === 1) changed();
  let over = false;
  return () => {
    if (over) return;
    over = true;
    held -= 1;
    if (held === 0) changed();
  };
}

/** Whether a board is still showing its feedback, one step at a time. */
export function isShowing(): boolean {
  return held > 0;
}

/** Re-renders when a board starts or ends showing its feedback; to hold a countdown, call this and `useSpeaking` each on
 * a line of its own, then join the answers (`useSpeaking() || useShowing()` would skip a hook). */
export function useShowing(): boolean {
  return React.useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    isShowing,
    () => false,
  );
}
