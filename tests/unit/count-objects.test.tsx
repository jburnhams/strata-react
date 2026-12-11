import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CompareSets, CountObjects } from "../../src";
import { renderWithStrata } from "../../src/testing";

// Count by tapping each picture, then choose the total (issue #541): the order of the taps is the evidence.

const base = { label: "Count the ducks", renderThing: () => "🦆", undoLabel: "Undo", count: 4 };

describe("CountObjects", () => {
  afterEach(() => vi.useRealTimers());

  it("marks each counted thing with a ring and its number, says the number, and reports the order tapped", async () => {
    const onSay = vi.fn();
    const onCount = vi.fn();
    const { container } = renderWithStrata(<CountObjects {...base} onSay={onSay} onCount={onCount} />);
    await userEvent.click(screen.getByRole("button", { name: "Thing 3" }));
    await userEvent.click(screen.getByRole("button", { name: "Thing 1" }));
    expect(onSay.mock.calls).toEqual([["one"], ["two"]]);
    expect(onCount).toHaveBeenLastCalledWith([2, 0]);
    expect(screen.getByRole("button", { name: "Thing 3, counted one" })).toBeInTheDocument();
    expect([...container.querySelectorAll("[data-number]")].map((n) => n.textContent)).toEqual(["2", "1"]);
    expect(container.querySelectorAll("[data-counted]")).toHaveLength(2);
  });

  it("counts a thing once, and takes back the last count with Undo", async () => {
    const onCount = vi.fn();
    renderWithStrata(<CountObjects {...base} onCount={onCount} />);
    await userEvent.click(screen.getByRole("button", { name: "Thing 1" }));
    await userEvent.click(screen.getByRole("button", { name: "Thing 1, counted one" }));
    expect(onCount).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(onCount).toHaveBeenLastCalledWith([]);
    expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled();
  });

  it("offers the totals by their number words, draws the chosen one, and leaves the judging to the app", async () => {
    const onAnswer = vi.fn();
    renderWithStrata(<CountObjects {...base} answers={[3, 4, 5]} chosen={4} onAnswer={onAnswer} />);
    expect(screen.getByRole("button", { name: "four" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(screen.getByRole("button", { name: "five" }));
    expect(onAnswer).toHaveBeenCalledWith(5);
  });

  it("starts the count again when the set changes", async () => {
    const onCount = vi.fn();
    const { rerender } = renderWithStrata(<CountObjects {...base} onCount={onCount} />);
    await userEvent.click(screen.getByRole("button", { name: "Thing 2" }));
    rerender(<CountObjects {...base} count={3} onCount={onCount} />);
    expect(screen.getByRole("button", { name: "Thing 2" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Thing 3" }));
    expect(onCount).toHaveBeenLastCalledWith([2]);
  });

  it("lays out a line, a ten-frame and a scatter, and refuses a ten-frame over ten", () => {
    for (const layout of ["line", "group", "scatter", "ten-frame"] as const) {
      const { unmount } = renderWithStrata(<CountObjects {...base} layout={layout} />);
      expect(screen.getAllByRole("button", { name: /^Thing/ })).toHaveLength(4);
      unmount();
    }
    expect(() => renderWithStrata(<CountObjects {...base} count={11} layout="ten-frame" />)).toThrow(RangeError);
  });

  it("hides the things after a look, for counting from memory", () => {
    vi.useFakeTimers();
    renderWithStrata(<CountObjects {...base} hideAfterMs={1000} />);
    expect(screen.getAllByRole("button", { name: /^Thing/ })).toHaveLength(4);
    act(() => void vi.advanceTimersByTime(1000));
    expect(screen.queryAllByRole("button", { name: /^Thing/ })).toHaveLength(0);
  });
});

describe("CompareSets", () => {
  const sets = [
    { id: "a", count: 3, label: "The red bag", renderThing: () => "🍎" },
    { id: "b", count: 5, label: "The blue bag", renderThing: () => "🍎" },
  ];
  it("lets one of the groups be chosen and shows which is", async () => {
    const onPick = vi.fn();
    renderWithStrata(<CompareSets label="Which has more?" sets={sets} onPick={onPick} picked="a" />);
    expect(screen.getByRole("button", { name: "The red bag" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(screen.getByRole("button", { name: "The blue bag" }));
    expect(onPick).toHaveBeenCalledWith("b");
  });
  it("takes two or three groups", () => {
    expect(() => renderWithStrata(<CompareSets label="x" sets={sets.slice(0, 1)} onPick={() => {}} />)).toThrow(
      RangeError,
    );
  });
});
