import * as React from "react";
import { useReducedMotion } from "../lib/beckon";
import { beginShowing } from "../lib/showing";
import { ownSpeech } from "../lib/speech";

// Counting along as feedback: one step at a time, each said aloud, so a learner follows the counting rather than
// being handed the total. Under reduced motion (and so in screenshots) every step is shown at once and the words are
// said as one sentence: a highlight that hops is motion too.

/** The least time one step stays before the next. */
export const WALK_MS = 700;

/** Where the browser never says a step has ended, the longest it is waited for. */
const SAID_BY_MS = 5000;

/** How many of `count` steps are shown while `on`, saying `words[i]` as step `i` appears; 0 when off. */
export function useWalk(on: boolean, words: readonly string[], ms = WALK_MS): number {
  const still = useReducedMotion();
  // The walk's own speech stops when its screen goes.
  const [own] = React.useState(ownSpeech);
  React.useEffect(() => () => own.stop(), [own]);
  const count = words.length;
  const [shown, setShown] = React.useState(0);
  const latest = React.useRef({ words });
  React.useLayoutEffect(() => {
    latest.current = { words };
  });
  React.useEffect(() => {
    if (!on || count === 0) return setShown(0);
    if (still) {
      own.speak(latest.current.words.join(", "));
      return setShown(count);
    }
    let at = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let over = false;
    // What waits for the feedback to end (an app's Next) waits for the gaps between the words too.
    const shownAll = beginShowing();
    // A step is over when its words are (never cut off by the next), and no sooner than `ms`.
    const step = () => {
      const began = Date.now();
      let ended = false;
      const next = () => {
        if (ended || over) return;
        ended = true;
        clearTimeout(timer);
        timer = setTimeout(last ? shownAll : step, Math.max(0, ms - (Date.now() - began)));
      };
      const word = latest.current.words[at]!;
      at += 1;
      setShown(at);
      const last = at >= count;
      const speaking = own.speak(word, { onEnd: next });
      if (!ended) timer = setTimeout(last ? shownAll : step, speaking ? SAID_BY_MS : ms);
    };
    step();
    return () => {
      over = true;
      clearTimeout(timer);
      shownAll();
    };
  }, [on, count, still, ms, own]);
  return on ? shown : 0;
}
