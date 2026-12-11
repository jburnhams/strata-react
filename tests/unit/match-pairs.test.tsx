import { describe, expect, it, vi } from "vite-plus/test";
import * as React from "react";
import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MatchPairs, matchResult, type MatchPair } from "../../src";
import { renderWithStrata } from "../../src/testing";

// Two columns of cards joined in pairs (issue #537): the pairs and the key are the app's.

const left = [
  { id: "rain", label: "It rained", say: "it rained" },
  { id: "cold", label: "It was cold" },
];
const right = [
  { id: "wet", label: "The path was wet" },
  { id: "coat", label: "She wore a coat" },
  { id: "decoy", label: "The bell rang" },
];
const answer = { rain: "wet", cold: "coat" };

function Round(props: Partial<React.ComponentProps<typeof MatchPairs>>) {
  const [pairs, setPairs] = React.useState<MatchPair[]>([]);
  return (
    <MatchPairs
      label="Match each cause to its effect"
      left={left}
      right={right}
      pairs={pairs}
      onJoin={(p) => setPairs((q) => [...q, p])}
      onUndo={(p) => setPairs((q) => q.filter((x) => x !== p))}
      answer={answer}
      marks={{ held: "Picked up" }}
      {...props}
    />
  );
}

describe("MatchPairs", () => {
  it("joins a card to its pair by two taps, either side first, and numbers both", async () => {
    renderWithStrata(<Round />);
    await userEvent.click(screen.getByRole("button", { name: "The path was wet" }));
    expect(screen.getByText("Picked up")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "It rained" }));
    expect(screen.getByRole("button", { name: "It rained, joined, pair 1" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "The path was wet, joined, pair 1" })).toBeInTheDocument();
  });

  it("breaks a pair when a joined card is tapped", async () => {
    renderWithStrata(<Round />);
    await userEvent.click(screen.getByRole("button", { name: "It rained" }));
    await userEvent.click(screen.getByRole("button", { name: "The path was wet" }));
    await userEvent.click(screen.getByRole("button", { name: "It rained, joined, pair 1" }));
    expect(screen.getByRole("button", { name: "It rained" })).toBeInTheDocument();
  });

  it("refuses a wrong join when immediate, and reports every attempt", async () => {
    const onAttempt = vi.fn();
    renderWithStrata(<Round immediate onAttempt={onAttempt} />);
    await userEvent.click(screen.getByRole("button", { name: "It rained" }));
    await userEvent.click(screen.getByRole("button", { name: "The bell rang" }));
    expect(onAttempt).toHaveBeenLastCalledWith({ left: "rain", right: "decoy" }, false);
    expect(screen.getByRole("button", { name: "It rained" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "It rained" }));
    await userEvent.click(screen.getByRole("button", { name: "The path was wet" }));
    expect(onAttempt).toHaveBeenLastCalledWith({ left: "rain", right: "wet" }, true);
    expect(screen.getByRole("button", { name: "It rained, joined, pair 1" })).toBeInTheDocument();
  });

  it("says a card on focus, and joins a right card once unless many", async () => {
    const onSay = vi.fn();
    const { unmount } = renderWithStrata(<Round onSay={onSay} />);
    await userEvent.click(screen.getByRole("button", { name: "It rained" }));
    expect(onSay).toHaveBeenCalledWith("it rained");
    await userEvent.click(screen.getByRole("button", { name: "The path was wet" }));
    // One to one: the right card is taken, so tapping it with another card held breaks the pair instead.
    await userEvent.click(screen.getByRole("button", { name: "It was cold" }));
    await userEvent.click(screen.getByRole("button", { name: "The path was wet, joined, pair 1" }));
    expect(screen.getByRole("button", { name: "It rained" })).toBeInTheDocument();
    unmount();
    renderWithStrata(<Round many />);
    await userEvent.click(screen.getByRole("button", { name: "It rained" }));
    await userEvent.click(screen.getByRole("button", { name: "The path was wet" }));
    await userEvent.click(screen.getByRole("button", { name: "It was cold" }));
    await userEvent.click(screen.getByRole("button", { name: "The path was wet, joined, pair 1" }));
    expect(screen.getByRole("button", { name: "It was cold, joined, pair 2" })).toBeInTheDocument();
  });

  it("joins from the keyboard: Enter picks a card up, Enter on its pair joins them", async () => {
    renderWithStrata(<Round />);
    screen.getByRole("button", { name: "It rained" }).focus();
    await userEvent.keyboard("{Enter}");
    expect(screen.getByText("Picked up")).toBeInTheDocument();
    screen.getByRole("button", { name: "The path was wet" }).focus();
    await userEvent.keyboard("{Enter}");
    expect(screen.getByRole("button", { name: "It rained, joined, pair 1" })).toBeInTheDocument();
  });

  it("shows every number on a right card that several pairs share, and reports attempts only against a key", async () => {
    const onAttempt = vi.fn();
    const { unmount } = renderWithStrata(<Round many />);
    await userEvent.click(screen.getByRole("button", { name: "It rained" }));
    await userEvent.click(screen.getByRole("button", { name: "The path was wet" }));
    await userEvent.click(screen.getByRole("button", { name: "It was cold" }));
    await userEvent.click(screen.getByRole("button", { name: /The path was wet, joined/ }));
    expect(screen.getByRole("button", { name: /The path was wet, joined/ })).toHaveTextContent("1, 2");
    unmount();
    renderWithStrata(<Round answer={undefined} onAttempt={onAttempt} />);
    await userEvent.click(screen.getByRole("button", { name: "It rained" }));
    await userEvent.click(screen.getByRole("button", { name: "The bell rang" }));
    expect(onAttempt).not.toHaveBeenCalled();
  });

  it("ends a drag off target with nothing joined, and the click after a drop does not hold the card", () => {
    renderWithStrata(<Round />);
    const from = screen.getByRole("button", { name: "It rained" });
    fireEvent.pointerDown(from, { clientX: 5, clientY: 5, button: 0, isPrimary: true, pointerId: 1 });
    fireEvent.pointerMove(window, { clientX: 400, clientY: 400, pointerId: 1 });
    fireEvent.pointerUp(window, { clientX: 400, clientY: 400, pointerId: 1 });
    fireEvent.click(from);
    expect(screen.queryByText("Picked up")).toBeNull();
    expect(screen.getByRole("button", { name: "It rained" })).toBeInTheDocument();
  });

  it("joins by dragging a card onto its pair", () => {
    renderWithStrata(<Round />);
    const from = screen.getByRole("button", { name: "It rained" });
    const to = screen.getByRole("button", { name: "The path was wet" });
    to.getBoundingClientRect = () => ({
      left: 100,
      right: 200,
      top: 0,
      bottom: 50,
      width: 100,
      height: 50,
      x: 100,
      y: 0,
      toJSON: () => ({}),
    });
    fireEvent.pointerDown(from, { clientX: 5, clientY: 5, button: 0, isPrimary: true, pointerId: 1 });
    fireEvent.pointerMove(window, { clientX: 150, clientY: 20, pointerId: 1 });
    fireEvent.pointerUp(window, { clientX: 150, clientY: 20, pointerId: 1 });
    expect(screen.getByRole("button", { name: "It rained, joined, pair 1" })).toBeInTheDocument();
  });

  it("reports right, wrong and missing from the Check", async () => {
    const onCheck = vi.fn();
    renderWithStrata(<Round check={{ label: "Check", onCheck }} />);
    await userEvent.click(screen.getByRole("button", { name: "It rained" }));
    await userEvent.click(screen.getByRole("button", { name: "The bell rang" }));
    await userEvent.click(screen.getByRole("button", { name: /Check/ }));
    expect(onCheck).toHaveBeenCalledWith({ rain: "wrong", cold: "missing" });
  });

  it("needs an answer to judge as it goes", () => {
    expect(() => renderWithStrata(<Round immediate answer={undefined} />)).toThrow(RangeError);
    expect(matchResult([{ left: "a", right: "x" }], { a: "x", b: "y" })).toEqual({ a: "right", b: "missing" });
  });
});
