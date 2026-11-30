import { cn } from "../lib/utils";

// A coin or a note drawn, the picture a learner meets money in. Year 1 asks a learner to "recognise and know the value
// of different denominations of coins and notes" (national curriculum, mathematics, Year 1, measurement); Flashtap
// (2026-11-30) finds the coin and asks which is worth more. Shaped that way because:
// - Drawn, never a photo: a photo of a coin is a picture of one coin from one year, and the drawing shows what tells
//   coins apart. Each coin has its own outline (round; the seven curved sides of 20p and 50p; the twelve sides of £1),
//   its own metal (copper, silver, gold; £1 and £2 two metals) and its value written on it, as play coins have.
// - `toScale` draws each coin at its size beside the £2 coin (a 5p is the smallest, a 50p bigger than a 10p), which
//   is a cue a learner uses with real coins; a tile on its own fills its box. Notes always fill it.
// - The metals are roles (`coin-copper`, `coin-silver`, `coin-gold`, with `coin-ink` for the value), named in the
//   contract and set in the theme like the status roles, so a product with its own look sets them and dark mode needs
//   nothing in the component. A note is the card with the primary's band: the number tells a note's value, and a
//   colour that only looks like the real note's would teach the wrong one.
// - An `img` named "A 20p coin" or "A £5 note"; an app asking "Find the 20p" passes its own `label` so the name never
//   gives the answer away.

/** A UK coin or note's value in pence: 1p to £2 coins, then £5, £10 and £20 notes. */
export type MoneyValue = 1 | 2 | 5 | 10 | 20 | 50 | 100 | 200 | 500 | 1000 | 2000;

/** Every coin, smallest value first. */
export const COINS: readonly MoneyValue[] = [1, 2, 5, 10, 20, 50, 100, 200];
/** Every note a Year 1 learner meets, smallest first. */
export const NOTES: readonly MoneyValue[] = [500, 1000, 2000];

/** Props of `Money`. */
export type MoneyProps = {
  /** The value in pence: a coin from 1 to 200, or a note of 500, 1000 or 2000. */
  pence: MoneyValue;
  /** Draw a coin at its size beside a £2 coin, rather than filling the box (notes always fill it). */
  toScale?: boolean;
  /** What a screen reader hears; by default "A 20p coin" or "A £5 note". */
  label?: string;
  /** Layout at the call site (its width; the drawing keeps its proportions). */
  className?: string;
};

type Metal = "copper" | "silver" | "gold";
type Outline = "round" | "seven" | "twelve";

// Diameters in millimetres (the Royal Mint's specifications), the £2 coin the largest.
const COIN: Record<number, { mm: number; outline: Outline; metal: Metal; centre?: Metal }> = {
  1: { mm: 20.3, outline: "round", metal: "copper" },
  2: { mm: 25.9, outline: "round", metal: "copper" },
  5: { mm: 18, outline: "round", metal: "silver" },
  10: { mm: 24.5, outline: "round", metal: "silver" },
  20: { mm: 21.4, outline: "seven", metal: "silver" },
  50: { mm: 27.3, outline: "seven", metal: "silver" },
  100: { mm: 23.43, outline: "twelve", metal: "gold", centre: "silver" },
  200: { mm: 28.4, outline: "round", metal: "gold", centre: "silver" },
};
const LARGEST = 28.4;

const FILL: Record<Metal, string> = { copper: "fill-coin-copper", silver: "fill-coin-silver", gold: "fill-coin-gold" };

const round = (n: number) => Math.round(n * 100) / 100;

/** The outline of a coin of radius `r` about (100, 100) as an SVG path: a circle, a Reuleaux heptagon (20p and 50p,
 * seven arcs each centred on the opposite corner, so the coin is the same width every way) or a twelve-sided polygon. */
export function coinOutline(outline: Outline, r: number): string {
  if (outline === "round") return `M${100 - r} 100 A${r} ${r} 0 1 1 ${100 + r} 100 A${r} ${r} 0 1 1 ${100 - r} 100 Z`;
  const n = outline === "seven" ? 7 : 12;
  const at = (i: number): [number, number] => {
    const t = (i / n) * 2 * Math.PI;
    return [round(100 + r * Math.sin(t)), round(100 - r * Math.cos(t))];
  };
  const corners = Array.from({ length: n }, (_, i) => at(i));
  if (n === 12) return `M${corners.map(([x, y]) => `${x} ${y}`).join(" L")} Z`;
  // A Reuleaux polygon's arcs have the radius of its longest diagonal.
  const [ax, ay] = corners[0];
  const [bx, by] = corners[3];
  const d = round(Math.hypot(ax - bx, ay - by));
  return `M${ax} ${ay} ${corners
    .slice(1)
    .concat([corners[0]])
    .map(([x, y]) => `A${d} ${d} 0 0 1 ${x} ${y}`)
    .join(" ")} Z`;
}

/** A value as it is written on a coin or a note: "20p", "£1", "£10". */
export function moneyWords(pence: MoneyValue): string {
  return pence < 100 ? `${pence}p` : `£${pence / 100}`;
}

/** A UK coin or note, drawn: its outline, its metal and its value. */
export function Money({ pence, toScale = false, label, className }: MoneyProps) {
  const written = moneyWords(pence);
  const coin = COIN[pence];
  const said = label ?? `A ${written} ${coin ? "coin" : "note"}`;
  if (!coin) {
    return (
      <svg viewBox="0 0 200 110" role="img" aria-label={said} className={cn("block w-full", className)}>
        <rect x={4} y={4} width={192} height={102} rx={8} strokeWidth={3} className="fill-card stroke-foreground" />
        <rect x={4} y={4} width={46} height={102} rx={8} className="fill-primary" />
        <rect x={30} y={4} width={20} height={102} className="fill-primary" />
        <text
          x={124}
          y={57}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={52}
          fontWeight={700}
          className="fill-foreground font-sans"
        >
          {written}
        </text>
      </svg>
    );
  }
  const r = 94 * (toScale ? coin.mm / LARGEST : 1);
  const outer = coinOutline(coin.outline, r);
  const centreR = r * 0.68;
  const size = written.length > 2 ? 0.5 : 0.62; // "£1" and "20p" fit the same width
  return (
    <svg viewBox="0 0 200 200" role="img" aria-label={said} className={cn("block aspect-square w-full", className)}>
      <path d={outer} strokeWidth={3} strokeLinejoin="round" className={cn(FILL[coin.metal], "stroke-foreground")} />
      {coin.centre ? (
        <path
          d={coinOutline("round", centreR)}
          strokeWidth={2}
          className={cn(FILL[coin.centre], "stroke-coin-ink")}
          data-centre={coin.centre}
        />
      ) : (
        <path d={coinOutline(coin.outline, r * 0.86)} strokeWidth={1.5} className="fill-none stroke-coin-ink" />
      )}
      <text
        x={100}
        y={100}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={round(r * size)}
        fontWeight={700}
        className="fill-coin-ink font-sans"
      >
        {written}
      </text>
    </svg>
  );
}
