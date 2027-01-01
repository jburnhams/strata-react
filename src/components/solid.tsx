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
  /** Relative width, height and depth, each 0.2 to 1: a tall cylinder is `{ width: 0.5 }`, a flat box `{ height: 0.3 }`. A cube and a sphere have none. */
  size?: { width?: number; height?: number; depth?: number };
  /** Sides of a pyramid's or prism's regular base, 3 to 8; a square pyramid and a triangular prism by default. */
  sides?: number;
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

// The default pyramid (top, then the base from the front left) and the default prism's front face.
const PYRAMID: [P, P, P, P, P] = [
  [95, 15],
  [25, 170],
  [135, 170],
  [180, 135],
  [70, 135],
];
const PRISM: [P, P, P] = [
  [20, 175],
  [120, 175],
  [70, 90],
];
const prismBack = (p: P): P => [p[0] + 60, p[1] - 55];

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

const n2 = (n: number) => Math.round(n * 100) / 100;

/** A pyramid or prism on a regular n-sided base, projected as `Box` is, so an edge is dashed exactly when every face
 * meeting it is turned away. */
function Polyhedron({ kind, n, w, h, d }: { kind: "pyramid" | "prism"; n: number; w: number; h: number; d: number }) {
  // The pyramid stands on its base; the prism lies with its two n-sided ends facing front and back.
  const ring = Array.from({ length: n }, (_, i) => {
    const t = Math.PI / n + (i * 2 * Math.PI) / n;
    return [Math.sin(t), Math.cos(t)] as const;
  });
  type V = readonly [number, number, number]; // right, up, back
  const points: V[] =
    kind === "pyramid"
      ? [...ring.map(([x, y]): V => [(x * w) / 2, 0, (-y * d) / 2]), [0, h, 0]]
      : [
          ...ring.map(([x, y]): V => [(x * w) / 2, (-y * h) / 2, 0]),
          ...ring.map(([x, y]): V => [(x * w) / 2, (-y * h) / 2, d]),
        ];
  const next = (i: number) => (i + 1) % n;
  const faces: number[][] =
    kind === "pyramid"
      ? [ring.map((_, i) => i), ...ring.map((_, i) => [i, next(i), n])]
      : [ring.map((_, i) => i), ring.map((_, i) => i + n), ...ring.map((_, i) => [i, next(i), next(i) + n, i + n])];
  const flat = points.map(([x, y, z]) => [x + z * 0.7, -y - z * 0.5] as const);
  const xs = flat.map((p) => p[0]);
  const ys = flat.map((p) => p[1]);
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const k = 170 / Math.max(right - left, bottom - top);
  const at = flat.map(([x, y]): P => [n2(100 + (x - (left + right) / 2) * k), n2(100 + (y - (top + bottom) / 2) * k)]);
  const middle = [0, 1, 2].map((a) => points.reduce((s, p) => s + p[a], 0) / points.length);
  const view = [0.7, 0.5, -1]; // towards the eye: the projection's own direction
  const seen = faces.map((f) => {
    const [a, b, c] = [points[f[0]], points[f[1]], points[f[2]]];
    const u = [0, 1, 2].map((i) => b[i] - a[i]);
    const v = [0, 1, 2].map((i) => c[i] - a[i]);
    let normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (normal.reduce((s, x, i) => s + x * (a[i] - middle[i]), 0) < 0) normal = normal.map((x) => -x);
    return { normal, visible: normal.reduce((s, x, i) => s + x * view[i], 0) > 1e-9 };
  });
  const edges = new Map<string, { a: number; b: number; visible: boolean }>();
  faces.forEach((f, i) =>
    f.forEach((a, j) => {
      const b = f[(j + 1) % f.length];
      const key = a < b ? `${a} ${b}` : `${b} ${a}`;
      edges.set(key, { a, b, visible: seen[i].visible || (edges.get(key)?.visible ?? false) });
    }),
  );
  const shade = ([x, y, z]: number[]) =>
    Math.abs(y) >= Math.abs(x) && y > 0 ? TOP : Math.abs(z) > Math.abs(x) ? FRONT : SIDE;
  return (
    <>
      {faces.map(
        (f, i) =>
          seen[i].visible && (
            <path key={f.join(" ")} d={path(...f.map((v) => at[v]))} className={shade(seen[i].normal)} />
          ),
      )}
      {[...edges].map(([key, e]) => !e.visible && <path key={key} d={line(at[e.a], at[e.b])} {...HIDDEN} />)}
    </>
  );
}

/** A cylinder or cone `w` wide and `h` high, centred. */
function Round({ cone, w, h }: { cone: boolean; w: number; h: number }) {
  const rx = n2(w / 2);
  const ry = n2(w * 0.15);
  const top = n2(100 - h / 2);
  const base = n2(100 + h / 2);
  const [l, r] = [n2(100 - rx), n2(100 + rx)];
  return (
    <>
      <path
        d={
          cone
            ? `M100 ${top} L${l} ${base} A${rx} ${ry} 0 0 0 ${r} ${base} Z`
            : `M${l} ${top} L${l} ${base} A${rx} ${ry} 0 0 0 ${r} ${base} L${r} ${top} Z`
        }
        className={FRONT}
      />
      <path d={`M${l} ${base} A${rx} ${ry} 0 0 1 ${r} ${base}`} {...HIDDEN} />
      {!cone && <ellipse cx={100} cy={top} rx={rx} ry={ry} className={TOP} />}
    </>
  );
}

