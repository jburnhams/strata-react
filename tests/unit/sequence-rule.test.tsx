import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { SequenceRuleBoard, type SequenceRuleStimulus } from "../../src/components/sequence-rule";
import { renderWithStrata } from "../../src/testing";

const stim = (over: Partial<SequenceRuleStimulus> = {}): SequenceRuleStimulus => ({
  kind: "sequence_rule",
  mode: "terms",
  display: "list",
  terms: [1, 2, 4, 8],
  ask: 2,
  ...over,
});
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const type = (name: string, value: string) =>
  fireEvent.change(screen.getByRole("textbox", { name }), { target: { value } });

describe("SequenceRuleBoard", () => {
  it("fills list blanks one at a time and names the step", () => {
    const change = vi.fn();
    renderWithStrata(<SequenceRuleBoard stimulus={stim({ ask_step: true })} onChange={change} />);
    type("Term 5 value", "16");
    press("Term 6, blank");
    type("Term 6 value", "32");
    press("Step: times");
    type("Step: number", "2");
    expect(change).toHaveBeenLastCalledWith({ terms: [16, 32], step: ["×", 2] });
  });

  it("uses its own row for arrows and for a single shown term", () => {
    const change = vi.fn();
    renderWithStrata(<SequenceRuleBoard stimulus={stim({ display: "arrows", terms: [3] })} onChange={change} />);
    type("Term 3 value", "9");
    expect(change).toHaveBeenLastCalledWith({ terms: [null, 9] });
  });

  it("carries on take-away sentences with a rising number", () => {
    const change = vi.fn();
    renderWithStrata(
      <SequenceRuleBoard
        stimulus={stim({
          display: "sentences",
          terms: undefined,
          sentences: [[11, 2, 9]],
          start: 11,
          next_subtrahend: 3,
        })}
        onChange={change}
      />,
    );
    expect(screen.getByText("11 − 2 = 9")).toBeInTheDocument();
    type("11 take away 4", "7");
    expect(change).toHaveBeenLastCalledWith({ terms: [null, 7] });
  });

  it("labels two alternating steps", () => {
    const change = vi.fn();
    renderWithStrata(
      <SequenceRuleBoard stimulus={stim({ mode: "alternate", terms: [10, 13, 12] })} onChange={change} />,
    );
    press("Second step: take away");
    type("Second step: number", "1");
    expect(change).toHaveBeenLastCalledWith({
      labels: [
        [null, null],
        ["−", 1],
      ],
    });
  });

  it("counts between two numbers", () => {
    const change = vi.fn();
    renderWithStrata(
      <SequenceRuleBoard stimulus={stim({ mode: "between", terms: [0, 2], low: 8, high: 18 })} onChange={change} />,
    );
    type("How many", "4");
    expect(change).toHaveBeenLastCalledWith({ count: 4 });
  });

  it("adds and removes steps until stopped", () => {
    const change = vi.fn();
    renderWithStrata(<SequenceRuleBoard stimulus={stim({ mode: "until", terms: [7] })} onChange={change} />);
    type("Step 1 result", "5");
    press("Add step");
    type("Step 2 result", "3");
    expect(change).toHaveBeenLastCalledWith({ terms: [5, 3] });
    press("Remove last step");
    press("Remove last step");
    expect(change).toHaveBeenLastCalledWith({ terms: [] });
    expect(screen.getByRole("button", { name: "Remove last step" })).toBeDisabled();
  });

  it("builds three whole open sequences that begin with the shown terms", () => {
    const submit = vi.fn();
    renderWithStrata(
      <SequenceRuleBoard stimulus={stim({ mode: "open", terms: [1, 2, 4], sequences: 3 })} onSubmit={submit} />,
    );
    type("Way 1, number 4", "8");
    press("Add a number to way 1");
    type("Way 1, number 6", "32");
    press("Check");
    expect(submit).toHaveBeenCalledWith({
      sequences: [
        [1, 2, 4, 8, null, 32],
        [1, 2, 4, null, null],
        [1, 2, 4, null, null],
      ],
    });
  });

  it("shows statuses and disables", () => {
    renderWithStrata(
      <SequenceRuleBoard
        stimulus={stim()}
        value={{ terms: [16, 30] }}
        verdict={{ correct: false, score: 0.5, item_statuses: ["correct", "wrong"] }}
        disabled
      />,
    );
    expect(screen.getByRole("button", { name: "Term 6, 30, wrong" })).toBeDisabled();
    expect(screen.getByRole("textbox", { name: "Term 5 value, correct" })).toBeDisabled();
  });
});
