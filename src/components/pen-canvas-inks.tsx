import type * as React from "react";

// The inks of a pen canvas. They are the answer ("colour three red"), so they are fixed colours in both schemes, not
// theme roles. Four are textures (`strata_python.pen_canvas`): stripes, spots and triangles for flags and patterns,
// and white, which on white paper must not look like blank paper. A texture is one tile, drawn both as an SVG
// pattern on the sheet and as the swatch's background. The pen's live line is a canvas, which cannot take an SVG
// pattern, so it is drawn in the texture's plain colour until it lifts.

type Tile = Readonly<{ size: number; ground: string; mark: string; path: string }>;

const TEXTURES: Readonly<Record<string, Tile>> = {
  white: { size: 8, ground: "#eceef2", mark: "#7d8696", path: "M2 4a2 2 0 1 0 4 0a2 2 0 1 0-4 0z" },
  stripes: { size: 12, ground: "#ffffff", mark: "#1b1b1f", path: "M0 0H6L0 6zM12 0V6L6 12H0z" },
  spots: { size: 16, ground: "#ffffff", mark: "#1b1b1f", path: "M3 8a5 5 0 1 0 10 0a5 5 0 1 0-10 0z" },
  triangles: { size: 16, ground: "#ffffff", mark: "#1b1b1f", path: "M8 2L15 14H1z" },
};

const COLOURS: Readonly<Record<string, string>> = {
  red: "#d92d20",
  blue: "#1f5fbf",
  green: "#1f8a4c",
  yellow: "#f2c200",
  brown: "#8a5a2b",
  black: "#1b1b1f",
  pink: "#e5589b",
  violet: "#7a3fc4",
  orange: "#ee7410",
  white: "#aab1bd",
  stripes: "#55585f",
  spots: "#484b52",
  triangles: "#62656c",
};

/** An ink as one plain colour; a name not known is taken for a CSS colour. */
export const plain = (ink: string) => (Object.hasOwn(COLOURS, ink) ? COLOURS[ink]! : ink);

export const textured = (ink: string) => Object.hasOwn(TEXTURES, ink);

/** An ink as SVG paint, under `InkPatterns` of the same `id`. */
export const paint = (ink: string, id: string) => (textured(ink) ? `url(#${id}-${ink})` : plain(ink));

/** The textures a sheet's SVG paints with. */
export function InkPatterns({ id }: { id: string }) {
  return (
    <defs>
      {Object.entries(TEXTURES).map(([name, t]) => (
        <pattern key={name} id={`${id}-${name}`} width={t.size} height={t.size} patternUnits="userSpaceOnUse">
          <rect width={t.size} height={t.size} fill={t.ground} />
          <path d={t.path} fill={t.mark} />
        </pattern>
      ))}
    </defs>
  );
}

/** The swatch's picture of a textured ink; undefined for a plain one. */
export function swatchImage(ink: string): string | undefined {
  if (!textured(ink)) return undefined;
  const t = TEXTURES[ink]!;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${t.size}" height="${t.size}">` +
    `<rect width="${t.size}" height="${t.size}" fill="${t.ground}"/><path d="${t.path}" fill="${t.mark}"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/** A line in a textured ink, edged so that it reads as one line, and a white one does not vanish into the paper. */
export function TexturedLine({
  points,
  ink,
  id,
  width,
  ...rest
}: React.SVGProps<SVGPolylineElement> & { points: string; ink: string; id: string; width: number }) {
  const shared = { points, fill: "none", strokeLinecap: "round", strokeLinejoin: "round" } as const;
  return (
    <>
      <polyline {...shared} stroke={plain(ink)} strokeWidth={width + 3} />
      <polyline {...shared} {...rest} stroke={paint(ink, id)} strokeWidth={width} />
    </>
  );
}
