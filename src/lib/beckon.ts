import * as React from "react";

// One of a few things to press pulses at a time, in a random order, to show a young learner what to press
// (ChoiceGrid's tiles and PlaceBoard's pile, `beckon`; Flashtap's owner, 2026-11-27). A random order, never the same
// one twice running, so it reads as "any of these" rather than pointing at one; the first pulse waits one beat, so
// a spoken prompt is heard first. The pulse itself is the `beckon` utility (strata.bare.css), which starts and ends at
// rest. Under reduced motion nothing beckons at all, not even the lit border: a highlight that hops from tile to tile
// is motion too, and it is what made screenshots (taken with reduced motion) depend on when the shot fell.

/** The thing to pulse next: any of `open` but `last`, at random (or the only one). */
export function nextBeckon(open: readonly string[], last: string | null): string | null {
  const others = open.length > 1 ? open.filter((k) => k !== last) : open;
  return others[Math.floor(Math.random() * others.length)] ?? null;
}

const SEP = "\u0000";

const REDUCE = "(prefers-reduced-motion: reduce)";
const reduceQuery = () => (typeof matchMedia === "function" ? matchMedia(REDUCE) : null);
function subscribeReduce(change: () => void): () => void {
  const q = reduceQuery();
  q?.addEventListener("change", change);
  return () => q?.removeEventListener("change", change);
}
/** Whether the person asked for reduced motion; false where there is no `matchMedia` (a server, plain jsdom). */
export function useReducedMotion(): boolean {
  return React.useSyncExternalStore(
    subscribeReduce,
    () => reduceQuery()?.matches ?? false,
    () => false,
  );
}

/** What pulses now: its key and the class that runs the pulse. */
export type Beckoning = { key: string; className: string };

/** Which of `open` pulses now, moving every `ms` while `on`; null when off, when none is open or under reduced motion. The class alternates
 * between two names of the same pulse each beat: a CSS animation runs again only when its name changes, so the last
 * open tile, lit beat after beat, still pulses each time (Codex on #400). */
export function useBeckon(on: boolean, open: readonly string[], ms: number): Beckoning | null {
  const [lit, setLit] = React.useState<{ key: string; beat: number } | null>(null);
  const openKey = open.join(SEP); // by value, so a new array each render does not restart the beat
  const still = useReducedMotion();
  React.useEffect(() => {
    if (!on || still || openKey === "") return;
    const keys = openKey.split(SEP);
    let last: string | null = null;
    let beat = 0;
    const t = setInterval(() => {
      last = nextBeckon(keys, last);
      beat += 1;
      setLit(last === null ? null : { key: last, beat });
    }, ms);
    return () => {
      clearInterval(t);
      setLit(null);
    };
  }, [on, still, openKey, ms]);
  return lit !== null && open.includes(lit.key)
    ? { key: lit.key, className: lit.beat % 2 ? "beckon" : "beckon-again" }
    : null;
}

const TILE = "min(var(--type-picture-size, 4.5rem), 75cqi)";
// A word drawn as a picture (Flashtap's day and month names, 2026-11-29: "Wednesday" at the picture step ran out of
// its tile on both sides): letters only, so a row of emoji or a numeral keeps the picture step. A typographic
// apostrophe counts as a straight one does ("two o’clock" was drawn at the picture step and ran out of its tile).
const WORD = /^\p{L}[\p{L}\p{M}'’ -]*$/u;
// About 0.55em a letter in the default faces: a word of n letters at 140/n cqi takes about three quarters of the tile.
const WORD_SHARE = 140;
const letters = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** A tile's picture: the `type-picture` step, but never more than 75% of the tile it sits in (the tile is a size
 * container), so an app that grows the step on a wide screen does not push a picture out of a small tile. A word of
 * three letters or more (`content` a string of letters) is made smaller still, so the whole word fits across the tile:
 * the longer the word, the smaller. */
export function pictureInTile(content: unknown): { fontSize: string } {
  if (typeof content !== "string" || !WORD.test(content)) return { fontSize: TILE };
  const n = [...letters.segment(content)].length;
  return n <= 2
    ? { fontSize: TILE }
    : { fontSize: `min(var(--type-picture-size, 4.5rem), 75cqi, ${Math.round((WORD_SHARE / n) * 10) / 10}cqi)` };
}

