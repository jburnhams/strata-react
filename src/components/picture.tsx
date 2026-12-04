import { pictureRef } from "../lib/pictures";
import { cn } from "../lib/utils";

// A picture by name, drawn from the Noto colour emoji and Lucide line icon sets (both from npm, `@iconify-json/*`).
// Shaped that way because of three findings:
// - Each icon is its own file, served as a separate resource and fetched once by the browser. Bundling the 25 MB of
//   Noto JSON would put every icon in every app's JavaScript, and an app would need a whitelist to keep it small.
// - The URL comes from `new URL(..., import.meta.url)`, which the app's own build turns into a file it serves, the
//   way it serves CSS. No app copies files or lists icons.
// - A picture is an `<img>` with its label as the alt text. A picture that only decorates a line passes `label=""`
//   and is hidden from a screen reader. A name strata cannot draw throws at render, in tests, never a blank tile.

const PICTURES_DIR = "./pictures/";

export type PictureProps = {
  /** `set:icon` ("noto:cat", "lucide:clock") or an alias from `lib/pictures`. */
  name: string;
  /** What the picture shows, read by a screen reader: "Cat". `""` marks it decorative. */
  label: string;
  /** The side length in CSS pixels; the picture keeps its own shape. Defaults to the icon's size in the layout. */
  size?: number;
  className?: string;
};

/** A named picture: an emoji or a line icon, as an `<img>`. */
export function Picture({ name, label, size, className }: PictureProps) {
  const { set, icon } = pictureRef(name);
  // The set's folder sits beside the built module (`dist/pictures/`). Concatenated, not a template: the bundler then
  // leaves the URL to the browser instead of trying to glob files at build time.
  const src = new URL(PICTURES_DIR + set + "/" + icon + ".svg", import.meta.url).href;
  return (
    <img
      src={src}
      alt={label}
      aria-hidden={label === "" ? true : undefined}
      width={size}
      height={size}
      draggable={false}
      className={cn("inline-block", className)}
    />
  );
}
