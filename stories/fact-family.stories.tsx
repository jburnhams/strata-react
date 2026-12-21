import * as React from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { FactFamily, type FactFamilyEquation, type FactFamilyOp, type FactFamilySlot } from "../src";

// Addition/subtraction fact-family board over three related numbers (`fact-family` family).

const meta = { title: "Data/FactFamily", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Interactive builder with clickable family number chips and inline `+`/`−` toggles. */
export const Interactive: Story = {
  render: function InteractiveFamily() {
    const [equations, setEquations] = React.useState<FactFamilyEquation[]>([
      { left: 3, op: "+", right: 4, result: 7 },
      { left: 4, op: "+", right: null, result: null },
      { left: 7, op: "-", right: 3, result: 4 },
      { left: null, op: null, right: null, result: null },
    ]);
    const [active, setActive] = React.useState<[number, FactFamilySlot]>([1, "right"]);

    const handlePick = (value: number) => {
      const [row, slot] = active;
      if (slot === "op") return;
      setEquations((prev) => prev.map((eq, i) => (i === row ? { ...eq, [slot]: value } : eq)));
    };
    const handleOp = (row: number, op: FactFamilyOp) => {
      setEquations((prev) => prev.map((eq, i) => (i === row ? { ...eq, op } : eq)));
    };

    return (
      <FactFamily
        numbers={[3, 4, 7]}
        equations={equations}
        active={active}
        onSelectSlot={(row, slot) => setActive([row, slot])}
        onOpChange={handleOp}
        onPickNumber={handlePick}
      />
    );
  },
};

/** Read-only worked example for a double (2 distinct facts). */
export const DoublesWorked: Story = {
  render: () => (
    <FactFamily
      numbers={[5, 5, 10]}
      equations={[
        { left: 5, op: "+", right: 5, result: 10 },
        { left: 10, op: "-", right: 5, result: 5 },
      ]}
      statuses={["correct", "correct"]}
    />
  ),
};

/** Feedback state highlighting correct, duplicate, and false equations with row messages. */
export const CheckedFeedback: Story = {
  render: () => (
    <FactFamily
      numbers={[3, 5, 8]}
      equations={[
        { left: 3, op: "+", right: 5, result: 8 },
        { left: 3, op: "+", right: 5, result: 8 },
        { left: 3, op: "-", right: 8, result: 5 },
        { left: 8, op: "-", right: 5, result: 3 },
      ]}
      statuses={["correct", "wrong", "wrong", "correct"]}
      messages={[undefined, "Duplicate fact", "Check the subtraction order", undefined]}
    />
  ),
};

/** Disabled interactive board for locked or review states. */
export const Disabled: Story = {
  render: () => (
    <FactFamily
      numbers={[2, 6, 8]}
      equations={[{ left: 2, op: "+", right: 6, result: 8 }]}
      disabled
      onSelectSlot={() => {}}
      onOpChange={() => {}}
      onPickNumber={() => {}}
    />
  ),
};
