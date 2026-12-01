import { describe, expect, it } from "vite-plus/test";
import {
  UNCLEAR,
  assignTurns,
  copyTurns,
  freshId,
  mergeWithNext,
  newVoiceName,
  removeTurns,
  renameVoice,
  setEdge,
  splitTurn,
  turnsAt,
  voicesOf,
  type SpeakerTurn,
} from "../../src";

const fmt = (t: number) => `${t}s`;
const turns: SpeakerTurn[] = [
  { id: "a", start: 0, end: 4, speaker: "S2" },
  { id: "b", start: 3, end: 8, speaker: "S1" },
  { id: "c", start: 9, end: 12, speaker: "S2" },
  { id: "d", start: 13, end: 14, speaker: UNCLEAR },
];

describe("speaker turns", () => {
  it("lists voices by first speech with the unclear stretches left out, and names a new one", () => {
    expect(voicesOf(turns)).toEqual(["S2", "S1"]);
    expect(newVoiceName(turns)).toBe("Voice 3");
    expect(newVoiceName([...turns, { id: "e", start: 20, end: 21, speaker: "Voice 4" }])).toBe("Voice 5");
    expect(freshId(turns, "a")).toBe("a-2");
    expect(freshId(turns, "z")).toBe("z");
  });

  it("finds the turns under a time, latest start first, holding the start but not the end", () => {
    expect(turnsAt(turns, 3.5).map((t) => t.id)).toEqual(["b", "a"]);
    expect(turnsAt(turns, 4).map((t) => t.id)).toEqual(["b"]);
    expect(turnsAt(turns, 8.5)).toEqual([]);
  });

  it("splits a turn at a time inside it and names the step", () => {
    const e = splitTurn(turns, "b", 5, fmt)!;
    expect(e.step).toBe("Split S1 at 5s");
    expect(e.turns.filter((t) => t.speaker === "S1")).toEqual([
      { id: "b", start: 3, end: 5, speaker: "S1" },
      { id: "bb", start: 5, end: 8, speaker: "S1" },
    ]);
    expect(splitTurn(turns, "b", 8, fmt)).toBeNull();
    expect(splitTurn(turns, "zz", 5, fmt)).toBeNull();
    expect(turns[1].end).toBe(8); // the list given is left alone
  });

  it("gives turns to a voice or marks them unclear, and does nothing when they are already there", () => {
    expect(assignTurns(turns, ["a", "c"], "Mum")).toMatchObject({ step: "Gave 2 turns to Mum" });
    expect(assignTurns(turns, ["a"], UNCLEAR)!.step).toBe("Marked turn unclear");
    expect(assignTurns(turns, ["b"], "S1")).toBeNull();
  });

  it("joins a turn with the same voice's next one", () => {
    const e = mergeWithNext(turns, "a")!;
    expect(e.step).toBe("Joined two turns of S2");
    expect(e.turns.find((t) => t.id === "a")).toEqual({ id: "a", start: 0, end: 12, speaker: "S2" });
    expect(e.turns.some((t) => t.id === "c")).toBe(false);
    expect(mergeWithNext(turns, "c")).toBeNull();
    expect(mergeWithNext(turns, "zz")).toBeNull();
  });

  it("moves an edge to a time but never past the other edge", () => {
    expect(setEdge(turns, "b", "start", 2, fmt)!.step).toBe("S1's turn starts at 2s");
    expect(setEdge(turns, "d", "end", 15, fmt)!.step).toBe("unclear's turn ends at 15s");
    expect(setEdge(turns, "b", "start", 8, fmt)).toBeNull();
    expect(setEdge(turns, "b", "end", 3, fmt)).toBeNull();
    expect(setEdge(turns, "b", "end", 8, fmt)).toBeNull();
  });

  it("renames a voice everywhere, and joins it to a name already in use", () => {
    expect(renameVoice(turns, "S2", " Mum ")!.turns.filter((t) => t.speaker === "Mum")).toHaveLength(2);
    expect(renameVoice(turns, "S2", "S1")!.step).toBe("Joined S2 into S1");
    expect(renameVoice(turns, "S2", "")).toBeNull();
    expect(renameVoice(turns, "Nobody", "Tom")).toBeNull();
  });

  it("removes and copies turns", () => {
    expect(removeTurns(turns, ["a", "b"])!.turns.map((t) => t.id)).toEqual(["c", "d"]);
    expect(removeTurns(turns, ["a"])!.step).toBe("Removed a turn");
    expect(removeTurns(turns, ["zz"])).toBeNull();
    const c = copyTurns(turns, [{ id: "a", start: 20, end: 22, speaker: "S1" }])!;
    expect(c.step).toBe("Copied a turn");
    expect(c.turns.at(-1)).toEqual({ id: "ac", start: 20, end: 22, speaker: "S1" });
    expect(copyTurns(turns, [turns[0], turns[1]], "Tom")!.step).toBe("Copied 2 turns");
    expect(copyTurns(turns, [])).toBeNull();
  });
});
