import * as React from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { ExerciseBoard, MepMathsBoard, type BarModelResponse, type ComparisonSignsResponse } from "../src";

// Unified typed dispatcher mapping all nine `strata_python.maths` stimulus payloads plus custom registry / fallback.

const meta = { title: "Data/ExerciseBoard", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Bar model dispatched from a `bar_model` stimulus payload with live input and Check button. */
export const BarModelInteractive: Story = {
  render: function BarModelDemo() {
    const [val, setVal] = React.useState<BarModelResponse>({ value: 3 });
    return (
      <MepMathsBoard
        stimulus={{ kind: "bar_model", whole: 10, parts: [7, null], equation: true }}
        value={val}
        onChange={setVal}
        onSubmit={() => undefined}
      />
    );
  },
};

/** Multi-term column addition with carries and digit pad. */
export const ColumnAdditionInteractive: Story = {
  render: () => (
    <MepMathsBoard
      stimulus={{ kind: "column_addition", terms: [34, 28, 19], width: 2, check_carries: true }}
      defaultValue={{ digits: [8, null], carries: [2, null] }}
      onSubmit={() => undefined}
    />
  ),
};

/** Comparison signs board displaying checked verdict feedback. */
export const ComparisonSignsChecked: Story = {
  render: () => (
    <MepMathsBoard
      stimulus={{ kind: "comparison_signs", values: [-4, 0, 7] }}
      defaultValue={{ signs: ["<", ">"] } satisfies ComparisonSignsResponse}
      verdict={{
        correct: false,
        score: 0.5,
        reason: "reversed_sign",
        item_statuses: ["correct", "wrong"],
        feedback: "Check the sign between 0 and 7.",
      }}
      onSubmit={() => undefined}
    />
  ),
};

/** Fact family builder with partial rows and per-row feedback messages. */
export const FactFamilyChecked: Story = {
  render: () => (
    <MepMathsBoard
      stimulus={{ kind: "fact_family", numbers: [3, 4, 7], expected_count: 4 }}
      defaultValue={{
        equations: [
          { left: 3, op: "+", right: 4, result: 7 },
          { left: 3, op: "+", right: 4, result: 7 },
          { left: 7, op: "-", right: 4, result: 3 },
          { left: null, op: null, right: null, result: null },
        ],
      }}
      verdict={{
        correct: false,
        score: 0.5,
        reason: "duplicate_equation",
        item_statuses: ["correct", "wrong", "correct", undefined],
        item_messages: [undefined, "Duplicate fact", undefined, undefined],
      }}
      onSubmit={() => undefined}
    />
  ),
};

/** Fraction shading grid across two arrangements with duplicate-arrangement feedback. */
export const FractionShadingChecked: Story = {
  render: () => (
    <MepMathsBoard
      stimulus={{ kind: "fraction_shading", cells: 8, numerator: 1, denominator: 2, arrangements: 2 }}
      defaultValue={{
        selections: [
          [0, 1, 2, 3],
          [0, 1, 2, 3],
        ],
      }}
      verdict={{
        correct: false,
        score: 0.5,
        reason: "duplicate_arrangement",
        item_statuses: ["correct", "wrong"],
        item_messages: [undefined, "Pick a different arrangement"],
      }}
      onSubmit={() => undefined}
    />
  ),
};

/** Single-unknown equation board with wrong-answer verdict. */
export const MissingEquationWrong: Story = {
  render: () => (
    <MepMathsBoard
      stimulus={{ kind: "missing_equation", left: null, op: "*", right: 6, result: 42 }}
      defaultValue={{ value: 8 }}
      verdict={{ correct: false, score: 0, reason: "off_by_one" }}
      onSubmit={() => undefined}
    />
  ),
};

/** Number pyramid dispatched from `number_pyramid` stimulus payload. */
export const NumberPyramidInteractive: Story = {
  render: () => (
    <MepMathsBoard
      stimulus={{
        kind: "number_pyramid",
        rows: [[15], [null, 8], [3, null, 4]],
        hidden: [
          [1, 0],
          [2, 1],
        ],
      }}
      defaultValue={{ values: [7, null] }}
      onSubmit={() => undefined}
    />
  ),
};

/** Exact tenths sequence preserving string values without float drift. */
export const NumberSequenceTenths: Story = {
  render: () => (
    <MepMathsBoard
      stimulus={{
        kind: "number_sequence",
        terms: ["0.5", null, "1.5", null, "2.5"],
        hidden_indices: [1, 3],
        use_tenths: true,
      }}
      defaultValue={{ values: ["1.0", "2.0"] }}
      verdict={{ correct: true, score: 1, item_statuses: ["correct", "correct"] }}
    />
  ),
};

/** Operation chain with hidden starting and final nodes. */
export const OperationChainInteractive: Story = {
  render: () => (
    <MepMathsBoard
      stimulus={{
        kind: "operation_chain",
        nodes: [null, 12, 18, null],
        operations: [
          ["*", 3],
          ["+", 6],
          ["/", 2],
        ],
        hidden_indices: [0, 3],
      }}
      defaultValue={{ values: [4, null] }}
      onSubmit={() => undefined}
    />
  ),
};

/** Custom board registry entry alongside the default fallback for an unregistered stimulus kind. */
export const CustomRegistryAndFallback: Story = {
  render: () => (
    <div className="grid gap-6">
      <ExerciseBoard
        stimulus={{ kind: "custom_note_card", prompt: "Name this note" }}
        registry={{
          custom_note_card: ({ stimulus }) => (
            <div className="rounded-surface border border-border bg-card p-4 type-body text-foreground">
              {`Custom board: ${String(stimulus.prompt)}`}
            </div>
          ),
        }}
      />
      <ExerciseBoard stimulus={{ kind: "future_widget" }} />
    </div>
  ),
};

/** A picture-question kind dispatched by `stimulus.kind`: the board brings its own Check button. */
export const DispatchedPartWhole: Story = {
  render: () => (
    <ExerciseBoard
      stimulus={{ kind: "part_whole", mode: "bridge", instruction: "Split the jump.", start: 8, change: 9 }}
      onSubmit={() => undefined}
    />
  ),
};

/** A verdict nobody has decided yet (`review`) is locked and said neutrally, never as wrong. */
export const UnjudgedAnswer: Story = {
  render: () => (
    <ExerciseBoard
      stimulus={{ kind: "part_whole", mode: "bridge", instruction: "Split the jump.", start: 8, change: 9 }}
      value={{ rows: [[5, 4]] }}
      verdict={{ correct: false, score: 0, reason: "review" }}
      onSubmit={() => undefined}
    />
  ),
};
