import * as React from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { ComparisonSigns, type ComparisonSign } from "../src";

// Adjacent-number comparison board with `<`, `=` and `>` sign pickers (`comparison-signs` family).

const meta = { title: "Data/ComparisonSigns", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Interactive signed 4-number chain with React Aria ToggleButtonGroups. */
export const Interactive: Story = {
  render: function InteractiveSigns() {
    const [signs, setSigns] = React.useState<(ComparisonSign | null)[]>(["<", null, ">"]);
    return <ComparisonSigns values={[-5, 2, 2, -8]} signs={signs} activeGap={1} onChange={setSigns} />;
  },
};

/** Read-only worked example showing an equality comparison. */
export const WorkedExample: Story = {
  render: () => <ComparisonSigns values={[9, 9]} signs={["="]} statuses={["correct"]} />,
};

/** Feedback state with one correct and one reversed comparison sign. */
export const CheckedFeedback: Story = {
  render: () => (
    <ComparisonSigns values={[4, 11, 11]} signs={["<", "<"]} statuses={["correct", "wrong"]} onChange={() => {}} />
  ),
};

/** Disabled interactive comparison controls for locked or review states. */
export const Disabled: Story = {
  render: () => <ComparisonSigns values={[3, 8, 5]} signs={["<", null]} disabled onChange={() => {}} />,
};
