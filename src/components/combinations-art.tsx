import { cn } from "../lib/utils";
import { format } from "../lib/format";

// The things `CombinationsBoard` shares, picks and pays with. A colour is a fact of the subject, so it is the CSS colour
// and is named as well. The server sends a domino's total and id, not its halves: an id such as "d3-4" draws those
// halves, any other draws the total split as evenly as two halves allow.

/** One thing of a `strata.maths.combinations@1` question. */
export type CombinationItem = { id: string; value?: number; colour?: string; art?: string };

function halves(item: CombinationItem): [number, number] {
  const named = /(\d)-(\d)/.exec(item.id);
  if (named) return [Number(named[1]), Number(named[2])];
  const total = item.value ?? 0;
  return [Math.ceil(total / 2), Math.floor(total / 2)];
}

/** The words for a thing. */
export function combinationItemName(item: CombinationItem): string {
  if (item.art === "domino") return `domino ${halves(item).join(" and ")}`;
  if (item.art === "card") return `card ${format.integer(item.value ?? 0)}`;
  const words = [item.colour, item.art ?? "ball"].filter(Boolean).join(" ");
  return item.value === undefined ? words : `${words} ${format.integer(item.value)}`;
}

function Half({ n }: { n: number }) {
  return (
    <span className="grid size-8 grid-cols-3 content-center justify-items-center gap-0.5">
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className="size-2 rounded-pill bg-foreground" />
      ))}
    </span>
  );
}

/** The picture of a thing. */
export function CombinationArt({ item }: { item: CombinationItem }) {
  if (item.art === "domino") {
    const [a, b] = halves(item);
    return (
      <span aria-hidden className="flex items-center divide-x-2 divide-foreground">
        <Half n={a} />
        <Half n={b} />
      </span>
    );
  }
  if (item.art === "card" || (!item.colour && item.value !== undefined))
    return (
      <span aria-hidden className="type-title tabular-nums">
        {format.integer(item.value ?? 0)}
      </span>
    );
  return (
    <span
      aria-hidden
      className={cn("size-8 rounded-pill border-2 border-foreground", !item.colour && "bg-muted")}
      style={{ backgroundColor: item.colour }}
    />
  );
}

/** A coin of `value` pence. */
export function CoinArt({ value }: { value: number }) {
  return (
    <span
      aria-hidden
      className="flex size-11 items-center justify-center rounded-pill border-2 border-foreground bg-muted type-label tabular-nums"
    >
      {/* No space: British pence are written "5p". */}
      {format.integer(value)}p
    </span>
  );
}
