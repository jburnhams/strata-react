import * as React from "react";
import { useReducedMotion } from "../lib/beckon";
import { useSpeech } from "../lib/speech";

// Counting along as feedback: one step at a time, each said aloud, so a learner follows the counting rather than
// being handed the total. Under reduced motion (and so in screenshots) every step is shown at once and the words are
// said as one sentence: a highlight that hops is motion too.

/** How long one step stays before the next. */
export const WALK_MS = 700;

/** How many of `count` steps are shown while `on`, saying `words[i]` as step `i` appears; 0 when off. */
export function useWalk(on: boolean, words: readonly string[], ms = WALK_MS): number {
  const still = useReducedMotion();
  const { say } = useSpeech();
  const count = words.length;
  const [shown, setShown] = React.useState(0);
  const latest = React.useRef({ words, say });
  latest.current = { words, say };
  React.useEffect(() => {
    if (!on || count === 0) return setShown(0);
    if (still) {
      latest.current.say(latest.current.words.join(", "));
      return setShown(count);
    }
    let at = 0;
    const step = () => {
      latest.current.say(latest.current.words[at]!);
      at += 1;
      setShown(at);
      if (at >= count) clearInterval(timer);
    };
    const timer = setInterval(step, ms);
    step();
    return () => clearInterval(timer);
  }, [on, count, still, ms]);
  return on ? shown : 0;
}
