// The document an animated SVG is drawn in (`AnimationPlayer`, and `LivePlay` in `strata-react/play`): the reasons are in
// `animation-player.tsx`.

const POLICY = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:";

export function frameDocument(svg: string, css = "") {
  const still = svg.replace(/@media\s*\(\s*prefers-reduced-motion[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, "");
  return (
    `<!doctype html><meta http-equiv="Content-Security-Policy" content="${POLICY}">` +
    `<style>html,body{margin:0;height:100%;overflow:hidden}body>svg{display:block;width:100%;height:100%}${css}</style>${still}`
  );
}

/** Width over height, from the drawing's `viewBox`; square when it has none. */
export function shape(svg: string) {
  const box = /<svg\b[^>]*?\bviewBox\s*=\s*["']\s*[-\d.e]+[\s,]+[-\d.e]+[\s,]+([\d.e]+)[\s,]+([\d.e]+)/i.exec(svg);
  const ratio = box ? Number(box[1]) / Number(box[2]) : 1;
  return Number.isFinite(ratio) && ratio > 0 ? ratio : 1;
}
