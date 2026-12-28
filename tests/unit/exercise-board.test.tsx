import { describe, expect, it, vi } from "vite-plus/test";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expectOneFilledButton, renderWithStrata } from "../../src/testing";
import { BUILT_IN_STIMULUS_KINDS, ExerciseBoard, MepMathsBoard } from "../../src";

describe("ExerciseBoard / MepMathsBoard", () => {
  it("lists all nine built-in strata_python.maths stimulus kinds", () => {
    expect(BUILT_IN_STIMULUS_KINDS).toEqual([
      "bar_model",
      "column_addition",
      "comparison_signs",
      "fact_family",
      "fraction_shading",
      "missing_equation",
      "number_pyramid",
      "number_sequence",
      "operation_chain",
    ]);
  });

  it("dispatches bar_model with numeric input, onChange, onSubmit, and verdict", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onSubmit = vi.fn();

    renderWithStrata(
      <MepMathsBoard
        stimulus={{ kind: "bar_model", whole: 10, parts: [7, null], equation: true }}
        onChange={onChange}
        onSubmit={onSubmit}
      />,
    );

    expectOneFilledButton();
    await user.type(screen.getByLabelText("Missing part"), "3");
    expect(onChange).toHaveBeenLastCalledWith({ value: 3 });

    await user.click(screen.getByRole("button", { name: "Check" }));
    expect(onSubmit).toHaveBeenCalledWith({ value: 3 });

    await user.click(screen.getByRole("button", { name: "Clear" }));
    expect(onChange).toHaveBeenLastCalledWith({ value: null });
  });

  it("dispatches column_addition with digit pad for answer and carry cells", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    renderWithStrata(
      <MepMathsBoard
        stimulus={{ kind: "column_addition", terms: [34, 28, 19], width: 2, check_carries: true }}
        onChange={onChange}
      />,
    );

    await user.click(screen.getByRole("button", { name: "1" }));
    expect(onChange).toHaveBeenLastCalledWith({ digits: [null, 1], carries: [null, null] });

    await user.click(screen.getByRole("button", { name: /Carry.*T/i }));
    await user.click(screen.getByRole("button", { name: "2" }));
    expect(onChange).toHaveBeenLastCalledWith({ digits: [null, 1], carries: [2, null] });
  });

  it("draws a take-away and takes its answer digits", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    renderWithStrata(
      <MepMathsBoard
        stimulus={{ kind: "column_addition", op: "-", terms: [52, 27], width: 2, check_carries: false }}
        onChange={onChange}
      />,
    );

    expect(screen.getByRole("group", { name: /52 (take away|minus) 27/ })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "5" }));
    expect(onChange).toHaveBeenLastCalledWith({ digits: [null, 5] });
  });

  it("dispatches comparison_signs and fraction_shading directly", async () => {
    const user = userEvent.setup();
    const onSignChange = vi.fn();
    const onShadeChange = vi.fn();

    const { rerender } = renderWithStrata(
      <MepMathsBoard stimulus={{ kind: "comparison_signs", values: [-4, 0] }} onChange={onSignChange} />,
    );
    await user.click(screen.getByRole("radio", { name: "less than" }));
    expect(onSignChange).toHaveBeenCalledWith({ signs: ["<"] });

    rerender(
      <MepMathsBoard
        stimulus={{ kind: "fraction_shading", cells: 4, numerator: 1, denominator: 2, arrangements: 2 }}
        onChange={onShadeChange}
        verdict={{ correct: false, score: 0, reason: "wrong_count", feedback: "Shade half of each grid." }}
      />,
    );
    await user.click(screen.getByRole("button", { name: /Way 1, part 1 of 4/ }));
    expect(onShadeChange).toHaveBeenCalledWith({ selections: [[0], []] });
    expect(screen.getByRole("alert")).toHaveTextContent("Shade half of each grid.");
  });

  it("dispatches fact_family with chip picking and operator toggles", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    renderWithStrata(<MepMathsBoard stimulus={{ kind: "fact_family", numbers: [3, 4, 7] }} onChange={onChange} />);

    await user.click(screen.getByRole("button", { name: "Use three" }));
    expect(onChange).toHaveBeenLastCalledWith({
      equations: [
        { left: 3, op: null, right: null, result: null },
        { left: null, op: null, right: null, result: null },
        { left: null, op: null, right: null, result: null },
        { left: null, op: null, right: null, result: null },
      ],
    });

    await user.click(screen.getAllByRole("radio", { name: "plus" })[0]!);
    expect(onChange).toHaveBeenLastCalledWith({
      equations: [
        { left: 3, op: "+", right: null, result: null },
        { left: null, op: null, right: null, result: null },
        { left: null, op: null, right: null, result: null },
        { left: null, op: null, right: null, result: null },
      ],
    });
  });

  it("dispatches missing_equation, number_pyramid, number_sequence (tenths), and operation_chain", async () => {
    const user = userEvent.setup();
    const onMissing = vi.fn();
    const onPyramid = vi.fn();
    const onSeq = vi.fn();
    const onChain = vi.fn();

    const { rerender } = renderWithStrata(
      <MepMathsBoard
        stimulus={{ kind: "missing_equation", left: null, op: "*", right: 6, result: 42 }}
        onChange={onMissing}
      />,
    );
    await user.type(screen.getByLabelText("Missing number"), "7");
    expect(onMissing).toHaveBeenLastCalledWith({ value: 7 });

    rerender(
      <MepMathsBoard
        stimulus={{
          kind: "number_pyramid",
          rows: [[15], [null, 8], [3, null, 4]],
          hidden: [
            [1, 0],
            [2, 1],
          ],
        }}
        onChange={onPyramid}
      />,
    );
    await user.type(screen.getByLabelText("Row 2, brick 1"), "7");
    expect(onPyramid).toHaveBeenLastCalledWith({ values: [7, null] });
    await user.click(screen.getByRole("button", { name: /Row 3, brick 2/i }));
    expect(screen.getByLabelText("Row 3, brick 2")).toHaveValue("");
    await user.type(screen.getByLabelText("Row 3, brick 2"), "4");
    expect(onPyramid).toHaveBeenLastCalledWith({ values: [7, 4] });

    rerender(
      <MepMathsBoard
        stimulus={{
          kind: "number_sequence",
          terms: ["0.5", null, "1.5"],
          hidden_indices: [1],
          use_tenths: true,
        }}
        onChange={onSeq}
        verdict={{ correct: true, score: 1 }}
      />,
    );
    await user.type(screen.getByLabelText("Term 2"), "1.0");
    expect(onSeq).toHaveBeenLastCalledWith({ values: ["1.0"] });
    expect(screen.getByRole("alert")).toHaveTextContent("Correct.");

    rerender(
      <MepMathsBoard
        stimulus={{
          kind: "operation_chain",
          nodes: [null, 12],
          operations: [["*", 3]],
          hidden_indices: [0],
        }}
        onChange={onChain}
        verdict={{ correct: false, score: 0, reason: "order_error" }}
      />,
    );
    await user.type(screen.getByLabelText("Box 1"), "4");
    expect(onChain).toHaveBeenLastCalledWith({ values: [4] });
    expect(screen.getByRole("alert")).toHaveTextContent("Not quite (order error).");
  });

  it("supports custom registry overrides, fallback rendering, disabled mode, and custom renderInput", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const { rerender } = renderWithStrata(
      <ExerciseBoard
        stimulus={{ kind: "custom_prompt", text: "Tap C" }}
        registry={{
          custom_prompt: ({ stimulus, onChange }) => (
            <button type="button" onClick={() => onChange?.("C")}>
              {String(stimulus.text)}
            </button>
          ),
        }}
        onSubmit={onSubmit}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Tap C" }));
    await user.click(screen.getByRole("button", { name: "Check" }));
    expect(onSubmit).toHaveBeenCalledWith("C");

    rerender(<ExerciseBoard stimulus={{ kind: "unknown_kind" }} />);
    expect(screen.getByText("Unsupported exercise")).toBeInTheDocument();
    expect(screen.getByText(/unknown_kind/)).toBeInTheDocument();

    rerender(
      <ExerciseBoard
        stimulus={{ kind: "bar_model", whole: 10, parts: [4, null] }}
        renderInput={({ label, onValue }) => (
          <button type="button" onClick={() => onValue(6)}>
            {`Custom input: ${label}`}
          </button>
        )}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Custom input: Missing part" }));

    rerender(
      <ExerciseBoard stimulus={{ kind: "number_pyramid", rows: [[5], [2, null]], hidden: [[1, 1]] }} disabled />,
    );
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("invalidates incomplete/invalid input, preserves drafts across re-allocated stimuli, clamps dimensions, and guards registry lookups", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onSubmit = vi.fn();

    // 1. Invalid text (lone "-") clears draft, shows Field error, and disables Check.
    const { rerender } = renderWithStrata(
      <MepMathsBoard
        stimulus={{ kind: "bar_model", whole: 10, parts: [7, null] }}
        onChange={onChange}
        onSubmit={onSubmit}
      />,
    );
    const input = screen.getByLabelText("Missing part");
    await user.type(input, "-7");
    expect(onChange).toHaveBeenLastCalledWith({ value: -7 });
    await user.type(input, "{Backspace}");
    expect(input).toHaveValue("-");
    expect(onChange).toHaveBeenLastCalledWith({ value: null });
    expect(screen.getByText("Enter a whole number.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Check" })).toBeDisabled();

    // Equivalent re-allocated stimulus preserves valid draft.
    await user.type(input, "3");
    expect(onChange).toHaveBeenLastCalledWith({ value: -3 });
    rerender(
      <MepMathsBoard
        stimulus={{ kind: "bar_model", whole: 10, parts: [7, null] }}
        onChange={onChange}
        onSubmit={onSubmit}
      />,
    );
    expect(screen.getByLabelText("Missing part")).toHaveValue("-3");

    // Switching to a new stimulus whose draft is also null clears stale invalid text and re-enables Check.
    await user.clear(screen.getByLabelText("Missing part"));
    await user.type(screen.getByLabelText("Missing part"), "-");
    expect(screen.getByRole("button", { name: "Check" })).toBeDisabled();
    rerender(
      <MepMathsBoard
        stimulus={{ kind: "bar_model", whole: 12, parts: [5, null] }}
        onChange={onChange}
        onSubmit={onSubmit}
      />,
    );
    expect(screen.getByLabelText("Missing part")).toHaveValue("");
    expect(screen.queryByText("Enter a whole number.")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Check" })).toBeEnabled();

    // Decimal validation clears invalid decimal draft and disables Check.
    rerender(
      <MepMathsBoard
        stimulus={{ kind: "number_sequence", terms: ["0.5", null, "1.5"], hidden_indices: [1], use_tenths: true }}
        onChange={onChange}
        onSubmit={onSubmit}
      />,
    );
    const decInput = screen.getByLabelText("Term 2");
    await user.type(decInput, "1.0");
    expect(onChange).toHaveBeenLastCalledWith({ values: ["1.0"] });
    await user.type(decInput, "{Backspace}");
    expect(decInput).toHaveValue("1.");
    expect(onChange).toHaveBeenLastCalledWith({ values: [null] });
    expect(screen.getByText("Enter a valid number.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Check" })).toBeDisabled();

    // 2. Column addition clamps active column when width shrinks.
    rerender(<MepMathsBoard stimulus={{ kind: "column_addition", terms: [100, 100], width: 3 }} onChange={onChange} />);
    rerender(<MepMathsBoard stimulus={{ kind: "column_addition", terms: [1, 2], width: 1 }} onChange={onChange} />);
    await user.click(screen.getByRole("button", { name: "3" }));
    expect(onChange).toHaveBeenLastCalledWith({ digits: [3], carries: [null] });

    // 3. Fact family clamps selected row when equation count shrinks from 4 to 2.
    rerender(<MepMathsBoard stimulus={{ kind: "fact_family", numbers: [3, 4, 7] }} onChange={onChange} />);
    await user.click(screen.getByRole("button", { name: "Fact 4, left, blank" }));
    rerender(<MepMathsBoard stimulus={{ kind: "fact_family", numbers: [5, 5, 10] }} onChange={onChange} />);
    await user.click(screen.getAllByRole("button", { name: "Use five" })[0]!);
    expect(onChange).toHaveBeenLastCalledWith({
      equations: [
        { left: null, op: null, right: null, result: null },
        { left: 5, op: null, right: null, result: null },
      ],
    });

    // 4. Registry override runs before built-in defaultResponse; prototype properties fall back.
    rerender(
      <ExerciseBoard
        stimulus={{ kind: "number_sequence", prompt: "Custom sequence" }}
        registry={{
          number_sequence: ({ stimulus }) => <div>{`Override: ${String(stimulus.prompt)}`}</div>,
        }}
      />,
    );
    expect(screen.getByText("Override: Custom sequence")).toBeInTheDocument();

    rerender(<ExerciseBoard stimulus={{ kind: "__proto__" }} registry={{}} />);
    expect(screen.getByText("Unsupported exercise")).toBeInTheDocument();
    rerender(<ExerciseBoard stimulus={{ kind: "toString" }} registry={{}} />);
    expect(screen.getByText("Unsupported exercise")).toBeInTheDocument();
  });
});
