import { describe, expect, it } from "vite-plus/test";
import { pictureInTile } from "../../src/lib/beckon";

// A tile's picture is capped at 75% of its tile; a word is made smaller by its length so it fits across
// (Flashtap's day names, 2026-11-29).

const TILE = "min(var(--type-picture-size, 4.5rem), 75cqi)";

describe("pictureInTile", () => {
  it("keeps the picture step for an emoji, a numeral, a short letter pair and a drawn node", () => {
    for (const p of ["🐄", "🐄 🐄 🐄", "7", "10", "sh", "Ab", null, { type: "svg" }]) {
      expect(pictureInTile(p)).toEqual({ fontSize: TILE });
    }
  });

  it("makes a word smaller the longer it is", () => {
    expect(pictureInTile("May")).toEqual({ fontSize: "min(var(--type-picture-size, 4.5rem), 75cqi, 46.7cqi)" });
    expect(pictureInTile("Wednesday")).toEqual({ fontSize: "min(var(--type-picture-size, 4.5rem), 75cqi, 15.6cqi)" });
    expect(pictureInTile("police car").fontSize).toContain("14cqi");
  });

  it("fits a time in words, typographic apostrophe and all, as a word", () => {
    expect(pictureInTile("two o’clock")).toEqual(pictureInTile("two o'clock"));
    expect(pictureInTile("two o’clock").fontSize).toContain("12.7cqi");
  });

  it("counts letters as they are seen, not as code units", () => {
    expect(pictureInTile("café")).toEqual(pictureInTile("cafe"));
  });
});
