import { RulerMarks } from "./ruler-marks";
import type { ReactNode } from "react";
import { cn } from "../lib/utils";
import { cubeExtent, lineEnds, polygonPoints, sceneDims } from "../lib/scene";
import type { SceneColour, SceneData, SceneNode } from "../lib/scene";
import { ClockFace } from "./clock-face";
import { Money, type MoneyValue } from "./money";

// The vector art of `PictureScene`: original line drawings from a node's parameters, no photos, no crops of source pages.
// Coins and clocks are `Money` and `ClockFace` themselves. Every shape is drawn about (0, 0); the caller places, turns
// and flips it. Theme roles only; a named colour is also a pattern (`scenePatterns`), so it never rests on colour.

const FILL: Record<SceneColour, string> = {
  red: "fill-tag-0",
  orange: "fill-tag-1",
  yellow: "fill-coin-gold",
  green: "fill-tag-3",
  blue: "fill-tag-5",
  purple: "fill-tag-6",
  pink: "fill-tag-7",
  brown: "fill-coin-copper",
  grey: "fill-muted-foreground",
  black: "fill-foreground",
  white: "fill-card",
};

const STROKE: Record<SceneColour, string> = {
  red: "stroke-tag-0",
  orange: "stroke-tag-1",
  yellow: "stroke-coin-gold",
  green: "stroke-tag-3",
  blue: "stroke-tag-5",
  purple: "stroke-tag-6",
  pink: "stroke-tag-7",
  brown: "stroke-coin-copper",
  grey: "stroke-muted-foreground",
  black: "stroke-foreground",
  // A white outline would not show on the card.
  white: "stroke-muted-foreground",
};

// Each colour's mark, drawn over its fill: a different shape for each, readable without the colour.
const MARKS: Partial<Record<SceneColour, string>> = {
  red: "M0 12L12 0",
  orange: "M0 0L12 12",
  yellow: "M6 4v4M4 6h4",
  green: "M0 6h12",
  blue: "M6 0v12",
  purple: "M0 12L12 0M0 0l12 12",
  pink: "M6 6h.1",
  brown: "M0 6h12M6 0v12",
};

/** The `<defs>` of colour marks; ids are prefixed so two scenes on a page do not share them. */
export function scenePatterns(prefix: string): ReactNode {
  return (
    <defs>
      {Object.entries(MARKS).map(([colour, d]) => (
        <pattern
          key={colour}
          id={`${prefix}-${colour}`}
          width={14}
          height={14}
          patternUnits="userSpaceOnUse"
          data-colour-pattern={colour}
        >
          <path d={d} fill="none" strokeWidth={2.5} strokeLinecap="round" className="stroke-background" />
        </pattern>
      ))}
    </defs>
  );
}

const INK = "stroke-foreground";

