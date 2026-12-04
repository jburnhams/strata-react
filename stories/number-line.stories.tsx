import type { Meta, StoryObj } from "@storybook/react-vite";
import { NumberLine } from "../src";

// A number line: a tick for each whole number, numbered, with marks where a child is to see a number.

const meta = {
  title: "Data/NumberLine",
  component: NumberLine,
  parameters: { layout: "padded" },
  args: { min: 0, max: 10, className: "w-full max-w-xl" },
} satisfies Meta<typeof NumberLine>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Zero to ten with every number under its tick, and nothing marked. */
export const Plain: Story = {};

/** A mark on seven, with its word above it: the answer the round asks for is given by the picture. */
export const WithMark: Story = { args: { marks: [{ value: 7, label: "seven" }] } };

/** Two marks with their distance, for a "how far" question. */
export const TwoMarks: Story = {
  args: {
    marks: [
      { value: 3, label: "three" },
      { value: 8, label: "eight" },
    ],
  },
};

/** Zero to a hundred: every tenth tick is numbered, so a line of tens still reads. */
export const ToOneHundred: Story = { args: { min: 0, max: 100, marks: [{ value: 40 }] }, tags: ["visual-wide"] };

/** Above zero: a line that starts at five, with numbers only where the round asks. */
export const FromFive: Story = { args: { min: 5, max: 15, labelEvery: 5, marks: [{ value: 12 }] } };
