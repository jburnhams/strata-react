import { cn } from "../lib/utils";

// A national flag built from its construction sheet: rectangles, crosses and saltires on the flag's own units, so
// its proportions are right at any size. Shaped that way because:
// - Geometry, not an illustration: a picture of a flag that is slightly wrong teaches the wrong flag.
// - Each flag keeps its own aspect ratio (Belgium 13:15, the Union Flag 1:2, Switzerland square).
// - Colours are the flag's own, literal in both colour schemes: a theme must not repaint a flag.
// - Only flags made of simple geometry are here; one with a crest or emblem is better as a drawing.

/** A flag `Flag` can build, by its country code. */
export type FlagCode =
  | "gb"
  | "gb-eng"
  | "gb-sct"
  | "fr"
  | "it"
  | "ie"
  | "be"
  | "de"
  | "nl"
  | "at"
  | "pl"
  | "ua"
  | "se"
  | "no"
  | "dk"
  | "fi"
  | "is"
  | "ch"
  | "jp"
  | "bd";

type Design = { name: string; width: number; height: number; draw: () => React.ReactNode };

const rect = (fill: string, x: number, y: number, w: number, h: number) => (
  <rect key={`${x} ${y} ${w} ${h} ${fill}`} x={x} y={y} width={w} height={h} fill={fill} />
);
/** Equal stripes across a flag, upright ("v") or level ("h"). */
const stripes = (way: "v" | "h", w: number, h: number, colours: string[]) =>
  colours.map((c, i) =>
    way === "v"
      ? rect(c, (i * w) / colours.length, 0, w / colours.length, h)
      : rect(c, 0, (i * h) / colours.length, w, h / colours.length),
  );
/** A cross: the upright bar from `x` and the level bar from `y`, each `t` thick. */
const cross = (fill: string, w: number, h: number, x: number, y: number, t: number) => [
  rect(fill, x, 0, t, h),
  rect(fill, 0, y, w, t),
];
const disc = (fill: string, cx: number, cy: number, r: number) => (
  <circle key="disc" cx={cx} cy={cy} r={r} fill={fill} />
);

const WHITE = "#ffffff";

