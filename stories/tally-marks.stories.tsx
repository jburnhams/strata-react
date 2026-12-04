import type { Meta, StoryObj } from "@storybook/react-vite";
import { TallyMarks } from "../src";

// Tally marks: four uprights and a crossing stroke per gate of five.

const meta = {
  title: "Data/TallyMarks",
  component: TallyMarks,
  parameters: { layout: "padded" },
  args: { count: 7, className: "w-96" },
} satisfies Meta<typeof TallyMarks>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Seven: one full gate and two strokes. */
export const Seven: Story = {};

/** Five: a single full gate, the picture of five at a glance. */
export const Five: Story = { args: { count: 5 } };

/** Twenty-six: wraps to a second row after five gates. */
export const TwentySix: Story = { args: { count: 26 } };
