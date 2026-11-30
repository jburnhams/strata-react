import type { Meta, StoryObj } from "@storybook/react-vite";
import { JsonView } from "../src";

// Any JSON value as a tree (issue #442): the fallback an eval page reaches for when a model's
// structured answer has no readable view. Two levels open at first; strings wrap.

const meta = {
  title: "Data/JsonView",
  component: JsonView,
  parameters: { layout: "padded" },
  args: { label: "Model output" },
} satisfies Meta<typeof JsonView>;
export default meta;
type Story = StoryObj<typeof meta>;

const answer = {
  reply: "Thanks, Thursday works. I'll bring the glaze samples\nand the firing log from last week.",
  confidence: 0.82,
  tokens: 412,
  final: true,
  reviewer: null,
  tags: ["kiln", "glaze", "schedule"],
  tells: [
    { rule: "Signs off with a dash, never a name", cited: 4 },
    { rule: "No exclamation marks in replies to colleagues", cited: 3 },
  ],
  empty: {},
};

export const Answer: Story = { args: { value: answer } };
export const AllClosed: Story = { args: { value: answer, openDepth: 0 } };
// Tall enough not to scroll, so the shot shows every row.
export const AllOpen: Story = { args: { value: answer, openDepth: Infinity, height: "48rem" } };
export const Scalar: Story = { args: { value: "A plain string answer" } };
