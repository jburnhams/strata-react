import { useCountAlong } from "../lib/count-along";
import { format } from "../lib/format";
import { cn } from "../lib/utils";
import { Money, type MoneyValue } from "./money";

// Coin feedback (coin-model spec: "count on from the biggest coin"): the coins of the group that went wrong, biggest
// first, each arriving with the running total, as a person counts them out. Only drawn after a check, so it gives
// nothing away before one.

/** Counts some coins on, one at a time. */
export function CountOn({ label, coins }: { label: string; coins: readonly number[] }) {
  const order = [...coins].sort((a, b) => b - a);
  const shown = useCountAlong(order.length, order.join(" "), 700);
  let total = 0;
  return (
    <div role="group" aria-label={`Count on: ${label}`} className="grid justify-items-center gap-1">
      <span className="type-label">Count on: {label}</span>
      <ol className="flex flex-wrap justify-center gap-2">
        {order.map((p, i) => {
          total += p;
          return (
            <li
              key={i}
              className={cn("grid justify-items-center", i >= shown && "invisible", i === shown - 1 && "beckon")}
            >
              <span className="block w-14">
                <Money pence={p as MoneyValue} />
              </span>
              <span className="type-title tabular-nums">{format.integer(total)}p</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
