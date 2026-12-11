import { describe, expect, it, vi, afterEach } from "vite-plus/test";
import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ChangeSet } from "../../src";
import { renderWithStrata } from "../../src/testing";

afterEach(() => vi.useRealTimers());

const base = {
  label: "How many ducks now?",
  start: 3,
  change: 2,
  renderThing: () => <i />,
  playLabel: "Watch",
  describe: (n: number) => `${n} ducks`,
  answers: [4, 5, 6],
};

describe("ChangeSet", () => {
  it("adds a thing a step, says each new total, and lets the total be chosen only after it has been watched", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const onSay = vi.fn();
    const onPlayed = vi.fn();
    const onAnswer = vi.fn();
    renderWithStrata(<ChangeSet {...base} onSay={onSay} onPlayed={onPlayed} onAnswer={onAnswer} stepMs={500} />);
    expect(screen.getByRole("status")).toHaveTextContent("3 ducks");
    expect(screen.getByRole("button", { name: "five" })).toBeDisabled();
    await userEvent
      .setup({ advanceTimers: vi.advanceTimersByTime })
      .click(screen.getByRole("button", { name: "Watch" }));
    expect(screen.getByRole("button", { name: "Watch" })).toBeDisabled();
    act(() => void vi.advanceTimersByTime(500));
    expect(screen.getByRole("status")).toHaveTextContent("4 ducks");
    act(() => void vi.advanceTimersByTime(500));
    expect(screen.getByRole("status")).toHaveTextContent("5 ducks");
    expect(onSay.mock.calls).toEqual([["four"], ["five"]]);
    // The last duck is still arriving: the answers stay shut until it has.
    expect(onPlayed).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "five" })).toBeDisabled();
    act(() => void vi.advanceTimersByTime(300));
    expect(onPlayed).toHaveBeenCalledOnce();
    await userEvent
      .setup({ advanceTimers: vi.advanceTimersByTime })
      .click(screen.getByRole("button", { name: "five" }));
    expect(onAnswer).toHaveBeenCalledWith(5);
  });

  it("takes things away from the end of the line", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { container } = renderWithStrata(
      <ChangeSet {...base} start={5} change={-2} answers={[2, 3, 4]} stepMs={500} />,
    );
    expect(container.querySelectorAll("[data-there]")).toHaveLength(5);
    await userEvent
      .setup({ advanceTimers: vi.advanceTimersByTime })
      .click(screen.getByRole("button", { name: "Watch" }));
    act(() => void vi.advanceTimersByTime(1000));
    expect(container.querySelectorAll("[data-there]")).toHaveLength(3);
    expect([...container.querySelectorAll("[data-there]")].map((e) => (e as HTMLElement).style.left)).toEqual([
      "0%",
      "20%",
      "40%",
    ]);
    expect(screen.getByRole("status")).toHaveTextContent("3 ducks");
  });

  it("rewinds when the round changes, so the answers are shut until it is watched again", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { rerender } = renderWithStrata(<ChangeSet {...base} stepMs={500} />);
    await user.click(screen.getByRole("button", { name: "Watch" }));
    act(() => void vi.advanceTimersByTime(1300));
    expect(screen.getByRole("status")).toHaveTextContent("5 ducks");
    expect(screen.getByRole("button", { name: "five" })).toBeEnabled();
    rerender(<ChangeSet {...base} start={2} stepMs={500} />);
    expect(screen.getByRole("status")).toHaveTextContent("2 ducks");
    expect(screen.getByRole("button", { name: "five" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Watch" })).toBeEnabled();
  });

  it("jumps to the end under reduced motion", async () => {
    vi.stubGlobal("matchMedia", (q: string) => ({
      matches: true,
      media: q,
      addEventListener() {},
      removeEventListener() {},
    }));
    const onSay = vi.fn();
    renderWithStrata(<ChangeSet {...base} onSay={onSay} />);
    await userEvent.click(screen.getByRole("button", { name: "Watch" }));
    expect(screen.getByRole("status")).toHaveTextContent("5 ducks");
    expect(onSay).toHaveBeenCalledWith("five");
    expect(screen.getByRole("button", { name: "five" })).toBeEnabled();
    vi.unstubAllGlobals();
  });

  it("stops a change that is running when the round changes: nothing more is said or reported for the old one", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const onSay = vi.fn();
    const onPlayed = vi.fn();
    const { rerender } = renderWithStrata(<ChangeSet {...base} onSay={onSay} onPlayed={onPlayed} stepMs={500} />);
    await userEvent
      .setup({ advanceTimers: vi.advanceTimersByTime })
      .click(screen.getByRole("button", { name: "Watch" }));
    act(() => void vi.advanceTimersByTime(500));
    expect(onSay).toHaveBeenCalledTimes(1);
    rerender(<ChangeSet {...base} start={1} onSay={onSay} onPlayed={onPlayed} stepMs={500} />);
    act(() => void vi.advanceTimersByTime(3000));
    expect(onSay).toHaveBeenCalledTimes(1);
    expect(onPlayed).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("1 ducks");
    expect(screen.getByRole("button", { name: "Watch" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "five" })).toBeDisabled();
  });

  it("refuses a change that is nothing or goes below none", () => {
    expect(() => renderWithStrata(<ChangeSet {...base} change={0} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<ChangeSet {...base} start={1} change={-2} />)).toThrow(RangeError);
  });
});
