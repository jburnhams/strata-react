import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import {
  InequalitySetBoard,
  emptyInequalityResponse,
  inequalityText,
  type InequalitySetStimulus,
} from "../../src/components/inequality-set";
import { renderWithStrata } from "../../src/testing";

const any = (over: Partial<InequalitySetStimulus> = {}): InequalitySetStimulus => ({
  kind: "inequality_set",
  mode: "any",
  vars: [{ name: "a", input: "type", min: 0, max: 10 }],
  constraints: [{ left: "a", op: "<", right: 4 }],
  ...over,
});
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const type = (name: string, value: string) =>
  fireEvent.change(screen.getByRole("textbox", { name }), { target: { value } });

describe("InequalitySetBoard", () => {
  it("keeps blank apart from zero and reports typed numbers", () => {
    const change = vi.fn();
    renderWithStrata(<InequalitySetBoard stimulus={any()} onChange={change} />);
    expect(screen.getByRole("textbox", { name: "Number for a" })).toHaveValue("");
    type("Number for a", "0");
    expect(change).toHaveBeenLastCalledWith({ values: { a: 0 } });
    type("Number for a", "");
    expect(change).toHaveBeenLastCalledWith({ values: { a: null } });
    expect(screen.getByText("blank is less than 4")).toBeInTheDocument();
  });

  it("builds a count with a stepper, offers none, and colours counters", () => {
    const change = vi.fn();
    renderWithStrata(
      <InequalitySetBoard
        stimulus={any({ vars: [{ name: "a", input: "count", min: 0, max: 3, coloured: true }] })}
        onChange={change}
      />,
    );
    expect(screen.getByRole("button", { name: "Take one from a" })).toBeDisabled();
    press("Add one to a");
    press("Add one to a");
    press("Colour counter 2 of a");
    expect(change).toHaveBeenLastCalledWith({ values: { a: 2 }, coloured: { a: 2 } });
    press("Take one from a");
    expect(change).toHaveBeenLastCalledWith({ values: { a: 1 }, coloured: { a: 1 } });
    press("None for a");
    expect(change).toHaveBeenLastCalledWith({ values: { a: 0 }, coloured: { a: 0 } });
    press("Add one to a");
    press("Add one to a");
    press("Add one to a");
    expect(screen.getByRole("button", { name: "Add one to a" })).toBeDisabled();
  });

  it("chooses from a small range and asks several different values", () => {
    const change = vi.fn();
    const { unmount } = renderWithStrata(
      <InequalitySetBoard
        stimulus={any({ vars: [{ name: "a", input: "choose", min: 0, max: 5 }] })}
        onChange={change}
      />,
    );
    press("3");
    expect(change).toHaveBeenLastCalledWith({ values: { a: 3 } });
    press("3");
    expect(change).toHaveBeenLastCalledWith({ values: { a: null } });
    unmount();
    renderWithStrata(<InequalitySetBoard stimulus={any({ accept: 2 })} onChange={change} />);
    type("Number for a, answer 2", "1");
    expect(change).toHaveBeenLastCalledWith({ values: { a: [null, 1] } });
  });

  it("collects a whole solution set", () => {
    const change = vi.fn();
    renderWithStrata(
      <InequalitySetBoard
        stimulus={any({ mode: "all", domain: { min: 0, max: 5 } })}
        onChange={change}
        onSubmit={vi.fn()}
      />,
    );
    press("a can be 3");
    press("a can be 1");
    expect(change).toHaveBeenLastCalledWith({ set: { a: [1, 3] } });
    press("a can be 3");
    expect(change).toHaveBeenLastCalledWith({ set: { a: [1] } });
  });

  it("limits sign choices to the number of boxes", () => {
    const change = vi.fn();
    renderWithStrata(
      <InequalitySetBoard
        stimulus={{ kind: "inequality_set", mode: "signs", stacks: [{ left: 2, right: 3, boxes: 2 }] }}
        onChange={change}
      />,
    );
    press("is less than");
    press("is at most");
    press("is not equal to");
    expect(change).toHaveBeenLastCalledWith({ signs: [["<=", "!="]] });
    press("is at most");
    expect(change).toHaveBeenLastCalledWith({ signs: [["!=", null]] });
  });

  it("fills a table of pairs, leaving untouched rows blank", () => {
    const change = vi.fn();
    renderWithStrata(
      <InequalitySetBoard stimulus={{ kind: "inequality_set", mode: "pairs", sum_to: 2, rows: 4 }} onChange={change} />,
    );
    type("Pair 1, first number", "0");
    type("Pair 1, second number", "2");
    expect(change).toHaveBeenLastCalledWith({
      pairs: [
        [0, 2],
        [null, null],
        [null, null],
        [null, null],
      ],
    });
  });

  it("tips the balance from the statement and shows the typed number on it", () => {
    renderWithStrata(
      <InequalitySetBoard
        stimulus={any({ scene: "balance", constraints: [{ left: { sub: [4, "a"] }, op: ">", right: 2 }] })}
        value={{ values: { a: 1 } }}
      />,
    );
    expect(screen.getByRole("img")).toHaveAttribute(
      "aria-label",
      "A balance: 4 − 1 on the left, 2 on the right, the left side down",
    );
  });

  it("marks statements, says the difference, disables and submits", () => {
    const submit = vi.fn();
    const { unmount } = renderWithStrata(
      <InequalitySetBoard
        stimulus={any({ constraints: [{ left: "a", op: "<=", right: 4, by: 2 }] })}
        value={{ values: { a: 2 } }}
        verdict={{ correct: true, score: 1, item_statuses: ["correct"] }}
        onSubmit={submit}
      />,
    );
    expect(screen.getByText("2 is at most 4 (differ by 2), correct")).toBeInTheDocument();
    // A marked board is finished: nothing more can be sent.
    expect(screen.getByRole("button", { name: "Check" })).toBeDisabled();
    unmount();
    renderWithStrata(<InequalitySetBoard stimulus={any()} disabled />);
    expect(screen.getByRole("textbox")).toBeDisabled();
  });

  it("writes expressions and empty responses", () => {
    expect(inequalityText({ add: ["a", { sub: [5, "b"] }] }, (n) => n)).toBe("a + 5 − b");
    expect(emptyInequalityResponse({ kind: "inequality_set", mode: "pairs", sum_to: 2 }).pairs).toHaveLength(3);
    expect(emptyInequalityResponse(any({ mode: "all" }))).toEqual({ set: {} });
  });
});

it("offers only the signs a stack names", () => {
  renderWithStrata(
    <InequalitySetBoard
      stimulus={{
        kind: "inequality_set",
        mode: "signs",
        stacks: [{ left: 8, right: 9, boxes: 1, signs: ["<", ">", "="] }],
      }}
    />,
  );
  for (const name of [/is less than/, /is greater than/, /equals/]) {
    expect(screen.getAllByRole("button", { name }).length).toBeGreaterThan(0);
  }
  expect(screen.queryByRole("button", { name: /≤|is at most/ })).toBeNull();
});
