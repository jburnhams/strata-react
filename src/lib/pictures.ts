// The picture names a screen can use. A name is `set:icon` for any icon in the two sets strata-react ships
// ("noto:cat", "lucide:clock"), or an alias: a plain word a screen and its tests can use, pointing at one icon.
// Aliases are kept only where a word and its icon differ, so "kitty" can stand for "cat" without a whitelist of
// every icon an app may draw. A malformed name is refused; a well-formed name whose icon is missing is caught by the
// tests, because the sets are too big to check against at runtime.

export type PictureSet = "noto" | "lucide";

export type PictureRef = { set: PictureSet; icon: string };

/** Plain words that stand for one icon. Add one where the word a child or a test uses is not the icon's name. */
export const ALIASES: Readonly<Record<string, string>> = {
  kitty: "noto:cat",
  puppy: "noto:dog",
  pond: "noto:frog",
};

const SETS: readonly PictureSet[] = ["noto", "lucide"];

/**
 * Turns a picture name into the icon it draws: `set:icon` as written, or an alias. Throws for anything else, so a
 * misspelt name shows up in the developer's test, not as an empty tile on a child's screen.
 */
export function pictureRef(name: string): PictureRef {
  const target = ALIASES[name] ?? name;
  const at = target.indexOf(":");
  const set = at < 0 ? undefined : target.slice(0, at);
  const icon = at < 0 ? "" : target.slice(at + 1);
  if (!SETS.includes(set as PictureSet) || icon === "") {
    throw new Error(
      `Picture "${name}" is not a set:icon name or an alias (${Object.keys(ALIASES).join(", ")} are aliases).`,
    );
  }
  return { set: set as PictureSet, icon };
}
