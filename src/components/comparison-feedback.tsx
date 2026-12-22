import { cn } from "../lib/utils";
import { useWalk } from "./use-walk";

// What the comparison board shows once judged: the two sides paired off one for one, and each sign's wide opening
// turned to the larger number.

const ORDINAL = ["One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];

/** Two sides laid in rows and paired one pair at a time; what has no partner is the difference. */
export function PairUp({ names, counts }: { names: readonly [string, string]; counts: readonly [number, number] }) {
  const pairs = Math.min(...counts);
  const over = Math.abs(counts[0] - counts[1]);
  const words = Array.from({ length: pairs }, (_, i) => ORDINAL[i] ?? String(i + 1));
  const shown = useWalk(true, words);
  const done = shown >= pairs;
  const more = names[counts[0] > counts[1] ? 0 : 1];
  return (
    <figure aria-label="Paired up" className="grid justify-items-center gap-2">
      <div className="max-w-full overflow-x-auto py-2">
        {[0, 1].map((side) => (
          <div key={side} className="flex items-center gap-2 py-1">
            <span className="w-20 type-caption">{names[side]}</span>
            {Array.from({ length: counts[side]! }, (_, i) => (
              <span
                key={i}
                data-paired={i < shown || undefined}
                data-unpaired={(done && i >= pairs) || undefined}
                className="relative grid size-7 shrink-0 place-items-center"
              >
                <span
                  aria-hidden
                  className={cn(
                    "size-5 rounded-pill border-2 border-foreground",
                    i < shown && "bg-primary",
                    done && i >= pairs && "bg-warning-subtle ring-4 ring-warning",
                  )}
                />
                {/* The partner line runs down from the top row to the one below it. */}
                {side === 0 && i < Math.min(shown, pairs) && (
                  <span aria-hidden className="absolute top-full h-3 w-0.5 bg-foreground" />
                )}
              </span>
            ))}
          </div>
        ))}
      </div>
      <figcaption role="status" className="type-body-sm">
        {!done
          ? `Pairing ${shown} of ${pairs}`
          : over === 0
            ? "Every one has a partner, so they are the same."
            : `${over} of the ${more} ${over === 1 ? "has" : "have"} no partner.`}
      </figcaption>
    </figure>
  );
}

/** A large sign with its wide opening toward the larger side. */
export function WideSign({ left, right, a, b }: { left: string; right: string; a: number; b: number }) {
  const said =
    a === b
      ? `${a} and ${b} are equal: both ends are the same width.`
      : `The wide opening faces ${Math.max(a, b)}, the ${a > b ? left : right}.`;
  return (
    <figure className="grid justify-items-center gap-1">
      <div aria-hidden className="flex items-center gap-3 type-title tabular-nums">
        <span>{a}</span>
        <svg
          viewBox="0 0 48 48"
          data-wide={a === b ? "none" : a > b ? "left" : "right"}
          className="enter-moment size-16 fill-none stroke-primary"
          strokeWidth={5}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {a === b ? <path d="M8 17h32M8 31h32" /> : <path d={a > b ? "M8 8 40 24 8 40" : "M40 8 8 24l32 16"} />}
        </svg>
        <span>{b}</span>
      </div>
      <figcaption className="type-body-sm">{said}</figcaption>
    </figure>
  );
}
