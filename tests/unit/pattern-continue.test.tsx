import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import {
  PatternContinueBoard,
  patternItemName,
  type PatternContinueStimulus,
} from "../../src/components/pattern-continue";
import { renderWithStrata } from "../../src/testing";

const nut = { token: "nut", shape: "nut", colour: "brown" };
const pebble = { token: "pebble", shape: "pebble", colour: "grey" };
const stimulus: PatternContinueStimulus = {
  kind: "pattern_continue",
  mode: "objects",
  input: "choose",
  instruction: "Carry on the pattern.",
  rows: [{ shown: [nut, nut, pebble, nut, nut, pebble], ask: 3 }],
  bank: [nut, pebble],
};

describe("PatternContinueBoard", () => {
  it("fills slots in turn from the bank and reports tokens", () => {
    const onChange = vi.fn();
    const onSubmit = vi.fn();
    renderWithStrata(<PatternContinueBoard stimulus={stimulus} onChange={onChange} onSubmit={onSubmit} />);
    const bank = screen.getByRole("group", { name: "Choices" });
    const [n, p] = bank.querySelectorAll("button");
    fireEvent.click(n!);
    fireEvent.click(n!);
    fireEvent.click(p!);
    expect(onChange).toHaveBeenLastCalledWith({ rows: [["nut", "nut", "pebble"]] });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    expect(onSubmit).toHaveBeenCalledWith({ rows: [["nut", "nut", "pebble"]] });
  });

  it("sends the one missing thing as it is tapped, and another after a miss", () => {
    const onSubmit = vi.fn();
    const one = { ...stimulus, rows: [{ shown: [nut, pebble, nut], ask: 1 }] };
    const view = renderWithStrata(<PatternContinueBoard stimulus={one} onSubmit={onSubmit} />);
    expect(screen.queryByRole("button", { name: "Check" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "brown nut" }));
    expect(onSubmit).toHaveBeenLastCalledWith({ rows: [["nut"]] });
    view.rerender(<PatternContinueBoard stimulus={one} onSubmit={onSubmit} verdict={{ correct: false, score: 0 }} />);
    fireEvent.click(screen.getByRole("button", { name: "grey pebble" }));
    expect(onSubmit).toHaveBeenLastCalledWith({ rows: [["pebble"]] });
  });

  it("keeps Check for one square, which may be left empty", () => {
    const one: PatternContinueStimulus = { ...stimulus, mode: "cells", rows: [{ shown: [nut, null, nut], ask: 1 }] };
    renderWithStrata(<PatternContinueBoard stimulus={one} onSubmit={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Check" })).toBeInTheDocument();
  });

  it("takes back a slot and lets a gap be skipped", () => {
    const onChange = vi.fn();
    renderWithStrata(<PatternContinueBoard stimulus={stimulus} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Row 1, space 2, empty" }));
    fireEvent.click(screen.getByRole("button", { name: "grey pebble" }));
    expect(onChange).toHaveBeenLastCalledWith({ rows: [[null, "pebble", null]] });
    fireEvent.click(screen.getByRole("button", { name: "Row 1, space 2, grey pebble" }));
    expect(onChange).toHaveBeenLastCalledWith({ rows: [[null, null, null]] });
  });

  it("takes typed values and colour names, and locks when disabled", () => {
    const onChange = vi.fn();
    const { unmount } = renderWithStrata(
      <PatternContinueBoard stimulus={{ ...stimulus, input: "type" }} onChange={onChange} />,
    );
    fireEvent.change(screen.getByRole("textbox", { name: "Row 1, space 1" }), { target: { value: "12" } });
    expect(onChange).toHaveBeenLastCalledWith({ rows: [["12", null, null]] });
    unmount();
    renderWithStrata(<PatternContinueBoard stimulus={{ ...stimulus, input: "colour" }} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "brown" }));
    expect(onChange).toHaveBeenLastCalledWith({ rows: [["brown", null, null]] });
  });

  it("locks every control and hands pen slots to the caller", () => {
    const { unmount } = renderWithStrata(<PatternContinueBoard stimulus={stimulus} disabled />);
    expect(screen.getByRole("button", { name: "brown nut" })).toBeDisabled();
    unmount();
    const onChange = vi.fn();
    renderWithStrata(
      <PatternContinueBoard
        stimulus={{ ...stimulus, input: "pen" }}
        onChange={onChange}
        renderPenSlot={({ label, onValue }) => <button onClick={() => onValue("?")}>{`Draw ${label}`}</button>}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Draw Row 1, space 1, empty" }));
    expect(onChange).toHaveBeenLastCalledWith({ rows: [["?", null, null]] });
  });

  it("names items", () => {
    expect(patternItemName(null)).toBe("empty");
    expect(patternItemName({ token: "10" })).toBe("10");
    expect(patternItemName({ token: "apple", count: 3 })).toBe("3 apple");
  });
});