/** Kind drawings in a box of -50..50; `body` is the path that takes the colour, `extra` the line details on top. */
const KINDS: Record<string, { body: string; extra?: string; tone: string }> = {
  apple: {
    body: "M0-24C-22-42-46-22-42 6C-38 34-18 46 0 38C18 46 38 34 42 6C46-22 22-42 0-24Z",
    extra: "M0-24C0-34 4-42 12-46",
    tone: "fill-tag-0-subtle",
  },
  ball: {
    body: "M-42 0A42 42 0 1 1 42 0A42 42 0 1 1-42 0Z",
    extra: "M-42 0C-14 14 14 14 42 0M0-42C-16-14-16 14 0 42",
    tone: "fill-tag-5-subtle",
  },
  balloon: {
    body: "M0-46C28-46 38-22 34-4C30 14 10 24 0 28C-10 24-30 14-34-4C-38-22-28-46 0-46Z",
    extra: "M-4 28h8l-4 6zM0 34c-8 6 8 8 0 16",
    tone: "fill-tag-7-subtle",
  },
  block: { body: "M-36-36H36V36H-36Z", extra: "M-36-36L-24-24H24L36-36M-24-24V24H24V-24", tone: "fill-tag-1-subtle" },
  boat: { body: "M-46 8H46L30 36H-30Z", extra: "M0 8V-40M4-38L34 2H4ZM-4-30L-28 2H-4Z", tone: "fill-tag-5-subtle" },
  book: { body: "M-34-42H34V42H-34Z", extra: "M-22-42V42M-10-22H22M-10-8H22", tone: "fill-tag-3-subtle" },
  box: { body: "M-40-30H40V38H-40Z", extra: "M-44-30H44M0-30V38", tone: "fill-tag-1-subtle" },
  bucket: {
    body: "M-34-24H34L26 42H-26Z",
    extra: "M-34-24C-30-52 30-52 34-24M-32-10H32",
    tone: "fill-tag-4-subtle",
  },
  candle: {
    body: "M-14-12H14V46H-14Z",
    extra: "M0-12V-20M0-20C-10-28-4-36 0-46C4-36 10-28 0-20",
    tone: "fill-tag-2-subtle",
  },
  car: {
    body: "M-46 4C-46-4-38-8-28-8L-16-28H20L32-8C44-6 46 0 46 4V22H-46Z",
    extra: "M-22 22a9 9 0 1 0 .1 0M22 22a9 9 0 1 0 .1 0M2-28V-8M-28-8H32",
    tone: "fill-tag-0-subtle",
  },
  castle: {
    body: "M-42 44V-30H-30V-20H-18V-30H-6V-20H6V-30H18V-20H30V-30H42V44Z",
    extra: "M-10 44V24C-10 8 10 8 10 24V44",
    tone: "fill-muted",
  },
  chair: { body: "M-26-4H30V10H-26Z", extra: "M-26-46V44M30 10V44M-26-34H-12", tone: "fill-tag-1-subtle" },
  cup: { body: "M-32-28H24V14C24 34 12 40-4 40S-32 34-32 14Z", extra: "M24-16C46-16 46 16 24 12", tone: "fill-card" },
  duck: {
    body: "M-38 12C-38-4-18-4-6-2C-14-12-10-34 10-34C24-34 28-22 26-14L42-10L26-4C24 2 36 8 30 22C22 40-30 40-38 12Z",
    extra: "M12-24h.1M-20 14C-6 24 8 20 14 10",
    tone: "fill-tag-2-subtle",
  },
  egg: { body: "M0-42C24-42 34 0 34 12C34 32 18 44 0 44S-34 32-34 12C-34 0-24-42 0-42Z", tone: "fill-card" },
  fish: {
    body: "M-20 0C-4-28 30-28 46 0C30 28-4 28-20 0L-44-22V22Z",
    extra: "M26-6h.1M2-16C-6 0-6 0 2 16",
    tone: "fill-tag-4-subtle",
  },
  flower: {
    body: "M0-12C0-48 34-36 12-6C48-10 40 26 8 10C22 46-22 46-8 10C-40 26-48-10-12-6C-34-36 0-48 0-12Z",
    extra: "M-7 0a7 7 0 1 0 .1 0",
    tone: "fill-tag-7-subtle",
  },
  house: { body: "M-38-8L0-44L38-8V44H-38Z", extra: "M-10 44V16H10V44M-30 4h14v14h-14z", tone: "fill-tag-0-subtle" },
  ladybird: {
    body: "M-38 10C-38-18-20-32 0-32S38-18 38 10C38 30 22 38 0 38S-38 30-38 10Z",
    extra: "M0-32V38M-12-32C-10-48 10-48 12-32M-20-6h.1M18-10h.1M-16 18h.1M20 16h.1",
    tone: "fill-tag-0-subtle",
  },
  leaf: {
    body: "M-36 36C-44-12-10-44 42-42C44 8 8 44-36 36Z",
    // A curved midrib: a straight diagonal across the leaf reads as crossed out.
    extra: "M-44 46L-30 32C-16 10 6-6 28-28M-14 14Q-18 2-12-10M2 0Q14 4 24 0",
    tone: "fill-tag-3-subtle",
  },
  pencil: { body: "M-48-10H28L48 0L28 10H-48Z", extra: "M28-10V10M-36-10V10", tone: "fill-tag-2-subtle" },
  person: {
    body: "M0-46a13 13 0 1 0 .1 0M-20-12H20L14 16H-14Z",
    extra: "M-8 16L-14 46M8 16L14 46M-18-8L-34 12M18-8L34 12",
    tone: "fill-tag-6-subtle",
  },
  star: {
    body: "M0-46L12-14L46-12L20 10L28 44L0 26L-28 44L-20 10L-46-12L-12-14Z",
    tone: "fill-tag-2-subtle",
  },
  sweet: {
    body: "M-20 0A20 20 0 1 1 20 0A20 20 0 1 1-20 0Z",
    extra: "M20 0L44-18V18ZM-20 0L-44-18V18Z",
    tone: "fill-tag-7-subtle",
  },
  toadstool: {
    body: "M-44 2C-40-28-20-42 0-42S40-28 44 2Z",
    extra: "M-12 2V34C-12 46 12 46 12 34V2M-18-18h.1M6-26h.1M22-12h.1",
    tone: "fill-tag-0-subtle",
  },
  tree: {
    body: "M0-46C20-46 26-32 24-26C44-24 44 6 20 10H-20C-44 6-44-24-24-26C-26-32-20-46 0-46Z",
    extra: "M-6 10V46H6V10",
    tone: "fill-tag-3-subtle",
  },
};

