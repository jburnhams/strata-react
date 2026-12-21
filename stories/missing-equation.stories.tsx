import * as React from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { MissingEquation } from "../src";

// Single-unknown integer equation board (`missing-equation` family).

const meta = { title: "Data/MissingEquation", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Interactive equation asking for the missing left factor. */
export const Interactive: Story = {
  render: function InteractiveEquation() {
    const [active, setActive] = React.useState(true);
    return (
      <MissingEquation
        left={null}
        op="*"
        right={6}
        result={42}
        active={active}
        onSelectMissing={() => setActive((prev) => !prev)}
      />
    );
  },
};

/** Worked example showing a solved division equation. */
export const WorkedExample: Story = {
  render: () => <MissingEquation left={24} op="/" right={null} result={6} value={4} status="correct" />,
};

/** Feedback state marking a wrong subtraction result. */
export const WrongFeedback: Story = {
  render: () => <MissingEquation left={15} op="-" right={7} result={null} value={9} status="wrong" />,
};

/** Disabled interactive slot for locked or review states. */
export const Disabled: Story = {
  render: () => (
    <MissingEquation left={8} op="+" right={null} result={15} value={7} disabled onSelectMissing={() => {}} />
  ),
};
