import { cn } from "../lib/utils";

// A shape cut into parts with some of them shaded, the picture a learner meets fractions in. Year 1 asks a learner
// to "recognise, find and name a half as one of two equal parts of an object, shape or quantity", and a quarter as one
// of four (national curriculum, mathematics, Year 1, fractions). Flashtap's owner, 2026-11-29: halves and quarters of
// shapes should come before quarter past and quarter to. Shaped that way because:
// - It is a picture, like `ClockFace`: an `img` named in words ("A circle cut into 4 equal parts, 1 shaded"), and an
//   app asking "Which shows a half?" passes its own `label` so the name never gives the answer away.
// - The usual pictures of a half or a quarter (`cut`): strips side by side, rows, a grid of four, cuts corner to
//   corner, slices of a circle. Shown many ways, a half is the idea and not one drawing of it.
// - `cut="unequal"` makes parts of different sizes: the most common mistake with a first fraction is calling any one
//   of two parts a half, so a round needs a shape cut in two that is not cut in halves.
// - Theme roles only: the shape is the card colour with the ink's outline, the shaded parts `primary`, so dark mode
//   needs nothing extra. Static: a picture to answer about, nothing moves.

/** The outline `FractionShape` cuts up. */
export type FractionOutline = "circle" | "square" | "rectangle" | "triangle";

/** How `FractionShape` cuts its shape: strips side by side, rows, a grid, corner to corner, or parts of unequal size. */
export type FractionCut = "strips" | "rows" | "grid" | "diagonal" | "unequal";

/** Every outline, in the order a gallery shows them. */
export const FRACTION_OUTLINES: readonly FractionOutline[] = ["circle", "square", "rectangle", "triangle"];

/** Props of `FractionShape`. */
export type FractionShapeProps = {
  /** The outline: a circle, a square, a rectangle or a triangle. */
  shape: FractionOutline;
  /** How many parts it is cut into, 1 to 8. */
  parts: number;
  /** How many parts are shaded (the first ones), or which (indices from 0). */
  shaded: number | readonly number[];
  /** How it is cut; `strips` by default (slices for a circle, whatever is asked). */
  cut?: FractionCut;
  /** Optional click/keyboard handler that turns each part into an interactive toggleable region. */
  onTogglePart?: (index: number) => void;
  /** Optional feedback status outlining the shape (`"correct"` or `"wrong"`). */
  status?: "correct" | "wrong";
  /** Disable interactive part toggling (for locked/review states). */
  disabled?: boolean;
  /** What a screen reader hears; by default the shape, its parts and how many are shaded, in words. */
  label?: string;
  /** Layout at the call site (its width; the shape keeps its proportions). */
  className?: string;
};

type Point = readonly [number, number];

const R = 92; // the circle's radius in the 200 by 200 view, leaving room for the outline
const C = 100;
// The rectangle sits in the middle of the square view, 200 by 130, so it reads as wider than the square.
const RECT = { x: 6, y: 35, w: 188, h: 130 } as const;
const SQUARE = { x: 8, y: 8, w: 184, h: 184 } as const;
const TRIANGLE: readonly Point[] = [
  [100, 10],
  [192, 182],
  [8, 182],
];

const poly = (points: readonly Point[]) => `M${points.map(([x, y]) => `${round(x)} ${round(y)}`).join(" L")} Z`;
const round = (n: number) => Math.round(n * 100) / 100;
const mid = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const lerp = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** Cut points from 0 to 1: equal, or (unequal) each part one size bigger than the one before. */
function stops(parts: number, unequal: boolean): number[] {
  const sizes = Array.from({ length: parts }, (_, i) => (unequal ? i + 1 : 1));
  const total = sizes.reduce((a, b) => a + b, 0);
  const out = [0];
  for (const s of sizes) out.push(out[out.length - 1] + s / total);
  out[out.length - 1] = 1;
  return out;
}

function slices(parts: number, unequal: boolean): string[] {
  if (parts === 1) return [`M${C - R} ${C} A${R} ${R} 0 1 1 ${C + R} ${C} A${R} ${R} 0 1 1 ${C - R} ${C} Z`];
  const at = (t: number): Point => [C + R * Math.sin(t * 2 * Math.PI), C - R * Math.cos(t * 2 * Math.PI)];
  const s = stops(parts, unequal);
  return s.slice(1).map((end, i) => {
    const [x0, y0] = at(s[i]);
    const [x1, y1] = at(end);
    const large = end - s[i] > 0.5 ? 1 : 0;
    return `M${C} ${C} L${round(x0)} ${round(y0)} A${R} ${R} 0 ${large} 1 ${round(x1)} ${round(y1)} Z`;
  });
}

function boxParts(box: { x: number; y: number; w: number; h: number }, parts: number, cut: FractionCut): string[] {
  const { x, y, w, h } = box;
  const corners: Point[] = [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ];
  if (cut === "diagonal" && (parts === 2 || parts === 4)) {
    if (parts === 2) return [poly([corners[0], corners[1], corners[2]]), poly([corners[0], corners[2], corners[3]])];
    const centre: Point = [x + w / 2, y + h / 2];
    return corners.map((p, i) => poly([p, corners[(i + 1) % 4], centre])); // four triangles of equal area
  }
  if (cut === "grid" && parts === 4) {
    const cx = x + w / 2;
    const cy = y + h / 2;
    return [
      poly([
        [x, y],
        [cx, y],
        [cx, cy],
        [x, cy],
      ]),
      poly([
        [cx, y],
        [x + w, y],
        [x + w, cy],
        [cx, cy],
      ]),
      poly([
        [cx, cy],
        [x + w, cy],
        [x + w, y + h],
        [cx, y + h],
      ]),
      poly([
        [x, cy],
        [cx, cy],
        [cx, y + h],
        [x, y + h],
      ]),
    ];
  }
  const s = stops(parts, cut === "unequal");
  return s.slice(1).map((end, i) =>
    cut === "rows"
      ? poly([
          [x, y + h * s[i]],
          [x + w, y + h * s[i]],
          [x + w, y + h * end],
          [x, y + h * end],
        ])
      : poly([
          [x + w * s[i], y],
          [x + w * end, y],
          [x + w * end, y + h],
          [x + w * s[i], y + h],
        ]),
  );
}

