import * as React from "react";
import { useReducedMotion } from "../lib/beckon";
import { speak, useSpeech } from "../lib/speech";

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
  // `say` for the whole sentence; it also stops the speech when the walk's screen goes.
  const { say } = useSpeech();
  const count = words.length;
  const [shown, setShown] = React.useState(0);
  const latest = React.useRef({ words, say });
  React.useLayoutEffect(() => {
    latest.current = { words, say };
  });
  React.useEffect(() => {
    if (!on || count === 0) return setShown(0);
    if (still) {
      latest.current.say(latest.current.words.join(", "));
      return setShown(count);
    }
    let at = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let over = false;
    // A step is over when its words are (never cut off by the next), and no sooner than `ms`.
    const step = () => {
      const began = Date.now();
      let ended = false;
      const next = () => {
        if (ended || over) return;
        ended = true;
        clearTimeout(timer);
        timer = setTimeout(step, Math.max(0, ms - (Date.now() - began)));
      };
      const word = latest.current.words[at]!;
      at += 1;
      setShown(at);
      const last = at >= count;
      const speaking = speak(word, last ? {} : { onEnd: next });
      if (!last && !ended) timer = setTimeout(step, speaking ? SAID_BY_MS : ms);
    };
    step();
    return () => {
      over = true;
      clearTimeout(timer);
    };
  }, [on, count, still, ms]);
  return on ? shown : 0;
}
