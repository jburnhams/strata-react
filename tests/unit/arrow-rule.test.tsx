import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { ArrowDiagramBoard, type ArrowDiagramStimulus } from "../../src/components/arrow-diagram";
import { RuleRewriteBoard, type RuleRewriteStimulus } from "../../src/components/rule-rewrite";
import { renderWithStrata } from "../../src/testing";

const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const type = (name: string, value: string) =>
  fireEvent.change(screen.getByRole("textbox", { name }), { target: { value } });

const arrows: ArrowDiagramStimulus = {
  kind: "arrow_diagram",
  numbers: [1, null, 0],
  arrows: [
    [0, 1, null, null],
    [1, 2, "−", 2],
  ],
  ops: ["+", "−"],
};
const rules: RuleRewriteStimulus = {
  kind: "rule_rewrite",
  vars: ["a", "b"],
  table: [
    [10, null],
    [null, 3],
  ],
  own_column: true,
  forms: 2,
  given: ["a", "+", "b", "=", "17"],
  tiles: { variables: ["a", "b"], numbers: ["17"], operators: ["+", "−", "="] },
};

describe("ArrowDiagramBoard", () => {
  it("offers only the allowed signs and one box per missing number", () => {
    const change = vi.fn();
    renderWithStrata(<ArrowDiagramBoard stimulus={arrows} onChange={change} />);
    expect(screen.queryByRole("button", { name: "Arrow 1: times" })).toBeNull();
    expect(screen.getAllByRole("textbox", { name: /Missing number/ })).toHaveLength(1);
    type("Missing number 1", "2");
    press("Arrow 1: add");
    type("Arrow 1: number", "1");
    expect(change).toHaveBeenLastCalledWith({ values: [2], labels: [["+", 1]] });
  });

  it("shows statuses, disables and submits", () => {
    const submit = vi.fn();
    renderWithStrata(
      <ArrowDiagramBoard
        stimulus={arrows}
        value={{ values: [2], labels: [["+", 1]] }}
        verdict={{ correct: true, score: 1, item_statuses: ["correct", "correct"] }}
        onSubmit={submit}
      />,
    );
    expect(screen.getByRole("group", { name: "Arrow 1 label, correct" })).toBeInTheDocument();
    // A marked board is finished: nothing more can be sent.
    expect(screen.getByRole("button", { name: "Check" })).toBeDisabled();
  });
});

describe("RuleRewriteBoard", () => {
  it("fills the table, the free column and rows of tiles", () => {
    const change = vi.fn();
    renderWithStrata(<RuleRewriteBoard stimulus={rules} onChange={change} />);
    type("b in column 1", "7");
    type("Your own a", "9");
    press("Tile b");
    press("Tile equals");
    press("Tile 17");
    press("Tile take away");
    press("Tile a");
    expect(screen.getByRole("button", { name: "Tile a" })).toBeDisabled();
    press("Way 2: empty");
    press("Tile a");
    press("Remove last tile");
    expect(change).toHaveBeenLastCalledWith({
      values: [7, null],
      own: [9, null],
      forms: [["b", "=", "17", "−", "a"], []],
    });
    expect(screen.getByRole("button", { name: "Way 1: b equals 17 take away a" })).toBeInTheDocument();
  });

  it("marks rows and locks when disabled", () => {
    renderWithStrata(
      <RuleRewriteBoard
        stimulus={{ ...rules, own_column: false, given: null }}
        verdict={{ correct: false, score: 0.5, item_statuses: ["correct", "correct", "wrong", "correct"] }}
        disabled
      />,
    );
    expect(screen.getByRole("button", { name: "Way 1: empty, wrong" })).toBeDisabled();
    expect(screen.getByRole("textbox", { name: "b in column 1, correct" })).toBeDisabled();
  });
});
