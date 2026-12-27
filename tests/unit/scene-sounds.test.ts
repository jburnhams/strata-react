import { describe, expect, it } from "vite-plus/test";
import { due } from "../../src/scene/sounds";

describe("due", () => {
  const sounds = [
    { clip: "Walk", src: "a" },
    { clip: "Walk", at: 1, src: "b" },
    { clip: "Run", src: "c" },
  ];
  const srcs = (from: number, to: number) => due(sounds, "Walk", from, to).map((s) => s.src);

  it("gives each moment once as the clip passes it, and again when it goes round", () => {
    expect(srcs(-1, 0)).toEqual(["a"]); // just started
    expect(srcs(0, 0.5)).toEqual([]);
    expect(srcs(0.5, 1)).toEqual(["b"]);
    expect(srcs(1.9, 0.1)).toEqual(["a"]); // round again
  });

  it("picks one take of a moment", () => {
    const takes = ["x", "y"].map((src) => ({ clip: "Walk", src }));
    expect(due(takes, "Walk", -1, 0)).toHaveLength(1);
  });
});
