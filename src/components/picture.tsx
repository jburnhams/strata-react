import * as React from "react";
import { withBase } from "../lib/base";
import { pictureRef } from "../lib/pictures";
import { cn } from "../lib/utils";
import { useBulkAssetUrl, useEtchAssets } from "./etch-assets";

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

/**
 * Where a picture is fetched from, given its `set:icon` name (an alias is already resolved): an address, used as it is,
 * or `null` for the bundled file. For an app whose pictures a library serves.
 */
export type PictureSource = (name: string) => string | null;

const Source = React.createContext<PictureSource | null>(null);

/** Draws every `Picture` below it from `source`, falling back to the bundled file where that address fails. */
export function PictureSources({ source, children }: { source: PictureSource; children: React.ReactNode }) {
  return <Source.Provider value={source}>{children}</Source.Provider>;
}

/** A named picture: an emoji or a line icon, as an `<img>`. */
export function Picture({ name, label, size, className }: PictureProps) {
  const { set, icon } = pictureRef(name);
  const bundled = withBase(`/${PICTURES_DIR}${set}/${icon}.svg`);
  const source = React.useContext(Source);
  const served = source?.(`${set}:${icon}`) ?? null;
  const assets = useEtchAssets();
  const shouldBundle = served !== null && assets !== null && assets.canLoad(served);
  const resolved = useBulkAssetUrl(shouldBundle ? served : null, assets);
  // The address that failed, not a flag, so a tile that goes on to show another picture asks the library again.
  const [failed, setFailed] = React.useState<string | null>(null);
  const activeSrc = shouldBundle
    ? resolved.loading || resolved.error || !resolved.src
      ? bundled
      : resolved.src
    : served;
  const useBundled = served === null || served === failed || activeSrc === null;
  return (
    <img
      src={useBundled ? bundled : activeSrc}
      onError={useBundled || activeSrc === bundled ? undefined : () => setFailed(served)}
      alt={label}
      aria-hidden={label === "" ? true : undefined}
      width={size}
      height={size}
      draggable={false}
      className={cn("inline-block", className)}
    />
  );
}