const LEGS = "M-8 16L-14 46M8 16L14 46";
const ARM_DOWN = "M-18-8L-34 12";

/** What a drawn person is doing, as the lines that replace their resting limbs. */
const DOING: Record<string, string> = {
  drinking: `${LEGS}${ARM_DOWN}M18-8L34 2L14-22M6-30h11l-2 14H8Z`,
  eating: `${LEGS}${ARM_DOWN}M18-8L34 4L18-18L6-30M3-35l7 8M9-37l5 6`,
  playing: `${LEGS}M-18-8L-34-22M18-8L34-22M38-44a8 8 0 1 0 .1 0`,
  reading: `${LEGS}M-18-8L-22 12M18-8L22 12M-22 4H22V24H-22ZM0 4V24`,
  running: "M-6 16L-24 30L-44 28M8 16L26 30L20 46M-18-8L-32-24M18-8L38 4",
  sitting: "M-8 16H20V46M4 16H32V46M-26-8V46M-26 18H-8M-18-8L-6 10M18-8L28 10",
  sleeping: `${LEGS}M-18-8L-24 12M18-8L24 12M26-44h14L26-30h14`,
  waving: `${LEGS}${ARM_DOWN}M18-8L36-20L32-42M40-42l6-6M41-32h8`,
};

const UNKNOWN = { body: "M-34-34H34V34H-34Z", tone: "fill-muted" };

const DOTS: Record<number, readonly (readonly [number, number])[]> = {
  0: [],
  1: [[0, 0]],
  2: [
    [-1, -1],
    [1, 1],
  ],
  3: [
    [-1, -1],
    [0, 0],
    [1, 1],
  ],
  4: [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ],
  5: [
    [-1, -1],
    [1, -1],
    [0, 0],
    [-1, 1],
    [1, 1],
  ],
  6: [
    [-1, -1],
    [1, -1],
    [-1, 0],
    [1, 0],
    [-1, 1],
    [1, 1],
  ],
};

function pips(value: number, cx: number, side: number): ReactNode {
  return (DOTS[value] ?? []).map(([x, y], i) => (
    <circle
      key={i}
      cx={cx + x * side * 0.27}
      cy={y * side * 0.27}
      r={side * 0.09}
      className="fill-foreground"
      data-pip
    />
  ));
}

function text(x: number, y: number, value: ReactNode, fontSize: number, extra = "fill-foreground"): ReactNode {
  return (
    <text
      x={x}
      y={y}
      fontSize={fontSize}
      textAnchor="middle"
      dominantBaseline="central"
      className={cn("font-sans", extra)}
    >
      {value}
    </text>
  );
}

