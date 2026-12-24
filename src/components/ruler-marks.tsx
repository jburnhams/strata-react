import type * as React from "react";

// The markings of every ruler drawn here: `Ruler`, `RulerBoard`, `MirrorFoldBoard`, `MarkRuler`, a picture scene's
// ruler and the slide-to-zero demonstration. One drawing, so a centimetre, its ticks and its numbers look and count the
// same wherever a learner measures. Each caller keeps its own body, colours and behaviour, and says how finely to mark:
// a measuring question that marks to the half must not grow millimetres.

/** How tall tick `i` of `parts` per unit is, as a share of a whole unit's: halves next, then each finer level. */
export function tickShare(i: number, parts: number): number {
  const part = i % parts;
  if (part === 0) return 46 / 46;
  if (part * 2 === parts) return 34 / 46;
  if (parts === 10) return 20 / 46;
  if ((part * 4) % parts === 0) return 26 / 46;
  if ((part * 8) % parts === 0) return 19 / 46;
  return 13 / 46;
}

export function RulerMarks({
  length,
  per,
  parts = 1,
  x = 0,
  y = 0,
  tall,
  labelY,
  labelled = () => true,
  major,
  minor,
  text,
}: {
  /** Whole units along the ruler. */
  length: number;
  /** View units in one of the ruler's units. */
  per: number;
  /** Ticks per unit. */
  parts?: number;
  /** Where 0 is. */
  x?: number;
  /** The edge the ticks hang from. */
  y?: number;
  /** A whole unit's tick. */
  tall: number;
  /** The numbers' baseline; no numbers without `text`. */
  labelY?: number;
  labelled?: (n: number) => boolean;
  /** Paint of the whole-unit ticks, and of the others. */
  major: React.SVGProps<SVGLineElement>;
  minor?: React.SVGProps<SVGLineElement>;
  text?: React.SVGProps<SVGTextElement>;
}) {
  return (
    <>
      {Array.from({ length: Math.floor(length * parts) + 1 }, (_, i) => (
        <line
          key={i}
          x1={x + (i * per) / parts}
          x2={x + (i * per) / parts}
          y1={y}
          y2={y + tall * tickShare(i, parts)}
          {...(i % parts === 0 ? major : (minor ?? major))}
        />
      ))}
      {text &&
        Array.from({ length: Math.floor(length) + 1 }, (_, n) =>
          labelled(n) ? (
            <text key={n} x={x + n * per} y={labelY} textAnchor="middle" {...text}>
              {n}
            </text>
          ) : null,
        )}
    </>
  );
}
