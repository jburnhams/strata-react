import { describe, expect, it, vi } from "vite-plus/test";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ListenTap, judgeTap, summarise, type ListenWord } from "../../src";
import { renderWithStrata } from "../../src/testing";

// Tap when you hear it (issue #539): a tap is judged by when it falls.

const words: ListenWord[] = [
  { id: "w1", start: 0, end: 0.4 },
  { id: "w2", start: 0.5, end: 0.9 },
  { id: "w3", start: 1, end: 1.4 },
];
const labels = { tap: "Tap", yes: "Yes", no: "No", hear: "Hear the word" };

describe("judgeTap", () => {
  it("hits a target from its start to 0.6 s past its end, late once it has ended", () => {
    expect(judgeTap(0.6, words, ["w2"])).toEqual({ wordId: "w2", late: false, early: false });
    expect(judgeTap(1.6, words, ["w2"])).toEqual({ wordId: null, late: false, early: false });
    expect(judgeTap(1.3, words, ["w2"])).toEqual({ wordId: "w2", late: true, early: false });
    expect(judgeTap(1.0, words, ["w2"]).wordId).toBe("w2");
  });

  it("misses a word that is not a target, and calls a tap just before a target early", () => {
    expect(judgeTap(0.2, words, ["w3"])).toEqual({ wordId: null, late: false, early: false });
    expect(judgeTap(0.3, words, ["w3"]).early).toBe(false);
    expect(judgeTap(0.7, words, ["w3"]).early).toBe(true);
    expect(judgeTap(0.2, words, ["w2"]).early).toBe(true);
  });
});

describe("summarise", () => {
  const hit = { wordId: "w2", late: false, early: false };
  const stray = { wordId: null, late: false, early: false };
  it("counts hits, misses and extras, forgiving the first stray tap", () => {
    expect(summarise([hit, stray, stray], ["w2", "w3"])).toEqual({ hits: ["w2"], misses: ["w3"], extras: 1 });
    expect(summarise([stray], ["w2"])).toEqual({ hits: [], misses: ["w2"], extras: 0 });
    expect(summarise([stray], ["w2"], false).extras).toBe(1);
  });
});

describe("ListenTap", () => {
  it("judges a tap by the clock it is given, and reports the summary once when done", async () => {
    let t = 0.6;
    const onTap = vi.fn();
    const onSummary = vi.fn();
    const props = { label: "Tap at the odd word", words, targets: ["w2"], now: () => t, onTap, onSummary, labels };
    const { rerender } = renderWithStrata(<ListenTap {...props} />);
    await userEvent.click(screen.getByRole("button", { name: "Tap" }));
    expect(onTap).toHaveBeenLastCalledWith({ wordId: "w2", late: false, early: false });
    t = 0.1;
    await userEvent.click(screen.getByRole("button", { name: "Tap" }));
    expect(onTap).toHaveBeenLastCalledWith({ wordId: null, late: false, early: true });
    expect(onSummary).not.toHaveBeenCalled();
    rerender(<ListenTap {...props} done />);
    rerender(<ListenTap {...props} done />);
    expect(onSummary).toHaveBeenCalledTimes(1);
    expect(onSummary).toHaveBeenCalledWith({ hits: ["w2"], misses: [], extras: 0 });
    expect(screen.getByRole("button", { name: "Tap" })).toBeDisabled();
  });

  it("stops asking once the sentence is done, in step mode too", () => {
    renderWithStrata(<ListenTap label="x" words={words} targets={["w2"]} stepMode done labels={labels} />);
    expect(screen.queryByRole("button", { name: "Yes" })).toBeNull();
  });

  it("prefers the target being spoken to an earlier target's grace window", () => {
    expect(judgeTap(1.1, words, ["w2", "w3"]).wordId).toBe("w3");
  });

  it("needs a clock unless it is in step mode", () => {
    expect(() => renderWithStrata(<ListenTap label="x" words={words} targets={[]} labels={labels} />)).toThrow(
      RangeError,
    );
  });

  it("goes word by word with Yes and No in step mode, and reports the same summary", async () => {
    const onSayWord = vi.fn();
    const onSummary = vi.fn();
    renderWithStrata(
      <ListenTap
        label="Is it the odd word?"
        words={words}
        targets={["w2"]}
        stepMode
        onSayWord={onSayWord}
        onSummary={onSummary}
        labels={labels}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Hear the word" }));
    expect(onSayWord).toHaveBeenCalledWith("w1");
    await userEvent.click(screen.getByRole("button", { name: "No" }));
    await userEvent.click(screen.getByRole("button", { name: "Hear the word" }));
    expect(onSayWord).toHaveBeenLastCalledWith("w2");
    await userEvent.click(screen.getByRole("button", { name: "Yes" }));
    await userEvent.click(screen.getByRole("button", { name: "No" }));
    expect(onSummary).toHaveBeenCalledWith({ hits: ["w2"], misses: [], extras: 0 });
    expect(screen.queryByRole("button", { name: "Yes" })).toBeNull();
  });
});
