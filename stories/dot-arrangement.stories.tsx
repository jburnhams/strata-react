import type { Meta, StoryObj } from "@storybook/react-vite";
import { DotArrangement } from "../src";
import { DOT_LAYOUTS } from "./fixtures/dot-layouts";

// Dots drawn where the server put them: a line, an array, a circle and a scatter of the same seven dots. The layout is
// the difficulty; the count is the same.

const meta = {
  title: "Data/DotArrangement",
  component: DotArrangement,
  parameters: { layout: "padded" },
  args: { dots: DOT_LAYOUTS.array, className: "w-48" },
} satisfies Meta<typeof DotArrangement>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Seven dots in a row. */
export const Line: Story = { args: { dots: DOT_LAYOUTS.line } };

/** Seven dots in an array: three, three, then one. */
export const Array: Story = {};

/** Seven dots round a circle, counted from the top. */
export const Circle: Story = { args: { dots: DOT_LAYOUTS.circle } };

/** Seven dots scattered: the hardest to count at a glance. */
export const Scattered: Story = { args: { dots: DOT_LAYOUTS.scattered } };

/** The four arrangements side by side, for a comparison. */
export const Gallery: Story = {
  render: (args) => (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
      {(["line", "array", "circle", "scattered"] as const).map((kind) => (
        <DotArrangement key={kind} {...args} dots={DOT_LAYOUTS[kind]} className="w-full" />
      ))}
    </div>
  ),
  tags: ["visual-wide"],
};
