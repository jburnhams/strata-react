import { cn } from "../lib/utils";

// A ruler with its markings, the picture of measuring: centimetres with millimetres, or inches with halves to
// sixteenths. Shaped that way because:
// - Drawn, not illustrated: every tick is where the unit puts it, so "read the length" has one right answer at any
//   size, and a ruler of another length or unit is the same component.
// - Tick height and weight say the level (whole, half, then smaller), as on a real ruler; only whole units are
//   numbered, so reading between them is left to the learner.
// - One viewBox unit is a tenth of a millimetre in both systems (100 to the centimetre, 254 to the inch), so a cm
//   and an inch ruler shown at one scale keep their true relative sizes and every tick falls on a simple number.
// - An `img` named in words; pass `label` when the length is the question.
// `RulerBoard` has its own ruler: it is dragged and turned over a sheet, and this one only sits still.

/** A ruler's unit: centimetres or inches. */
export type RulerUnit = "cm" | "in";

/** Into how many parts each whole unit can be marked: tenths (millimetres) for cm; powers of two for inches. */
export const RULER_DIVISIONS = { cm: [1, 2, 10], in: [1, 2, 4, 8, 16] } as const;

/** Props of `Ruler`. */
export type RulerProps = {
  /** How long, in whole units (1 to 30 for cm, 1 to 12 for inches). */
  length: number;
  /** Centimetres by default. */
  unit?: RulerUnit;
  /** Parts each unit is marked into; millimetres (10) for cm and eighths for inches by default. */
  divisions?: number;
  /** What a screen reader hears; by default the length and unit. */
  label?: string;
  /** Layout at the call site (its width; the drawing keeps its proportions). */
  className?: string;
};

const PER_UNIT: Record<RulerUnit, number> = { cm: 100, in: 254 };
const LONGEST: Record<RulerUnit, number> = { cm: 30, in: 12 };
const PAD = 30;
const HEIGHT = 130;

/** A ruler in words: "A 15 centimetre ruler", "An 8 inch ruler". */
export function rulerWords(length: number, unit: RulerUnit = "cm"): string {
  const article = /^(8|11|18)$/.test(String(length)) ? "An" : "A";
  return `${article} ${length} ${unit === "cm" ? "centimetre" : "inch"} ruler`;
}

/** How tall the tick `i` of `divisions` is: whole units longest, then halves, then each finer level shorter. */
function tickHeight(i: number, divisions: number): number {
  const part = i % divisions;
  if (part === 0) return 46;
  if (part * 2 === divisions) return 34;
  if (divisions === 10) return 20;
  if ((part * 4) % divisions === 0) return 26;
  if ((part * 8) % divisions === 0) return 19;
  return 13;
}

/** A ruler marked in centimetres or inches, numbered at each whole unit. */
export function Ruler({ length, unit = "cm", divisions, label, className }: RulerProps) {
  const parts = divisions ?? (unit === "cm" ? 10 : 8);
  if (!Number.isInteger(length) || length < 1 || length > LONGEST[unit]) {
    throw new RangeError(`A ${unit} ruler is 1 to ${LONGEST[unit]} long, not ${length}.`);
  }
  if (!(RULER_DIVISIONS[unit] as readonly number[]).includes(parts)) {
    throw new RangeError(`A ${unit} ruler is divided into ${RULER_DIVISIONS[unit].join(", ")}, not ${parts}.`);
  }
  const step = PER_UNIT[unit] / parts;
  const width = length * PER_UNIT[unit] + PAD * 2;
  return (
    <svg
      viewBox={`0 0 ${width} ${HEIGHT}`}
      role="img"
      aria-label={label ?? rulerWords(length, unit)}
      className={cn("block w-full", className)}
      data-unit={unit}
    >
      <rect
        x={2}
        y={2}
        width={width - 4}
        height={HEIGHT - 4}
        rx={8}
        strokeWidth={3}
        className="fill-card stroke-foreground"
      />
      {Array.from({ length: length * parts + 1 }, (_, i) => (
        <line
          key={i}
          x1={PAD + i * step}
          x2={PAD + i * step}
          y1={2}
          y2={2 + tickHeight(i, parts)}
          strokeWidth={i % parts === 0 ? 2.5 : 1.25}
          className="stroke-foreground"
        />
      ))}
      {Array.from({ length: length + 1 }, (_, n) => (
        <text key={n} x={PAD + n * PER_UNIT[unit]} y={82} textAnchor="middle" fontSize={26} className="fill-foreground">
          {n}
        </text>
      ))}
      <text x={PAD} y={114} fontSize={22} className="fill-muted-foreground">
        {unit}
      </text>
    </svg>
  );
}