function colouredPath(d: string, colour: SceneColour | undefined, tone: string, prefix: string, width: number) {
  return (
    <>
      <path
        d={d}
        strokeWidth={width}
        strokeLinejoin="round"
        className={cn(colour ? FILL[colour] : tone, INK)}
        data-colour={colour}
      />
      {colour && MARKS[colour] && <path d={d} fill={`url(#${prefix}-${colour})`} stroke="none" />}
    </>
  );
}

function objectArt(node: SceneNode, prefix: string, href?: string): ReactNode {
  const s = node.size ?? 80;
  const p = node.props ?? {};
  const kind = KINDS[String(p.kind)] ?? UNKNOWN;
  const colour = p.colour as SceneColour | undefined;
  const state = p.state as string | undefined;
  // A picture of the app's own, drawn in place of ours for any kind it names. Only the app's resolver names it, never the scene data,
  // which would otherwise choose what address the browser asks.
  if (href)
    return (
      <g data-kind={String(p.kind)}>
        <image href={href} x={-s / 2} y={-s / 2} width={s} height={s} />
      </g>
    );
  return (
    <g transform={`scale(${s / 100})`} data-kind={String(p.kind)} data-state={state}>
      <g
        transform={state === "fallen" || p.doing === "sleeping" ? "rotate(90)" : undefined}
        data-doing={p.doing as string}
      >
        {colouredPath(kind.body, colour, state === "burnt" ? "fill-muted-foreground" : kind.tone, prefix, 3)}
        {kind.extra && (
          <path
            d={(kind === KINDS.person && DOING[String(p.doing)]) || kind.extra}
            fill="none"
            strokeWidth={3}
            strokeLinecap="round"
            className={INK}
          />
        )}
        {kind === UNKNOWN && text(0, 0, String(p.kind).slice(0, 2), 30)}
      </g>
      {state === "broken" && <path d="M4-44L-10-12L12 4L-6 44" fill="none" strokeWidth={5} className={INK} />}
      {state === "burnt" && <path d="M-30-10L-10 10M-6-20L18 4M2 14L22 34" strokeWidth={4} className={INK} />}
      {state === "lit" && (
        <path d="M0-50c-9 10-7 18 0 18s9-8 0-18z" strokeWidth={2} className={cn("fill-coin-gold", INK)} />
      )}
    </g>
  );
}

function shapeArt(node: SceneNode, prefix: string): ReactNode {
  const s = node.size ?? 80;
  const p = node.props ?? {};
  const [w, h] = sceneDims(node);
  const colour = p.colour as SceneColour | undefined;
  const tone = p.fill ? "fill-muted" : "fill-card";
  let d: string;
  if (p.form === "circle" || p.form === "ellipse")
    d = `M${-w / 2} 0A${w / 2} ${h / 2} 0 1 1 ${w / 2} 0A${w / 2} ${h / 2} 0 1 1 ${-w / 2} 0Z`;
  else if (p.form === "semicircle") d = `M${-s / 2} ${h / 2}A${s / 2} ${h} 0 0 1 ${s / 2} ${h / 2}Z`;
  else d = `M${polygonPoints(node).join("L")}Z`;
  return (
    <g data-form={String(p.form)}>
      {colouredPath(d, p.fill === false ? undefined : colour, p.fill === false ? "fill-none" : tone, prefix, 3)}
      {p.fill === false && colour && <path d={d} fill="none" strokeWidth={7} className={STROKE[colour]} />}
    </g>
  );
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function calendarArt(year: number, w: number, h: number): ReactNode {
  const cw = w / 4;
  const ch = h / 3;
  return MONTHS.map((month, m) => {
    const x = -w / 2 + (m % 4) * cw;
    const y = -h / 2 + Math.floor(m / 4) * ch;
    // Monday first.
    const start = (new Date(Date.UTC(year, m, 1)).getUTCDay() + 6) % 7;
    const days = new Date(Date.UTC(year, m + 1, 0)).getUTCDate();
    const cell = cw / 8;
    return (
      <g key={month} data-month={m + 1}>
        {text(x + cw / 2, y + ch * 0.1, `${month} ${year}`, ch * 0.11)}
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
          <g key={i}>{text(x + cell * (i + 1), y + ch * 0.23, d, ch * 0.08, "fill-muted-foreground")}</g>
        ))}
        {Array.from({ length: days }, (_, i) => (
          <g key={i}>
            {text(
              x + cell * (((start + i) % 7) + 1),
              y + ch * (0.35 + 0.115 * Math.floor((start + i) / 7)),
              i + 1,
              ch * 0.085,
            )}
          </g>
        ))}
      </g>
    );
  });
}

