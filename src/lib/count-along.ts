import * as React from "react";
import { useReducedMotion } from "./beckon";
import { beginShowing } from "./showing";

// Counting along, one thing at a time: the step the MEP feedback animations share (count on from the biggest coin,
// number the pictured things, say the unit again). Under reduced motion the whole count shows at once, which is also
// what keeps screenshots (taken with reduced motion) from depending on when they fell.

/** How many of `total` to show now, one more every `ms` while `run` is set (a new `run` starts again); 0 when off. */
export function useCountAlong(total: number, run: string | null, ms = 500): number {
  const still = useReducedMotion();
  const [seen, setSeen] = React.useState<{ run: string; n: number } | null>(null);
  React.useEffect(() => {
    if (run === null || still || total <= 0) return;
    let n = 1;
    setSeen({ run, n });
    // Until the last step has had its time too: an app's Next waits for it.
    const shownAll = beginShowing();
    const timer = setInterval(() => {
      if (n >= total) {
        clearInterval(timer);
        shownAll();
        return;
      }
      n += 1;
      setSeen({ run, n });
    }, ms);
    return () => {
      clearInterval(timer);
      shownAll();
    };
  }, [run, total, ms, still]);
  if (run === null) return 0;
  if (still) return total;
  return seen?.run === run ? Math.min(seen.n, total) : 0;
}
