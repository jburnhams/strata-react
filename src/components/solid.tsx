import { cn } from "../lib/utils";

// A 3-D shape drawn, the picture a learner names one from. Year 1 asks a learner to "recognise and name common 2-D and
// 3-D shapes, including cuboids (including cubes), pyramids and spheres" (national curriculum, mathematics, Year 1,
// geometry); Flashtap (2026-11-30) finds the cube, the sphere, the cone and the cylinder. Shaped that way because:
// - The drawing a classroom uses: three faces seen, each a step along the primary's ramp, and the edges behind dashed
//   through them, so
//   a cube is not a hexagon and a cylinder is not a rectangle. The shading is the primary's ramp, so dark mode and a
//   product's own palette need nothing here.
// - An `img` named "A cube"; an app asking "Find the cube" passes its own `label` so the name never gives it away.

/** The 3-D shapes `Solid` draws. */
export type SolidShape = "cube" | "cuboid" | "sphere" | "cylinder" | "cone" | "pyramid" | "prism";

/** Every shape, in the order a gallery shows them. */
export const SOLID_SHAPES: readonly SolidShape[] = ["cube", "cuboid", "sphere", "cylinder", "cone", "pyramid", "prism"];

/** Props of `Solid`. */
export type SolidProps = {
  /** The shape: cube, cuboid, sphere, cylinder, cone, square-based pyramid or triangular prism. */
  shape: SolidShape;
  /** What a screen reader hears; by default the shape's name ("A cube"). */
  label?: string;
  /** Layout at the call site (its width; the drawing keeps its proportions). */
  className?: string;
};

const WORDS: Record<SolidShape, string> = {
  cube: "A cube",
  cuboid: "A cuboid",
  sphere: "A sphere",
  cylinder: "A cylinder",
  cone: "A cone",
  pyramid: "A pyramid",
  prism: "A triangular prism",
};

type P = readonly [number, number];
const path = (...points: P[]) => `M${points.map(([x, y]) => `${x} ${y}`).join(" L")} Z`;
const line = (a: P, b: P) => `M${a[0]} ${a[1]} L${b[0]} ${b[1]}`;

const TOP = "fill-primary-3";
const FRONT = "fill-primary-5";
const SIDE = "fill-primary-7";
const HIDDEN = { strokeDasharray: "6 6", className: "fill-none stroke-muted-foreground" } as const;

/** A box seen from above and to the right: its front corner at (x, y), w wide, h high and d deep (drawn up and right). */
function Box({ x, y, w, h, d }: { x: number; y: number; w: number; h: number; d: number }) {
  const dx = d * 0.7;
  const dy = -d * 0.5;
  const a: P = [x, y];
  const b: P = [x + w, y];
  const c: P = [x + w, y + h];
  const e: P = [x, y + h];
  const back = (p: P): P => [p[0] + dx, p[1] + dy];
  return (
    <>
      <path d={path(a, b, back(b), back(a))} className={TOP} />
      <path d={path(a, b, c, e)} className={FRONT} />
      <path d={path(b, back(b), back(c), c)} className={SIDE} />
      <path d={line(back(e), e)} {...HIDDEN} />
      <path d={line(back(e), back(a))} {...HIDDEN} />
      <path d={line(back(e), back(c))} {...HIDDEN} />
    </>
  );
}

function Drawing({ shape }: { shape: SolidShape }) {
  switch (shape) {
    case "cube":
      return <Box x={30} y={70} w={110} h={110} d={60} />;
    case "cuboid":
      return <Box x={12} y={95} w={140} h={80} d={60} />;
    case "sphere":
      return (
        <>
          <circle cx={100} cy={100} r={85} className={FRONT} />
          <path d="M15 100 A85 24 0 0 1 185 100" {...HIDDEN} />
          <path d="M15 100 A85 24 0 0 0 185 100" className="fill-none" />
        </>
      );
    case "cylinder":
      return (
        <>
          <path d="M40 45 L40 160 A60 18 0 0 0 160 160 L160 45 Z" className={FRONT} />
          <path d="M40 160 A60 18 0 0 1 160 160" {...HIDDEN} />
          <ellipse cx={100} cy={45} rx={60} ry={18} className={TOP} />
        </>
      );
    case "cone":
      return (
        <>
          <path d="M100 15 L35 160 A65 20 0 0 0 165 160 Z" className={FRONT} />
          <path d="M35 160 A65 20 0 0 1 165 160" {...HIDDEN} />
        </>
      );
    case "pyramid": {
      const apex: P = [95, 15];
      const fl: P = [25, 170];
      const fr: P = [135, 170];
      const br: P = [180, 135];
      const bl: P = [70, 135];
      return (
        <>
          <path d={path(apex, fl, fr)} className={FRONT} />
          <path d={path(apex, fr, br)} className={SIDE} />
          <path d={line(bl, fl)} {...HIDDEN} />
          <path d={line(bl, br)} {...HIDDEN} />
          <path d={line(bl, apex)} {...HIDDEN} />
        </>
      );
    }
    case "prism": {
      const a: P = [20, 175];
      const b: P = [120, 175];
      const c: P = [70, 90];
      const back = (p: P): P => [p[0] + 60, p[1] - 55];
      return (
        <>
          <path d={path(c, back(c), back(b), b)} className={SIDE} />
          <path d={path(a, b, c)} className={FRONT} />
          <path d={line(back(a), back(b))} {...HIDDEN} />
          <path d={line(back(a), back(c))} {...HIDDEN} />
          <path d={line(back(a), a)} {...HIDDEN} />
        </>
      );
    }
  }
}

/** A 3-D shape drawn with its faces shaded and its hidden edges dashed: cube, cuboid, sphere, cylinder, cone and more. */
export function Solid({ shape, label, className }: SolidProps) {
  return (
    <svg
      viewBox="0 0 200 200"
      role="img"
      aria-label={label ?? WORDS[shape]}
      className={cn("block aspect-square w-full", className)}
    >
      <g strokeWidth={3} strokeLinejoin="round" className="stroke-foreground">
        <Drawing shape={shape} />
      </g>
    </svg>
  );
}

/** A 3-D shape's name as it is said: "a cube", "a triangular prism". */
export function solidWords(shape: SolidShape): string {
  return WORDS[shape].replace(/^A/, "a");
}
