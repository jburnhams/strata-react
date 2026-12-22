import { useSteps } from "./gesture";

// Feedback for a wrong step-rule answer (MEP `sequence-rule`): the difference between two neighbouring terms is counted
// one hop at a time, then pointed at the first wrong place. It uses only terms already on screen, so it gives away
// nothing the question did not.

/** The two shown neighbours to compare, and the number the first wrong box follows. */
export type Hop = { from: number; to: number; next?: number };

const MAX_HOPS = 20;

/** "From 2 to 4 is how many?", counted out. */
export function HopFeedback({ from, to, next }: Hop) {
  const gap = Math.abs(to - from);
  // A big gap is counted in tens of the way there; the question still asks for the exact number.
  const hops = Math.min(gap, MAX_HOPS);
  const step = useSteps(hops, 350, `${from}-${to}-${next}`);
  return (
    <div role="status" data-hops className="grid justify-items-center gap-2">
      <p className="type-body">{`From ${from} to ${to} is how many?`}</p>
      <div aria-hidden className="flex items-end gap-1">
        <span className="type-title tabular-nums">{from}</span>
        {Array.from({ length: hops }, (_, i) => (
          <span
            key={i}
            data-hop={i < step || undefined}
            className={
              i < step ? "enter-moment h-4 w-3 rounded-t-pill border-2 border-b-0 border-primary" : "h-4 w-3 opacity-0"
            }
          />
        ))}
        <span className="type-title tabular-nums">{to}</span>
      </div>
      {next !== undefined && step >= hops && (
        <p className="enter-moment type-body">{`Now take the same step from ${next}.`}</p>
      )}
    </div>
  );
}
