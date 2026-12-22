// The shapes of `GrowingPatternBoard`'s attribute rows: the number of sides, the colour and the size are the whole
// question, so each is drawn as it is and named.

/** One shape of a `strata.maths.growing_pattern@1` bank. */
export type GrowingPiece = { id: string; shape?: string; sides?: number; colour?: string; size?: string };

const SIDES: Record<string, number> = {
  circle: 0,
  triangle: 3,
  square: 4,
  rectangle: 4,
  pentagon: 5,
  hexagon: 6,
  heptagon: 7,
  octagon: 8,
};

const sidesOf = (p: GrowingPiece) => p.sides ?? (p.shape === undefined ? undefined : SIDES[p.shape]);

/** What shape a piece is, however the round described it: by name, or by its number of sides. */
export function growingPieceShape(p: GrowingPiece): string | undefined {
  if (p.shape) return p.shape;
  if (p.sides === undefined) return undefined;
  if (p.sides < 3) return "circle";
  return Object.keys(SIDES).find((name) => SIDES[name] === p.sides) ?? `${p.sides} sides`;
}

/** The words for a shape. */
export function growingPieceName(p: GrowingPiece): string {
  return [p.size, p.colour, p.shape ?? (p.sides ? `shape with ${p.sides} sides` : "shape")].filter(Boolean).join(" ");
}

function outline(sides: number): string {
  // A square sits flat; every other shape has a corner at the top.
  const turn = sides === 4 ? Math.PI / 4 : 0;
  return Array.from({ length: sides }, (_, i) => {
    const a = turn - Math.PI / 2 + (2 * Math.PI * i) / sides;
    return `${(12 + 10.5 * Math.cos(a)).toFixed(1)},${(12 + 10.5 * Math.sin(a)).toFixed(1)}`;
  }).join(" ");
}

/** The picture of a shape. */
export function GrowingPieceArt({ piece }: { piece: GrowingPiece }) {
  const sides = sidesOf(piece) ?? 0;
  const round = piece.shape === "circle" || sides < 3;
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className={piece.size === "small" ? "size-6" : "size-10"}
      fill={piece.colour ?? "none"}
      stroke="currentColor"
      strokeWidth={1.5}
    >
      {round ? (
        <circle cx="12" cy="12" r="10" />
      ) : piece.shape === "rectangle" ? (
        <rect x="1.5" y="6" width="21" height="12" />
      ) : (
        <polygon points={outline(sides)} />
      )}
    </svg>
  );
}
