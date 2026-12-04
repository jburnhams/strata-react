// Writes every icon of the two Iconify sets strata-react draws (Noto colour emoji, Lucide line icons) as its own
// SVG file under dist/pictures/<set>/<name>.svg. An app serves those files from its own origin, so a picture is a
// plain `<img src>` that the browser fetches once and caches, and nothing of the sets sits in a JavaScript bundle
// (the Noto JSON alone is 25 MB). Shipped that way because apps must not keep a whitelist of icons: the whole set
// comes in as a standard dependency, and the build exposes it the way it exposes CSS.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const SETS = ["noto", "lucide"];

let total = 0;
for (const set of SETS) {
  const data = JSON.parse(readFileSync(`${root}node_modules/@iconify-json/${set}/icons.json`, "utf8"));
  const out = `${root}dist/pictures/${set}`;
  mkdirSync(out, { recursive: true });
  // An alias is another name for a parent icon (its body and size), so it is written as a copy of the parent.
  const all = { ...data.icons };
  for (const [name, alias] of Object.entries(data.aliases ?? {})) {
    const parent = all[alias.parent];
    if (parent) all[name] = { ...parent, ...alias };
  }
  for (const [name, icon] of Object.entries(all)) {
    // A set's default size sits on the set and an icon may override it; the viewBox keeps its own proportions.
    const w = icon.width ?? data.width;
    const h = icon.height ?? data.height;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${icon.body}</svg>\n`;
    writeFileSync(`${out}/${name}.svg`, svg);
    total++;
  }
  console.log(`dist/pictures/${set}: ${Object.keys(all).length} icons`);
}
console.log(`${total} icon files written`);
