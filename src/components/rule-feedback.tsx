import { format } from "../lib/format";
import { cn } from "../lib/utils";
import { useSteps } from "./gesture";

// Feedback for a wrong step-rule answer (MEP `sequence-rule`): the difference between two neighbouring terms is counted
// one hop at a time, then pointed at the first wrong place. It uses only terms already on screen, so it gives away
// nothing the question did not.

/** The two shown neighbours to compare, and the number the first wrong box follows. */
export type Hop = { from: number; to: number; next?: number };

const MAX_HOPS = 20;

/** One hop a unit up to 20; past that hundreds, tens and ones, each labelled, so the hops still add up to the gap. */
function hopSizes(gap: number): number[] {
  if (gap <= MAX_HOPS) return Array.from({ length: gap }, () => 1);
  return [100, 10, 1].flatMap((size) =>
    Array.from({ length: size === 100 ? Math.floor(gap / 100) : Math.floor((gap % (size * 10)) / size) }, () => size),
  );
}

/** "From 2 to 4 is how many?", counted out. */
export function HopFeedback({ from, to, next }: Hop) {
  const gap = Math.abs(to - from);
  const sizes = hopSizes(gap);
  const hops = sizes.length;
  const step = useSteps(hops, 350, `${from}-${to}-${next}`);
  return (
    <div role="status" data-hops className="grid justify-items-center gap-2">
      <p className="type-body">{`From ${format.integer(from)} to ${format.integer(to)} is how many?`}</p>
      <div aria-hidden className="flex items-end gap-1">
        <span className="type-title tabular-nums">{format.integer(from)}</span>
        {sizes.map((size, i) => (
          <span key={i} className={cn("grid justify-items-center", i >= step && "opacity-0")}>
            {gap > MAX_HOPS && <span className="type-caption tabular-nums">{size}</span>}
            <span
              data-hop={i < step || undefined}
              className={cn("h-4 w-3", i < step && "enter-moment rounded-t-pill border-2 border-b-0 border-primary")}
            />
          </span>
        ))}
        <span className="type-title tabular-nums">{format.integer(to)}</span>
      </div>
      {next !== undefined && step >= hops && (
        <p className="enter-moment type-body">{`Now take the same step from ${format.integer(next)}.`}</p>
      )}
    </div>
  );
}