function cubesArt(node: SceneNode): ReactNode {
  const heights = (node.props?.heights ?? []) as number[][];
  const [x0, y0, x1, y1] = cubeExtent(heights);
  const k = (node.size ?? 80) / Math.max(x1 - x0, y1 - y0);
  const c = Math.sqrt(3) / 2;
  const pt = (x: number, y: number) => `${(x - (x0 + x1) / 2) * k},${(y - (y0 + y1) / 2) * k}`;
  const cells = heights
    .flatMap((line, row) => line.map((h, col) => ({ row, col, h })))
    .sort((a, b) => a.row + a.col - (b.row + b.col));
  return cells.flatMap(({ row, col, h }) =>
    Array.from({ length: h }, (_, level) => {
      const x = (col - row) * c;
      const b = (col + row) * 0.5 - level;
      const face = (points: string[], tone: string) => (
        <polygon points={points.join(" ")} strokeWidth={2} strokeLinejoin="round" className={cn(tone, INK)} />
      );
      return (
        <g key={`${row}-${col}-${level}`} data-cube>
          {face([pt(x, b - 1), pt(x + c, b - 0.5), pt(x, b), pt(x - c, b - 0.5)], "fill-card")}
          {face([pt(x - c, b - 0.5), pt(x, b), pt(x, b + 1), pt(x - c, b + 0.5)], "fill-muted")}
          {face([pt(x, b), pt(x + c, b - 0.5), pt(x + c, b + 0.5), pt(x, b + 1)], "fill-surface-sunken")}
        </g>
      );
    }),
  );
}