function triangleParts(parts: number, cut: FractionCut): string[] {
  const [top, right, left] = TRIANGLE;
  if (parts === 4 && cut !== "unequal" && cut !== "strips") {
    // The four triangles the midpoints of the sides make: equal, and the way a triangle is usually cut in quarters.
    const a = mid(top, right);
    const b = mid(right, left);
    const c = mid(left, top);
    return [poly([top, a, c]), poly([a, right, b]), poly([c, b, left]), poly([a, b, c])];
  }
  // Fans from the top corner to the base: equal bases give equal areas, unequal ones unequal.
  const s = stops(parts, cut === "unequal");
  return s.slice(1).map((end, i) => poly([top, lerp(left, right, s[i]), lerp(left, right, end)]));
}

/** The parts of a shape as SVG paths in a 200 by 200 view, in the order `shaded` counts them. */
export function fractionParts(shape: FractionOutline, parts: number, cut: FractionCut = "strips"): string[] {
  if (!Number.isInteger(parts) || parts < 1 || parts > 8) throw new RangeError(`parts must be 1 to 8, not ${parts}`);
  if (shape === "circle") return slices(parts, cut === "unequal");
  if (shape === "triangle") return triangleParts(parts, cut);
  return boxParts(shape === "square" ? SQUARE : RECT, parts, cut);
}

const NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight"];
const PART_NAMES: Record<number, [string, string]> = {
  2: ["half", "halves"],
  3: ["third", "thirds"],
  4: ["quarter", "quarters"],
  5: ["fifth", "fifths"],
  6: ["sixth", "sixths"],
  7: ["seventh", "sevenths"],
  8: ["eighth", "eighths"],
};

/**
 * A fraction as it is said: "one half", "three quarters", "two thirds". A whole is "one whole" ("two halves" is still
 * a whole, so `fractionWords(2, 2)` is "two halves"); 0 is "none".
 */
export function fractionWords(shaded: number, parts: number): string {
  if (shaded === 0) return "none";
  if (parts === 1) return "one whole";
  const [one, many] = PART_NAMES[parts] ?? [`part of ${parts}`, `parts of ${parts}`];
  return `${NUMBER_WORDS[shaded] ?? String(shaded)} ${shaded === 1 ? one : many}`;
}

const OUTLINE_WORDS: Record<FractionOutline, string> = {
  circle: "A circle",
  square: "A square",
  rectangle: "A rectangle",
  triangle: "A triangle",
};

/** A shape cut into parts, some of them shaded: the picture of a fraction (a half, a quarter, and not a half). */
export function FractionShape({
  shape,
  parts,
  shaded,
  cut = "strips",
  onTogglePart,
  status,
  disabled = false,
  label,
  className,
}: FractionShapeProps) {
  const paths = fractionParts(shape, parts, cut);
  const lit = new Set(typeof shaded === "number" ? paths.map((_, i) => i).slice(0, shaded) : shaded);
  const equal = cut === "unequal" && parts > 1 ? "unequal" : "equal";
  const said =
    label ??
    `${OUTLINE_WORDS[shape]} cut into ${parts} ${equal} part${parts === 1 ? "" : "s"}, ${lit.size} shaded${status ? `, ${status}` : ""}`;
  return (
    <svg
      viewBox="0 0 200 200"
      role={onTogglePart ? "group" : "img"}
      aria-label={said}
      data-status={status}
      className={cn("block aspect-square w-full", className)}
    >
      <g
        strokeWidth={status ? 5 : 3}
        strokeLinejoin="round"
        className={status === "correct" ? "stroke-success" : status === "wrong" ? "stroke-danger" : "stroke-foreground"}
      >
        {paths.map((d, i) => {
          const isShaded = lit.has(i);
          if (onTogglePart) {
            return (
              <path
                key={i}
                d={d}
                role="button"
                tabIndex={disabled ? -1 : 0}
                aria-pressed={isShaded}
                aria-disabled={disabled || undefined}
                aria-label={`Part ${i + 1} of ${parts}, ${isShaded ? "shaded" : "unshaded"}`}
                data-part={i}
                data-shaded={isShaded || undefined}
                onClick={() => {
                  if (!disabled) onTogglePart(i);
                }}
                onKeyDown={(e) => {
                  if (disabled) return;
                  if (e.key === "Enter" && !e.repeat) {
                    onTogglePart(i);
                  } else if (e.key === " ") {
                    e.preventDefault();
                  }
                }}
                onKeyUp={(e) => {
                  if (disabled) return;
                  if (e.key === " ") {
                    e.preventDefault();
                    onTogglePart(i);
                  }
                }}
                className={cn(
                  isShaded ? "fill-primary" : "fill-card",
                  !disabled
                    ? "cursor-pointer hover:opacity-90 focus-visible:outline-2 focus-visible:outline-ring"
                    : "cursor-not-allowed opacity-70",
                )}
              />
            );
          }
          return (
            <path
              key={i}
              d={d}
              data-shaded={isShaded || undefined}
              className={isShaded ? "fill-primary" : "fill-card"}
            />
          );
        })}
      </g>
    </svg>
  );
}
