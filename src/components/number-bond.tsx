import { cn } from "../lib/utils";
import { numberWord } from "../lib/number-words";

// A number bond: a whole with two parts under it, the picture of "seven is three and four". Learning-research's
// number-bond recall round (`exercises/catalog/trial-flashtap.json`, `number_bonds_recall`) needs one part hidden, so the
// picture takes `null` for a part to leave as a box. Shaped that way because:
// - The whole sits above and the parts below, joined by lines, so a child reads the bond as "parts make the whole" and
//   a missing part is the one box left, not a question printed on the page.
// - Numbers are drawn as numerals, because a bond is read as a sum in the classroom; the accessible name says the
//   same thing in words, and `label` replaces it when the picture is the question.
// - Theme roles only: the rings are the ink, the whole is `primary`, a missing part is an empty box the card colour.
// - The whole can be hidden too (`null`), for "find the whole" (strata-react #507, Flashtap's bond round): the same empty
//   box sits where the whole is, and both parts must be known, because a bond with only one of three numbers shown has
//   no single answer.

const VIEW_W = 240;
const VIEW_H = 200;
const WHOLE = { x: VIEW_W / 2, y: 46, r: 30 };
const PARTS = [
  { x: VIEW_W / 4 + 10, y: 150, r: 26 },
  { x: (VIEW_W * 3) / 4 - 10, y: 150, r: 26 },
] as const;
const MAX_WHOLE = 100;

/** Props of `NumberBond`. */
export type NumberBondProps = {
  /** The whole: a whole number from 0 to 100; `null` hides it as an empty box, for "find the whole" (both parts must then be known). */
  whole: number | null;
  /** The two parts; `null` leaves that part as an empty box for the child to fill in. */
  parts: readonly [number | null, number | null];
  /** What a screen reader hears; by default the bond in words, with a missing part said as "a missing part". */
  label?: string;
  /** Layout at the call site (its width; the picture keeps its proportions). */
  className?: string;
};

/** A whole or part in words up to twenty, the numeral above, so a screen reader says "seven". */
function spoken(n: number): string {
  return numberWord(n) ?? String(n);
}

/** The bond in words: "Seven, made of three and four"; a `null` part is "a missing part". */
export function numberBondWords(whole: number | null, parts: readonly [number | null, number | null]): string {
  const [a, b] = parts.map((p) => (p === null ? "a missing part" : spoken(p)));
  if (whole === null) return `A missing whole, made of ${a} and ${b}`;
  return `${spoken(whole)[0].toUpperCase()}${spoken(whole).slice(1)}, made of ${a} and ${b}`;
}

/** A number bond with its whole above and its two parts below; a `null` part is an empty box. */
export function NumberBond({ whole, parts, label, className }: NumberBondProps) {
  const [a, b] = parts;
  if (whole === null) {
    if (a === null || b === null) throw new RangeError("a bond with a hidden whole needs both parts");
  } else if (!Number.isInteger(whole) || whole < 0 || whole > MAX_WHOLE) {
    throw new RangeError(`whole must be a whole number from 0 to ${MAX_WHOLE}, not ${whole}`);
  }
  const room = whole ?? MAX_WHOLE;
  for (const part of parts)
    if (part !== null && (!Number.isInteger(part) || part < 0 || part > room))
      throw new RangeError(`a part must be a whole number from 0 to ${room}, not ${part}`);
  if (whole === null && a !== null && b !== null && a + b > MAX_WHOLE)
    throw new RangeError(`the parts must add up to no more than ${MAX_WHOLE}, not ${a + b}`);
  if (whole !== null && a !== null && b !== null && a + b !== whole)
    throw new RangeError(`the parts must add up to ${whole}, not ${a + b}`);
  return (
    <svg
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      role="img"
      aria-label={label ?? numberBondWords(whole, parts)}
      className={cn("block w-full", className)}
    >
      {PARTS.map((p, i) => (
        <line
          key={`line-${i}`}
          x1={WHOLE.x}
          y1={WHOLE.y + WHOLE.r}
          x2={p.x}
          y2={p.y - p.r}
          strokeWidth={3}
          className="stroke-foreground"
        />
      ))}
      {whole === null ? (
        <rect
          x={WHOLE.x - WHOLE.r}
          y={WHOLE.y - WHOLE.r}
          width={WHOLE.r * 2}
          height={WHOLE.r * 2}
          rx={6}
          strokeWidth={3}
          strokeDasharray="6 4"
          className="fill-card stroke-foreground"
        />
      ) : (
        <>
          <circle cx={WHOLE.x} cy={WHOLE.y} r={WHOLE.r} strokeWidth={3} className="fill-primary stroke-primary" />
          <text x={WHOLE.x} y={WHOLE.y + 9} textAnchor="middle" fontSize={26} className="fill-primary-foreground">
            {whole}
          </text>
        </>
      )}
      {PARTS.map((p, i) => {
        const part = parts[i];
        return part === null ? (
          <rect
            key={`part-${i}`}
            x={p.x - p.r}
            y={p.y - p.r}
            width={p.r * 2}
            height={p.r * 2}
            rx={6}
            strokeWidth={3}
            strokeDasharray="6 4"
            className="fill-card stroke-foreground"
          />
        ) : (
          <g key={`part-${i}`}>
            <circle cx={p.x} cy={p.y} r={p.r} strokeWidth={3} className="fill-card stroke-primary" />
            <text x={p.x} y={p.y + 8} textAnchor="middle" fontSize={22} className="fill-foreground">
              {part}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
