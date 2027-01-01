import { describe, expect, it } from "vite-plus/test";
import { screen } from "@testing-library/react";
import { CUE_SIGNS, CueSign, ReadyLight, isCueSign } from "../../src";
import { renderWithStrata } from "../../src/testing";

// The lamp that says when a press counts, and the signs that show a round's aim (Flashtap's boards).

const words = { shut: "Wait", open: "Tap now" };
const lamp = () => screen.getByRole("status").querySelector("[data-lamp]")!;

describe("ReadyLight", () => {
  it("says its word in each state, as a status, never colour alone", () => {
    const { rerender } = renderWithStrata(<ReadyLight open={false} words={words} />);
    expect(screen.getByRole("status")).toHaveTextContent("Wait");
    expect(screen.getByRole("status")).toHaveAttribute("data-ready", "shut");
    rerender(<ReadyLight open words={words} />);
    expect(screen.getByRole("status")).toHaveTextContent("Tap now");
    expect(screen.getByRole("status")).toHaveAttribute("data-ready", "open");
  });

  it("is at rest until the shut board is pressed, then pulses again on each press", () => {
    const { rerender } = renderWithStrata(<ReadyLight open={false} words={words} />);
    expect(lamp().className).not.toMatch(/beckon/);
    rerender(<ReadyLight open={false} words={words} presses={1} />);
    const first = lamp().className.match(/\bbeckon(-again)?\b/)?.[0];
    expect(first).toBeTruthy();
    // A CSS animation runs again only under another name, so the next press must change the class.
    rerender(<ReadyLight open={false} words={words} presses={2} />);
    const second = lamp().className.match(/\bbeckon(-again)?\b/)?.[0];
    expect(second).toBeTruthy();
    expect(second).not.toBe(first);
  });

  it("pulses afresh when the count rises by two in one render", () => {
    const { rerender } = renderWithStrata(<ReadyLight open={false} words={words} presses={1} />);
    rerender(<ReadyLight open={false} words={words} presses={2} />);
    const before = lamp().className.match(/\bbeckon(-again)?\b/)?.[0];
    rerender(<ReadyLight open={false} words={words} presses={4} />);
    const after = lamp().className.match(/\bbeckon(-again)?\b/)?.[0];
    expect(after).toBeTruthy();
    expect(after).not.toBe(before);
  });

  it("is at rest when it shuts again with the count it had, until it is pressed", () => {
    const { rerender } = renderWithStrata(<ReadyLight open={false} words={words} />);
    rerender(<ReadyLight open={false} words={words} presses={1} />);
    expect(lamp().className).toMatch(/beckon/);
    rerender(<ReadyLight open words={words} presses={1} />);
    rerender(<ReadyLight open={false} words={words} presses={1} />);
    expect(lamp().className).not.toMatch(/beckon/);
    rerender(<ReadyLight open={false} words={words} presses={2} />);
    expect(lamp().className).toMatch(/beckon/);
  });

  it("is at rest when the count is reset while shut, and draws with a count that is no number", () => {
    const { rerender } = renderWithStrata(<ReadyLight open={false} words={words} />);
    rerender(<ReadyLight open={false} words={words} presses={1} />);
    rerender(<ReadyLight open={false} words={words} presses={0} />);
    expect(lamp().className).not.toMatch(/beckon/);
    rerender(<ReadyLight open={false} words={words} presses={1} />);
    rerender(<ReadyLight open={false} words={words} presses={Number.NaN} />);
    expect(screen.getByRole("status")).toHaveTextContent("Wait");
    expect(lamp().className).not.toMatch(/beckon/);
  });

  it("does not pulse once open, whatever was pressed before", () => {
    renderWithStrata(<ReadyLight open words={words} presses={3} />);
    expect(lamp().className).not.toMatch(/beckon/);
  });
});

describe("CueSign", () => {
  it("is a picture named by the app's words", () => {
    renderWithStrata(<CueSign sign="different" label="Which is different?" />);
    expect(screen.getByRole("img", { name: "Which is different?" })).toHaveAttribute("data-sign", "different");
  });

  it("has a fixed set of twelve signs, each of which draws", () => {
    expect(CUE_SIGNS).toHaveLength(12);
    for (const sign of CUE_SIGNS) {
      const { unmount } = renderWithStrata(<CueSign sign={sign} label={sign} />);
      expect(screen.getByRole("img", { name: sign }).querySelector("svg")).not.toBeNull();
      unmount();
    }
  });

  it("tells a sign's name from any other string", () => {
    expect(isCueSign("listen")).toBe(true);
    expect(isCueSign("shout")).toBe(false);
    expect(isCueSign("toString")).toBe(false);
    expect(Object.isFrozen(CUE_SIGNS)).toBe(true);
  });
});