function Drawing({ shape, size, sides }: Pick<SolidProps, "shape" | "size" | "sides">) {
  if (size || sides !== undefined) {
    const { width = 1, height = 1, depth = 1 } = size ?? {};
    for (const v of [width, height, depth]) {
      if (!(v >= 0.2 && v <= 1)) throw new RangeError(`A solid's width, height and depth are 0.2 to 1, not ${v}.`);
    }
    if (sides !== undefined && (!Number.isInteger(sides) || sides < 3 || sides > 8)) {
      throw new RangeError(`A base has 3 to 8 sides, not ${sides}.`);
    }
    if (shape === "cuboid") {
      const [w, h, d] = [n2(125 * width), n2(125 * height), n2(70 * depth)];
      return <Box x={n2(100 - (w + d * 0.7) / 2)} y={n2(100 - (h - d * 0.5) / 2)} w={w} h={h} d={d} />;
    }
    if (shape === "cylinder" || shape === "cone")
      return <Round cone={shape === "cone"} w={150 * width} h={140 * height} />;
    if (shape === "pyramid" || shape === "prism") {
      return <Polyhedron kind={shape} n={sides ?? (shape === "prism" ? 3 : 4)} w={width} h={height} d={depth} />;
    }
  }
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
      const [apex, fl, fr, br, bl] = PYRAMID;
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
      const [a, b, c] = PRISM;
      const back = prismBack;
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

const BASES = ["triangular", "square-based", "pentagonal", "hexagonal", "heptagonal", "octagonal"];

function basedWords(shape: SolidShape, sides?: number): string {
  if (!sides || (shape !== "prism" && shape !== "pyramid")) return WORDS[shape];
  const base = shape === "prism" && sides === 4 ? "square" : BASES[sides - 3];
  return `${sides === 8 ? "An" : "A"} ${base} ${shape}`;
}

/** Where a drawn solid's corners and edges are, in the drawing's 200 by 200 box, hidden ones too: for a board whose
 * learner presses them to count. Only the five flat-faced drawings `ShapePropertiesBoard` asks about. */
export function solidParts({ shape, size }: Pick<SolidProps, "shape" | "size">): { corners: P[]; edges: [P, P][] } {
  const joined = (corners: P[], pairs: readonly (readonly [number, number])[]) => ({
    corners,
    edges: pairs.map(([a, b]): [P, P] => [corners[a]!, corners[b]!]),
  });
  if (shape === "cube" || shape === "cuboid") {
    const { width = 1, height = 1, depth = 1 } = size ?? {};
    const [w, h, d] =
      shape === "cube" ? [110, 110, 60] : size ? [n2(125 * width), n2(125 * height), n2(70 * depth)] : [140, 80, 60];
    const [x, y] =
      shape === "cube" ? [30, 70] : size ? [n2(100 - (w + d * 0.7) / 2), n2(100 - (h - d * 0.5) / 2)] : [12, 95];
    const front: P[] = [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ];
    const ring = [0, 1, 2, 3];
    return joined(
      [...front, ...front.map(([px, py]): P => [px + d * 0.7, py - d * 0.5])],
      ring.flatMap((i) => [[i, (i + 1) % 4] as const, [i + 4, ((i + 1) % 4) + 4] as const, [i, i + 4] as const]),
    );
  }
  if (shape === "pyramid")
    return joined(PYRAMID, [
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 1],
      [0, 1],
      [0, 2],
      [0, 3],
      [0, 4],
    ]);
  if (shape === "prism")
    return joined(
      [...PRISM, ...PRISM.map(prismBack)],
      [0, 1, 2].flatMap((i) => [[i, (i + 1) % 3] as const, [i + 3, ((i + 1) % 3) + 3] as const, [i, i + 3] as const]),
    );
  return { corners: [], edges: [] };
}

/** A 3-D shape drawn with its faces shaded and its hidden edges dashed: cube, cuboid, sphere, cylinder, cone and more. */
export function Solid({ shape, size, sides, label, className }: SolidProps) {
  return (
    <svg
      viewBox="0 0 200 200"
      role="img"
      aria-label={label ?? basedWords(shape, sides)}
      className={cn("block aspect-square w-full", className)}
    >
      <g strokeWidth={3} strokeLinejoin="round" className="stroke-foreground">
        <Drawing shape={shape} size={size} sides={sides} />
      </g>
    </svg>
  );
}

/** A 3-D shape's name as it is said: "a cube", "a triangular prism". */
export function solidWords(shape: SolidShape): string {
  return WORDS[shape].replace(/^A/, "a");
}