// A line that must stay one line (Flashtap's number sentences, "3 + 4 = 7": issue #505): about 0.6em a character with the
// spaces, so n characters at 150/n cqi take about 90% of the tile, never below `min` px (a long sentence stays readable
// and may then run past the tile's edge, which clips, rather than shrink to nothing).
const LINE_SHARE = 150;

/** A tile's picture kept on one line: the `type-picture` step, made smaller by its length (any text, spaces and signs
 * counted) so the whole line fits across the tile, never below `min` px. Anything that is not text keeps the step. */
export function pictureOnOneLine(content: unknown, min = 16): { fontSize: string; whiteSpace: "nowrap" } {
  const n = typeof content === "string" ? [...letters.segment(content)].length : 0;
  if (n <= 3) return { fontSize: TILE, whiteSpace: "nowrap" };
  return {
    fontSize: `max(${min}px, min(var(--type-picture-size, 4.5rem), 75cqi, ${Math.round((LINE_SHARE / n) * 10) / 10}cqi))`,
    whiteSpace: "nowrap",
  };
}

// Text that is a phrase, not a word (Flashtap's story answers, issue #554: "she put it in a pot", "because it was
// raining"): it wraps, balanced, and its size falls with the square root of its length, because the lines it needs grow
// with the length and the height each line takes grows with the size (n characters at size s fill about n * 0.5 * s * 1.2 s
// of the tile's area, so s goes as 1/sqrt(n)): `FIT_SHARE` cqi / sqrt(n) was checked at 320 to 1440px with 3 to 12 words.
// It never goes below `min` px: past that the tile grows taller instead (a tile is `aspect-square` with a minimum, not a
// fixed height, and the tiles of a row share its height), so nothing is cut and nothing overflows the width.
const FIT_SHARE = 130;
const WORD_FIT = 150;

/** What the answers of a question ask of the size: the length of the longest text, and of the longest word in any (letters counted), so its tiles can share one size and no word needs breaking; 0 and 0 if none is text. */
export function longestText(contents: unknown[]): { chars: number; word: number } {
  let chars = 0;
  let word = 0;
  for (const c of contents) {
    if (typeof c !== "string") continue;
    chars = Math.max(chars, [...letters.segment(c)].length);
    for (const w of c.split(/\s+/)) word = Math.max(word, [...letters.segment(w)].length);
  }
  return { chars, word };
}

/** A tile's picture wrapped onto lines and scaled to the tile by `n`, the length of the longest answer of its question (so
 * the answers of one question share a size): the `type-picture` step for a word, smaller for a phrase, never below `min` px. */
export function pictureWrapped(longest: { chars: number; word: number }, min = 16): React.CSSProperties {
  const n = longest.chars;
  const wrap: React.CSSProperties = {
    display: "block",
    inlineSize: "100%",
    textAlign: "center",
    lineHeight: 1.2,
    textWrap: "balance",
    // Text flows onto new lines between words and a word is never broken (it is a reader's text to read): the size falls
    // until the longest word fits across the tile (`WORD_FIT` cqi per letter of it); only past `min` px, where a word
    // still cannot fit, may it break, rather than run out of its tile.
    overflowWrap: "break-word",
  };
  if (n <= 3) return { ...wrap, fontSize: TILE };
  return {
    ...wrap,
    fontSize: `max(${min}px, min(var(--type-picture-size, 4.5rem), 75cqi, ${Math.round((FIT_SHARE / Math.sqrt(n)) * 10) / 10}cqi, ${Math.round((WORD_FIT / Math.max(longest.word, 1)) * 10) / 10}cqi))`,
  };
}

// A caption under a tile's picture (Flashtap's month tiles, 2026-11-29: "12 December" under a Christmas tree, and a
// day's number under its name, for a learner who cannot read the name yet): the body step (drawn `type-body`), made
// smaller by its length so "12 September" fits across a 96px tile on one line.
const CAPTION = "var(--type-body-size, 1rem)";
const CAPTION_SHARE = 160;

/** A caption's size in its tile: the body step, or smaller for a long caption so it fits across the tile on one line. */
export function captionInTile(content: unknown): { fontSize: string } {
  const n = typeof content === "string" ? [...letters.segment(content)].length : 0;
  return n <= 8
    ? { fontSize: `min(${CAPTION}, 20cqi)` }
    : { fontSize: `min(${CAPTION}, ${Math.round((CAPTION_SHARE / n) * 10) / 10}cqi)` };
}
