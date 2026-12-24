import { cn } from "../lib/utils";

// A flat shape built from its definition: a regular polygon of any number of sides, the named triangles and
// quadrilaterals, circle, ellipse, semicircle and star. Shaped that way because:
// - The corners are computed, so a hexagon's sides are equal and a right angle is a right angle at any size.
// - `ratio` is width to height for the shapes that have one; a regular shape has none to get wrong.
// - `fill` is any CSS colour, for "a red circle"; without it the shape takes the theme's primary.
// - `rotate` turns it, so a square is not only ever seen resting on its side.

/** The shapes `FlatShape` draws; `regular` takes `sides`. */
export type FlatShapeKind =
  | "circle"
  | "ellipse"
  | "semicircle"
  | "square"
  | "rectangle"
  | "triangle"
  | "right_triangle"
  | "rhombus"
  | "parallelogram"
  | "trapezium"
  | "kite"
  | "regular"
  | "star";

/** Every kind, in the order a gallery shows them. */
export const FLAT_SHAPES: readonly FlatShapeKind[] = [
  "circle",
  "ellipse",
  "semicircle",
  "square",
  "rectangle",
  "triangle",
  "right_triangle",
  "rhombus",
  "parallelogram",
  "trapezium",
  "kite",
  "regular",
  "star",
];

/** Props of `FlatShape`. */
export type FlatShapeProps = {
  shape: FlatShapeKind;
  /** Sides of a `regular` polygon (3 to 12) or points of a `star` (3 to 12); 5 by default. */
  sides?: number;
  /** Width to height (0.25 to 4) of an ellipse, rectangle, right triangle, rhombus, parallelogram, trapezium or kite. */
  ratio?: number;
  /** A CSS colour; the theme's primary by default. */
  fill?: string;
  /** Degrees clockwise. */
  rotate?: number;
  /** What a screen reader hears; by default the shape's name. */
  label?: string;
  className?: string;
};

const POLYGONS = [
  "triangle",
  "square",
  "pentagon",
  "hexagon",
  "heptagon",
  "octagon",
  "nonagon",
  "decagon",
  "hendecagon",
  "dodecagon",
];
const RATIOS: Partial<Record<FlatShapeKind, number>> = {
  ellipse: 1.6,
  rectangle: 1.6,
  right_triangle: 1.3,
  rhombus: 0.7,
  parallelogram: 1.5,
  trapezium: 1.5,
  kite: 0.75,
};

/** A shape's name as said: "a hexagon", "an equilateral triangle", "a 7-pointed star". */
export function flatShapeWords(shape: FlatShapeKind, sides = 5): string {
  if (shape === "regular") {
    const name = POLYGONS[sides - 3];
    return sides === 3 ? "an equilateral triangle" : sides === 4 ? "a square" : `${sides === 8 ? "an" : "a"} ${name}`;
  }
  if (shape === "star") return `${sides === 8 || sides === 11 ? "an" : "a"} ${sides}-pointed star`;
  if (shape === "ellipse") return "an ellipse";
  if (shape === "triangle") return "an equilateral triangle";
  if (shape === "right_triangle") return "a right-angled triangle";
  return `a ${shape}`;
}

type P = [number, number];
const around = (n: number, radius: (i: number) => number, start: number): P[] =>
  Array.from({ length: n }, (_, i) => {
    const t = start + (i * 2 * Math.PI) / n;
    return [radius(i) * Math.sin(t), -radius(i) * Math.cos(t)];
  });

/** A shape's corners about any centre, in any scale; `FlatShape` fits them to its box. */
function corners(shape: FlatShapeKind, sides: number, ratio: number): P[] {
  const w = ratio;
  switch (shape) {
    case "square":
      return [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ];
    case "rectangle":
      return [
        [0, 0],
        [w, 0],
        [w, 1],
        [0, 1],
      ];
    case "triangle":
      return around(3, () => 1, 0);
    case "right_triangle":
      return [
        [0, 0],
        [w, 1],
        [0, 1],
      ];
    case "rhombus":
      return [
        [w / 2, 0],
        [w, 0.5],
        [w / 2, 1],
        [0, 0.5],
      ];
    case "parallelogram":
      return [
        [w * 0.25, 0],
        [w * 1.25, 0],
        [w, 1],
        [0, 1],
      ];
    case "trapezium":
      return [
        [w * 0.25, 0],
        [w * 0.75, 0],
        [w, 1],
        [0, 1],
      ];
    case "kite":
      return [
        [w / 2, 0],
        [w, 0.33],
        [w / 2, 1],
        [0, 0.33],
      ];
    case "star":
      return around(sides * 2, (i) => (i % 2 ? 0.45 : 1), 0);
    default:
      // A regular polygon rests on a side, not on a corner.
      return around(sides, () => 1, Math.PI / sides - Math.PI);
  }
}

const n2 = (n: number) => Math.round(n * 100) / 100;

/** A flat shape: circle, polygon, quadrilateral or star, with its size, colour and turn as parameters. */
export function FlatShape({ shape, sides = 5, ratio, fill, rotate = 0, label, className }: FlatShapeProps) {
  const r = ratio ?? RATIOS[shape] ?? 1;
  if (!Number.isInteger(sides) || sides < 3 || sides > 12)
    throw new RangeError(`A shape has 3 to 12 sides, not ${sides}.`);
  if (!(r >= 0.25 && r <= 4)) throw new RangeError(`A ratio is 0.25 to 4, not ${ratio}.`);
  let body: React.ReactNode;
  if (shape === "circle" || shape === "ellipse") {
    const rx = shape === "circle" ? 85 : r >= 1 ? 85 : 85 * r;
    const ry = shape === "circle" ? 85 : r >= 1 ? 85 / r : 85;
    body = <ellipse cx={100} cy={100} rx={n2(rx)} ry={n2(ry)} />;
  } else if (shape === "semicircle") {
    body = <path d="M15 142.5 A85 85 0 0 1 185 142.5 Z" />;
  } else {
    // Turned here, not by an SVG transform, so a turned shape is fitted to the box and never clipped.
    const t = (rotate * Math.PI) / 180;
    const points = corners(shape, sides, r).map(([x, y]): P => [
      x * Math.cos(t) - y * Math.sin(t),
      x * Math.sin(t) + y * Math.cos(t),
    ]);
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const k = 170 / Math.max(right - left, bottom - top);
    const at = ([x, y]: P) => `${n2(100 + (x - (left + right) / 2) * k)},${n2(100 + (y - (top + bottom) / 2) * k)}`;
    body = <polygon points={points.map(at).join(" ")} />;
  }
  const words = flatShapeWords(shape, sides);
  return (
    <svg
      viewBox="0 0 200 200"
      role="img"
      aria-label={label ?? words[0].toUpperCase() + words.slice(1)}
      className={cn("block aspect-square w-full", className)}
    >
      <g
        transform={
          rotate && (shape === "circle" || shape === "ellipse" || shape === "semicircle")
            ? `rotate(${rotate} 100 100)`
            : undefined
        }
        fill={fill}
        strokeWidth={3}
        strokeLinejoin="round"
        className={cn("stroke-foreground", !fill && "fill-primary")}
      >
        {body}
      </g>
    </svg>
  );
}
