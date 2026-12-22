// The shapes of `GrowingPatternBoard`'s attribute rows: the number of sides, the colour and the size are the whole
// question, so each is drawn as it is and named.

/** One shape of a `strata.maths.growing_pattern@1` bank. */
export type GrowingPiece = { id: string; shape?: string; sides?: number; colour?: string; size?: string };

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
  const round = piece.shape === "circle" || (piece.sides ?? 0) < 3;
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className={piece.size === "small" ? "size-6" : "size-10"}
      fill={piece.colour ?? "none"}
      stroke="currentColor"
      strokeWidth={1.5}
    >
      {round ? <circle cx="12" cy="12" r="10" /> : <polygon points={outline(piece.sides ?? 4)} />}
    </svg>
  );
}
