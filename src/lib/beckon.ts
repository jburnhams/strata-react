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

// A tile whose picture is a phrase or a sentence of words (a story's answer, issue #554, Flashtap 2026-12-11: "the
// glue held it"), never a word or a numeral: it wraps, so the line-fit above does not apply, and a tile of about square
// shape holds n characters at size s when n * 0.5s * 1.2s is about the tile's width squared, so s = 1.3 * width / sqrt(n).
// The size is CSS (`clamp` on the tile's own width, `cqi`), so it needs no measuring and renders the same twice. `chars`
// is the longest answer of the question, not this tile's own, so a row of answers shares one size and the eye does not
// read size as meaning. Never below `min` px unless the longest word needs it: past `min` the text keeps wrapping at spaces (balanced; a word is never broken or hyphenated, which a child reads as two words)
// and the tile grows taller, which a row shares, never truncating the answer.
const TEXT_SHARE = 1.3;

/** The style of a wrapped text picture: sized by the longest answer's length (`chars`), the longest word (`word`) and the tile's width, between `min` px and the picture step. */
export function textInTile(chars: number, min = 16, word = 0): React.CSSProperties {
  const n = Math.max(1, chars);
  // A word cannot break at a space, so it also sets a ceiling: the longest word must fit across the tile (about 0.6 em
  // a character), or it would be cut mid-word. It beats `min` (Jonathan, 2026-12-11: breaking a word in a reading app is worse than small text).
  const ceiling = word > 0 ? `calc(100cqi / ${(word * 0.6).toFixed(2)})` : "";
  const sized = `clamp(${min}px, calc(100cqi * ${TEXT_SHARE} / ${Math.sqrt(n).toFixed(3)}), var(--type-picture-size, 4.5rem))`;
  return {
    display: "block",
    inlineSize: "100%",
    textAlign: "center",
    lineHeight: 1.2,
    textWrap: "balance",
    overflowWrap: "normal",
    // The word ceiling is outside the `min` floor: a word is never broken, so the text shrinks below `min` first.
    fontSize: ceiling ? `min(${sized}, ${ceiling})` : sized,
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
