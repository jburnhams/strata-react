import { withBase } from "../lib/base";
import { pictureRef } from "../lib/pictures";
import { cn } from "../lib/utils";

// A picture by name, drawn from the Noto colour emoji and Lucide line icon sets (both from npm, `@iconify-json/*`).
// Shaped that way because of three findings:
// - Each icon is its own SVG file, fetched by the browser once and cached. Bundling the 25 MB of Noto JSON would put
//   every icon in every app's JavaScript.
// - The files are served from one folder, `pictures/`, at the app's root. An app serves that folder once, from
//   `node_modules/strata-react/dist/pictures`, the way it serves a static folder for CSS or fonts. There is no list of
//   icons to keep: the folder is the whole set, so no app whitelists icons. `withBase` puts the app's base in front, so
//   the folder works behind a reverse proxy. A bundler does not move these files; a built app that does not serve the
//   folder shows broken pictures, which the Flashtap build checks by its visual suite.
// - A picture is an `<img>` with its label as the alt text. A picture that only decorates a line passes `label=""`
//   and is hidden from a screen reader. A malformed name throws at render (`pictureRef`); an icon name that the sets
//   do not have is caught by the test suite, not at render, so an unknown name is a build failure, not a runtime check.

const PICTURES_DIR = "pictures/";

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
  const src = withBase(`/${PICTURES_DIR}${set}/${icon}.svg`);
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
