// Small moving drawings in the shape strata-etch writes them (CSS keyframes over the run's length), and a made-up thud.

const run = (name: string, seconds: number, steps: string) =>
  `#${name}{animation:${name} ${seconds}s linear infinite}@keyframes ${name}{${steps}}` +
  `@media (prefers-reduced-motion:reduce){#${name}{animation:none}}`;

export const bounce =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 400"><style>' +
  run(
    "ball",
    3,
    "0%{transform:translate(90px,70px)}25%{transform:translate(220px,310px)}42%{transform:translate(290px,200px)}" +
      "58.33%{transform:translate(360px,310px)}69%{transform:translate(400px,270px)}80%{transform:translate(440px,310px)}" +
      "100%{transform:translate(500px,310px)}",
  ) +
  '</style><rect width="600" height="400" fill="#ffffff"/><rect y="350" width="600" height="50" fill="#e8eef4"/>' +
  '<g id="ball" style="transform:translate(500px,310px)"><circle r="40" fill="#d94f3d"/>' +
  '<path d="M-40 0H40" stroke="#ffffff" stroke-width="8"/></g></svg>';

export const swing =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><style>' +
  "#seat{transform-origin:150px 40px}" +
  run(
    "seat",
    2,
    "0%{transform:rotate(30deg)}25%{transform:rotate(0deg)}50%{transform:rotate(-30deg)}75%{transform:rotate(0deg)}100%{transform:rotate(30deg)}",
  ) +
  '</style><rect width="300" height="300" fill="#ffffff"/><rect x="40" y="30" width="220" height="10" fill="#6b4a2f"/>' +
  '<g id="seat"><path d="M150 40V220" stroke="#333333" stroke-width="4"/><rect x="120" y="220" width="60" height="14" fill="#2f6b8a"/></g></svg>';

/** A quarter of a second of a low knock, as a WAV in a `data:` URL. */
export function thud() {
  const rate = 8000;
  const count = rate / 4;
  const view = new DataView(new ArrayBuffer(44 + count * 2));
  const text = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + count * 2, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, count * 2, true);
  for (let i = 0; i < count; i++) {
    const s = Math.sin((2 * Math.PI * 140 * i) / rate) * Math.exp(-i / 300);
    view.setInt16(44 + i * 2, Math.round(s * 30000), true);
  }
  return `data:audio/wav;base64,${btoa(String.fromCharCode(...new Uint8Array(view.buffer)))}`;
}

/** A ball in the parts strata-etch names, on a 600 by 400 stage with the floor at 350, for `LivePlay`. */
export const playable =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 400">' +
  '<rect width="600" height="400" fill="#ffffff"/><rect y="350" width="600" height="50" fill="#e8eef4"/>' +
  '<ellipse id="etch-shade" rx="36" ry="6" fill="#000000" style="transform:translate(150px,350px);opacity:0.2"/>' +
  '<g id="etch-move" style="transform:translate(150px,150px)"><g id="etch-give"><g id="etch-turn">' +
  '<circle r="40" fill="#d94f3d"/><path d="M-40 0H40" stroke="#ffffff" stroke-width="8"/></g></g></g></svg>';
