import * as React from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { NumberSequence } from "../src";

// Arithmetic counting sequence for whole numbers and exact tenths (`number-sequence` family).

const meta = { title: "Data/NumberSequence", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Interactive sequence with missing middle and end terms. */
export const Interactive: Story = {
  render: function InteractiveSequence() {
    const [active, setActive] = React.useState<number>(2);
    return (
      <NumberSequence terms={[4, 6, null, 10, null]} values={{ 4: 12 }} active={active} onSelectTerm={setActive} />
    );
  },
};

/** Worked example using exact tenths strings without floating-point drift. */
export const TenthsWorked: Story = {
  render: () => (
    <NumberSequence
      terms={["1.2", "1.4", null, "1.8", null]}
      values={{ 2: "1.6", 4: "2.0" }}
      statuses={{ 2: "correct", 4: "correct" }}
      useTenths
    />
  ),
};

/** Feedback state showing correct and wrong terms while counting backwards. */
export const CheckedFeedback: Story = {
  render: () => (
    <NumberSequence terms={[20, null, 10, null, 0]} values={{ 1: 15, 3: 6 }} statuses={{ 1: "correct", 3: "wrong" }} />
  ),
};

/** Disabled interactive sequence for locked or review states. */
export const Disabled: Story = {
  render: () => <NumberSequence terms={[3, 6, null, 12, null]} values={{ 2: 9 }} disabled onSelectTerm={() => {}} />,
};
