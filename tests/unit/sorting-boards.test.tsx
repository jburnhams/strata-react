import { cleanup, fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import {
  ClassificationBoard,
  ExerciseBoard,
  FoldLinesBoard,
  foldAngleAt,
  MissingDigitBoard,
  type FoldLinesStimulus,
} from "../../src";
import { renderWithStrata } from "../../src/testing";
import rounds from "../../stories/fixtures/sorting-boards-rounds.json";

const press = async (name: string) => userEvent.click(screen.getByRole("button", { name }));
const check = () => screen.getByRole("button", { name: "Check" });
// Through the dispatcher, as an app draws them.
const show = (stimulus: { kind: string }) => {
  const onSubmit = vi.fn();
  renderWithStrata(<ExerciseBoard stimulus={stimulus} onSubmit={onSubmit} />);
  return async () => {
    await press("Check");
    return onSubmit.mock.lastCall?.[0];
  };
};
const fill = async (values: number[]) => {
  for (const [i, box] of screen.getAllByRole("textbox").entries()) await userEvent.type(box, String(values[i]));
};

describe("sorting boards", () => {
  it("sends the hidden arrow results in order", async () => {
    const send = show(rounds.branching_arrows.stimulus);
    expect(check()).toBeDisabled();
    await fill(rounds.branching_arrows.answer.values);
    expect(await send()).toEqual(rounds.branching_arrows.answer);
  });

  it("sends the factors typed, sorted, and takes one out again", async () => {
    const send = show(rounds.factor_list.stimulus);
    expect(check()).toBeDisabled();
    for (const v of [...rounds.factor_list.answer.values].reverse()) {
      await userEvent.type(screen.getByRole("textbox", { name: "A factor" }), `${v}{Enter}`);
    }
    await userEvent.type(screen.getByRole("textbox", { name: "A factor" }), "5");
    await press("Add");
    await press("Take out 5");
    expect(await send()).toEqual(rounds.factor_list.answer);
  });

  it("sends a column addition's missing digits in reading order", async () => {
    const send = show(rounds.missing_digit.stimulus);
    expect(check()).toBeDisabled();
    await fill(rounds.missing_digit.answer.values);
    expect(await send()).toEqual(rounds.missing_digit.answer);
  });

  it("orders digits by row, leaves the padding zero out and survives a short draft", async () => {
    const stimulus = {
      kind: "missing_digit",
      addends: [
        [0, null],
        [null, 9],
      ],
      total: [8, null],
      use_all_digits: true,
    } as const;
    const onSubmit = vi.fn();
    renderWithStrata(<MissingDigitBoard stimulus={stimulus} value={{ values: [] }} onSubmit={onSubmit} />);
    expect(check()).toBeDisabled();
    cleanup();
    renderWithStrata(<MissingDigitBoard stimulus={stimulus} onSubmit={onSubmit} />);
    expect(screen.queryByText("0")).toBeNull();
    const type = (name: string, v: string) => userEvent.type(screen.getByRole("textbox", { name }), v);
    await type("ones of total", "3");
    await type("tens of number 2", "2");
    await type("ones of number 1", "1");
    await press("Check");
    expect(onSubmit).toHaveBeenLastCalledWith({ values: [1, 2, 3] });
  });

  it("checks a factor still in the box", async () => {
    const stimulus = { kind: "factor_list", number: 17 };
    const send = show(stimulus);
    await userEvent.type(screen.getByRole("textbox", { name: "A factor" }), "1{Enter}");
    await userEvent.type(screen.getByRole("textbox", { name: "A factor" }), "17");
    expect(await send()).toEqual({ values: [1, 17] });
  });

  it("sends a grid's missing numbers in reading order", async () => {
    const send = show(rounds.number_grid.stimulus);
    await fill(rounds.number_grid.answer.values);
    expect(await send()).toEqual(rounds.number_grid.answer);
  });

  it("sorts each number with one press on the box it goes in", async () => {
    const send = show(rounds.classification.stimulus);
    const s = rounds.classification.stimulus;
    expect(check()).toBeDisabled();
    for (const v of s.values)
      await press(rounds.classification.answer.matching.includes(v) ? s.matching_label : s.complement_label);
    const sent = await send();
    const sorted = (list: number[]) => list.toSorted((a, b) => a - b);
    expect(sorted(sent.matching)).toEqual(sorted(rounds.classification.answer.matching));
    expect(sorted(sent.complement)).toEqual(sorted(rounds.classification.answer.complement));
  });

  it("sorts a number out of turn, and takes one out of a box again", async () => {
    const stimulus = { kind: "classification", values: [3, 8], matching_label: "odd", complement_label: "even" };
    const send = show(stimulus);
    expect(screen.getByRole("button", { name: "3" })).toHaveAttribute("aria-pressed", "true");
    await press("8");
    expect(screen.getByRole("button", { name: "8" })).toHaveAttribute("aria-pressed", "true");
    await press("odd");
    await press("Take out 8");
    await press("odd");
    await press("even");
    expect(await send()).toEqual({ matching: [3], complement: [8] });
  });

  it("points from the number to sort to the boxes until every number is in one", async () => {
    const stimulus = { kind: "classification", values: [3, 8], matching_label: "odd", complement_label: "even" };
    show(stimulus);
    const pile = screen.getByRole("group", { name: "Numbers to sort" });
    expect(pile.querySelectorAll("svg")).toHaveLength(2);
    await press("odd");
    expect(pile.querySelectorAll("svg")).toHaveLength(2);
    await press("even");
    expect(pile.querySelectorAll("svg")).toHaveLength(0);
  });

  it("sorts a number by dragging it into a box", () => {
    const onChange = vi.fn();
    const stimulus = {
      kind: "classification",
      values: [3, 8],
      matching_label: "odd",
      complement_label: "even",
    } as const;
    renderWithStrata(<ClassificationBoard stimulus={stimulus} onChange={onChange} />);
    const odd = screen.getByRole("button", { name: "odd" });
    const even = screen.getByRole("button", { name: "even" });
    odd.getBoundingClientRect = () => new DOMRect(0, 100, 100, 100);
    even.getBoundingClientRect = () => new DOMRect(120, 100, 100, 100);
    const three = screen.getByRole("button", { name: "3" });
    fireEvent.pointerDown(three, { pointerId: 1, isPrimary: true, button: 0, clientX: 50, clientY: 20 });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 50, clientY: 150 });
    expect(document.querySelector("[data-drag-ghost]")).toHaveTextContent("3");
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 50, clientY: 150 });
    expect(onChange).toHaveBeenLastCalledWith({ matching: [3], complement: [] });
  });

  it("picks primes", async () => {
    const send = show(rounds.prime_list.stimulus);
    for (const v of rounds.prime_list.answer.values) await press(String(v));
    expect(await send()).toEqual(rounds.prime_list.answer);
  });

  it("turns a fold line on every copy with the keyboard buttons", async () => {
    const send = show(rounds.fold_lines.stimulus);
    const want = rounds.fold_lines.answer.folds.map((f) => f.angle);
    const order = [0, 18, 30, 36, 45, 60, 72, 90, 108, 120, 135, 144, 150, 162];
    for (const [i, angle] of want.entries()) {
      for (let k = 0; k <= order.indexOf(angle); k++) await press(`Turn the line on copy ${i + 1} right`);
    }
    expect(await send()).toEqual(rounds.fold_lines.answer);
  });

  it("says how to draw a fold line", () => {
    show(rounds.fold_lines.stimulus);
    expect(screen.getByText(/Press a shape to draw a line on it/)).toBeInTheDocument();
  });

  it("sets a line where the drawing is pressed", () => {
    const onChange = vi.fn();
    renderWithStrata(<FoldLinesBoard stimulus={rounds.fold_lines.stimulus as FoldLinesStimulus} onChange={onChange} />);
    const drawing = screen.getByRole("img", { name: "Copy 1, square, no line" });
    drawing.getBoundingClientRect = () => ({ left: 100, top: 200, width: 160, height: 160 }) as DOMRect;
    // Up and to the right of the centre of the drawing.
    fireEvent.click(drawing, { clientX: 220, clientY: 240 });
    expect(onChange).toHaveBeenLastCalledWith({
      folds: [{ angle: 45, colours: ["red", "blue"] }, null, null, null],
    });
  });

  it("snaps a press to the nearest direction, either end of the line", () => {
    expect(foldAngleAt(0, -10)).toBe(0);
    expect(foldAngleAt(0, 10)).toBe(0);
    expect(foldAngleAt(10, -10)).toBe(45);
    expect(foldAngleAt(-10, -10)).toBe(135);
  });
});