/** A node's picture, centred on the origin and unrotated (a line is in scene coordinates). */
export function sceneNodeArt(scene: SceneData, node: SceneNode, prefix: string, href?: string): ReactNode {
  const p = node.props ?? {};
  const [w, h] = sceneDims(node, scene.unit_cm);
  const x = -w / 2;
  const y = -h / 2;
  const line = (d: string, width = 3, extra = "") => (
    <path d={d} fill="none" strokeWidth={width} strokeLinecap="round" className={cn(INK, extra)} />
  );
  const rect = (rx: number, tone = "fill-card") => (
    <rect x={x} y={y} width={w} height={h} rx={rx} strokeWidth={3} className={cn(tone, INK)} />
  );
  switch (node.type) {
    case "object":
      return objectArt(node, prefix, href);
    case "shape":
      return shapeArt(node, prefix);
    case "coin":
      return (
        <svg x={x} y={y} width={w} height={h}>
          <Money pence={p.pence as MoneyValue} />
        </svg>
      );
    case "clock":
      return (
        <svg x={x} y={y} width={w} height={h}>
          <ClockFace hours={Number(p.hour)} minutes={Number(p.minute)} label="clock" className="w-full" />
        </svg>
      );
    case "die":
      return (
        <g>
          {rect(w * 0.18)}
          {pips(Number(p.value), 0, w)}
        </g>
      );
    case "domino":
      return (
        <g>
          {rect(h * 0.16)}
          {line(`M0 ${y + 4}V${-y - 4}`)}
          {pips(Number(p.left), -w / 4, h * 0.95)}
          {pips(Number(p.right), w / 4, h * 0.95)}
        </g>
      );
    case "container": {
      const label = typeof p.label === "string" ? text(0, -y + 16, p.label, 22) : null;
      const shape = String(p.shape);
      let body: ReactNode;
      if (shape === "oval" || shape === "plate")
        body = (
          <>
            <ellipse rx={w / 2} ry={h / 2} strokeWidth={3} className={cn("fill-card", INK)} />
            {shape === "plate" && <ellipse rx={w * 0.38} ry={h * 0.34} fill="none" strokeWidth={1.5} className={INK} />}
          </>
        );
      else if (shape === "pot" || shape === "jar")
        body = (
          <path
            d={`M${x + w * 0.1} ${y}H${-x - w * 0.1}V${y + h * 0.1}L${-x} ${y + h * 0.2}V${-y - 8}Q${-x} ${-y} ${-x - 8} ${-y}H${x + 8}Q${x} ${-y} ${x} ${-y - 8}V${y + h * 0.2}L${x + w * 0.1} ${y + h * 0.1}Z`}
            strokeWidth={3}
            className={cn("fill-card", INK)}
          />
        );
      else if (shape === "purse")
        body = (
          <>
            <path
              d={`M${x} ${y + h * 0.3}Q0 ${y - h * 0.1} ${-x} ${y + h * 0.3}Q${-x} ${-y} 0 ${-y}Q${x} ${-y} ${x} ${y + h * 0.3}Z`}
              strokeWidth={3}
              className={cn("fill-card", INK)}
            />
            {line(`M${x} ${y + h * 0.3}Q0 ${y + h * 0.5} ${-x} ${y + h * 0.3}`)}
          </>
        );
      else if (shape === "tray")
        body = (
          <path
            d={`M${x} ${y}L${x + w * 0.1} ${-y}H${-x - w * 0.1}L${-x} ${y}`}
            strokeWidth={4}
            strokeLinejoin="round"
            className={cn("fill-card", INK)}
          />
        );
      else if (shape === "shelf") body = rect(3, "fill-muted");
      else body = rect(12);
      return (
        <g data-container={shape}>
          {body}
          {label}
        </g>
      );
    }
    case "label":
      return text(0, 0, String(p.text), Math.min(h * 0.75, (w / Math.max(1, String(p.text).length)) * 1.8));
    case "line": {
      const [a, b] = lineEnds(scene, node);
      const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const head = [angle + 2.6, angle - 2.6]
        .map((t) => `M${b[0]} ${b[1]}L${b[0] + 18 * Math.cos(t)} ${b[1] + 18 * Math.sin(t)}`)
        .join("");
      return (
        <g>
          <path
            d={`M${a[0]} ${a[1]}L${b[0]} ${b[1]}`}
            strokeWidth={4}
            strokeLinecap="round"
            strokeDasharray={p.dashed ? "14 10" : undefined}
            className={INK}
          />
          {p.arrow === true && line(head, 4)}
        </g>
      );
    }
    case "point":
      return <circle r={w / 2} className="fill-foreground" />;
    case "grid": {
      const cols = Number(p.cols);
      const rows = Number(p.rows);
      const s = w / cols;
      const cells = (p.cells ?? []) as (string | null)[][];
      return (
        <g>
          {Array.from({ length: rows * cols }, (_, i) => {
            const r = Math.floor(i / cols);
            const c = i % cols;
            const v = cells[r]?.[c];
            return (
              <g key={i} data-cell={`${r},${c}`}>
                <rect
                  x={x + c * s}
                  y={y + r * s}
                  width={s}
                  height={s}
                  strokeWidth={2}
                  className={cn(v === "#" ? "fill-foreground" : "fill-card", INK)}
                />
                {v && v !== "#" && text(x + (c + 0.5) * s, y + (r + 0.5) * s, v, s * 0.5)}
              </g>
            );
          })}
        </g>
      );
    }
    case "strip": {
      const n = Number(p.cells);
      const fills = (p.fills ?? []) as (SceneColour | null)[];
      return (
        <g>
          {Array.from({ length: n }, (_, i) => (
            <g key={i} transform={`translate(${x + (i * w) / n} ${y})`} data-strip-cell={i}>
              {colouredPath(`M0 0H${w / n}V${h}H0Z`, fills[i] ?? undefined, "fill-card", prefix, 2)}
            </g>
          ))}
        </g>
      );
    }
    case "ruler": {
      const n = Number(p.length_cm);
      const unit = scene.unit_cm ?? 1;
      return (
        <g data-ruler>
          {rect(4, "fill-surface-sunken")}
          <RulerMarks
            length={n}
            per={unit}
            parts={2}
            x={x}
            y={y}
            tall={h * 0.4}
            labelY={h * 0.18}
            labelled={(cm) => n <= 15 || cm % 5 === 0}
            major={{ strokeWidth: 2, strokeLinecap: "round", className: INK }}
            text={{
              fontSize: Math.min(24, unit * 0.45),
              dominantBaseline: "central",
              className: "font-sans fill-foreground",
            }}
          />
        </g>
      );
    }
    case "bottle": {
      const divisions = Number(p.divisions);
      const level = Number(p.level);
      const body = h * 0.82;
      const bottom = -y;
      const top = bottom - body;
      const liquid = (body * level) / divisions;
      return (
        <g data-level={level}>
          <rect x={x} y={top} width={w} height={body} rx={8} strokeWidth={3} className={cn("fill-card", INK)} />
          <rect x={x} y={bottom - liquid} width={w} height={liquid} rx={4} className="fill-tag-5-subtle" />
          {line(`M${x} ${bottom - liquid}H${-x}`, 3)}
          {Array.from({ length: divisions - 1 }, (_, i) => (
            <g key={i}>{line(`M${x} ${bottom - (body * (i + 1)) / divisions}h${w * 0.3}`, 1.5)}</g>
          ))}
          <rect x={-w * 0.2} y={y} width={w * 0.4} height={h - body} strokeWidth={3} className={cn("fill-card", INK)} />
        </g>
      );
    }
    case "balance": {
      const tilt = { left: 1, level: 0, right: -1 }[String(p.tilt) as "left" | "level" | "right"];
      const s = node.size ?? 80;
      const drop = tilt * s * 0.1;
      const reach = s * 0.32;
      const beam = -s * 0.22;
      // Pan centres match `balance_pans`: the tray containers sit on them.
      const pan = (side: -1 | 1) => s * 0.05 - side * drop;
      return (
        <g data-tilt={String(p.tilt)}>
          {line(`M0 ${beam}V${-y}M${-s * 0.15} ${-y}H${s * 0.15}`, 6)}
          {line(`M${-reach} ${beam + drop * 0.6}L${reach} ${beam - drop * 0.6}`, 6)}
          {([-1, 1] as const).map((side) => (
            <g key={side} data-side={side < 0 ? "left" : "right"}>
              {line(
                `M${side * reach} ${beam - side * drop * 0.6}L${side * reach - s * 0.13} ${pan(side)}M${side * reach} ${beam - side * drop * 0.6}L${side * reach + s * 0.13} ${pan(side)}`,
                2,
              )}
              {line(`M${side * reach - s * 0.15} ${pan(side) + s * 0.07}h${s * 0.3}`, 5)}
            </g>
          ))}
          <circle cy={beam} r={s * 0.02} className="fill-primary" />
        </g>
      );
    }
    case "numberline": {
      const min = Number(p.min);
      const max = Number(p.max);
      const step = Number(p.step);
      const labelled = new Set(p.labelled as number[]);
      const at = (v: number) => x + ((v - min) / (max - min)) * w;
      return (
        <g>
          {line(`M${x} 0H${-x}`, 4)}
          {Array.from({ length: Math.floor((max - min) / step + 1e-9) + 1 }, (_, i) => min + i * step).map((v) => (
            <g key={v} data-tick={v}>
              {line(`M${at(v)} ${-h * 0.15}v${h * 0.3}`, 2.5)}
              {labelled.has(v) && text(at(v), h * 0.34, v, Math.min(30, h * 0.3))}
            </g>
          ))}
        </g>
      );
    }
    case "calendar":
      return calendarArt(Number(p.year), w, h);
    case "cubes":
      return cubesArt(node);
    default:
      return null;
  }
}