const FLAGS: Record<FlagCode, Design> = {
  gb: {
    name: "the United Kingdom",
    width: 60,
    height: 30,
    draw: () => (
      <>
        {rect("#012169", 0, 0, 60, 30)}
        {/* St Andrew's white saltire, 6 wide; St Patrick's red, 2 wide, to one side of each arm (counterchanged). */}
        <path
          d="M2.68 0 L30 13.66 L57.32 0 H60 V1.34 L32.68 15 L60 28.66 V30 H57.32 L30 16.34 L2.68 30 H0 V28.66 L27.32 15 L0 1.34 V0 Z"
          fill={WHITE}
        />
        <path
          d="M0 0 L30 15 V17.24 L0 2.24 Z M60 30 L30 15 V12.76 L60 27.76 Z M0 30 L30 15 L34.47 15 L4.47 30 Z M60 0 L30 15 L25.53 15 L55.53 0 Z"
          fill="#c8102e"
        />
        {cross(WHITE, 60, 30, 25, 10, 10)}
        {cross("#c8102e", 60, 30, 27, 12, 6)}
      </>
    ),
  },
  "gb-eng": {
    name: "England",
    width: 50,
    height: 30,
    draw: () => [rect(WHITE, 0, 0, 50, 30), ...cross("#ce1124", 50, 30, 22, 12, 6)],
  },
  "gb-sct": {
    name: "Scotland",
    width: 50,
    height: 30,
    draw: () => (
      <>
        {rect("#0065bd", 0, 0, 50, 30)}
        {/* A saltire a fifth of the height thick, corner to corner. */}
        <path
          d="M5.83 0 L25 11.5 L44.17 0 H50 V3.5 L30.83 15 L50 26.5 V30 H44.17 L25 18.5 L5.83 30 H0 V26.5 L19.17 15 L0 3.5 V0 Z"
          fill={WHITE}
        />
      </>
    ),
  },
  fr: { name: "France", width: 3, height: 2, draw: () => stripes("v", 3, 2, ["#002654", WHITE, "#ce1126"]) },
  it: { name: "Italy", width: 3, height: 2, draw: () => stripes("v", 3, 2, ["#009246", WHITE, "#ce2b37"]) },
  ie: { name: "Ireland", width: 6, height: 3, draw: () => stripes("v", 6, 3, ["#169b62", WHITE, "#ff883e"]) },
  be: { name: "Belgium", width: 15, height: 13, draw: () => stripes("v", 15, 13, ["#000000", "#ffd90c", "#f31830"]) },
  de: { name: "Germany", width: 5, height: 3, draw: () => stripes("h", 5, 3, ["#000000", "#dd0000", "#ffce00"]) },
  nl: { name: "the Netherlands", width: 9, height: 6, draw: () => stripes("h", 9, 6, ["#ae1c28", WHITE, "#21468b"]) },
  at: { name: "Austria", width: 9, height: 6, draw: () => stripes("h", 9, 6, ["#c8102e", WHITE, "#c8102e"]) },
  pl: { name: "Poland", width: 8, height: 5, draw: () => stripes("h", 8, 5, [WHITE, "#dc143c"]) },
  ua: { name: "Ukraine", width: 3, height: 2, draw: () => stripes("h", 3, 2, ["#0057b8", "#ffd700"]) },
  se: {
    name: "Sweden",
    width: 16,
    height: 10,
    draw: () => [rect("#005293", 0, 0, 16, 10), ...cross("#fecb00", 16, 10, 5, 4, 2)],
  },
  no: {
    name: "Norway",
    width: 22,
    height: 16,
    draw: () => [rect("#ba0c2f", 0, 0, 22, 16), ...cross(WHITE, 22, 16, 6, 6, 4), ...cross("#00205b", 22, 16, 7, 7, 2)],
  },
  dk: {
    name: "Denmark",
    width: 37,
    height: 28,
    draw: () => [rect("#c8102e", 0, 0, 37, 28), ...cross(WHITE, 37, 28, 12, 12, 4)],
  },
  fi: {
    name: "Finland",
    width: 18,
    height: 11,
    draw: () => [rect(WHITE, 0, 0, 18, 11), ...cross("#002f6c", 18, 11, 5, 4, 3)],
  },
  is: {
    name: "Iceland",
    width: 25,
    height: 18,
    draw: () => [rect("#003897", 0, 0, 25, 18), ...cross(WHITE, 25, 18, 7, 7, 4), ...cross("#d72828", 25, 18, 8, 8, 2)],
  },
  ch: {
    name: "Switzerland",
    width: 32,
    height: 32,
    draw: () => [rect("#da291c", 0, 0, 32, 32), rect(WHITE, 13, 6, 6, 20), rect(WHITE, 6, 13, 20, 6)],
  },
  jp: { name: "Japan", width: 30, height: 20, draw: () => [rect(WHITE, 0, 0, 30, 20), disc("#bc002d", 15, 10, 6)] },
  bd: {
    name: "Bangladesh",
    width: 10,
    height: 6,
    draw: () => [rect("#006a4e", 0, 0, 10, 6), disc("#f42a41", 4.5, 3, 2)],
  },
};

/** Every flag, in the order a gallery shows them. */
export const FLAG_CODES = Object.keys(FLAGS) as readonly FlagCode[];

/** A flag in words: "The flag of France". */
export function flagWords(code: FlagCode): string {
  return `The flag of ${FLAGS[code].name}`;
}

/** Props of `Flag`. */
export type FlagProps = {
  /** Which flag. */
  code: FlagCode;
  /** What a screen reader hears; by default whose flag it is. Pass one when that is the question. */
  label?: string;
  /** Layout at the call site (its width; the flag keeps its own proportions). */
  className?: string;
};

/** A national flag drawn to its official proportions and colours. */
export function Flag({ code, label, className }: FlagProps) {
  const design = FLAGS[code];
  return (
    <svg
      viewBox={`0 0 ${design.width} ${design.height}`}
      role="img"
      aria-label={label ?? flagWords(code)}
      className={cn("block w-full", className)}
      data-flag={code}
    >
      {design.draw()}
      {/* A hairline edge, so a white field does not run into a white page. */}
      <rect
        width={design.width}
        height={design.height}
        strokeWidth={1}
        vectorEffect="non-scaling-stroke"
        className="fill-none stroke-border"
      />
    </svg>
  );
}
