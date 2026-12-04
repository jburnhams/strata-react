import type { Meta, StoryObj } from "@storybook/react-vite";
import { TenFrame } from "../src";

// A ten frame: dots put in the top row left to right and then the bottom row, so a number reads as five and some more.

const meta = {
  title: "Data/TenFrame",
  component: TenFrame,
  parameters: { layout: "padded" },
  args: { count: 7, className: "w-56" },
} satisfies Meta<typeof TenFrame>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Seven dots: a full top row and two in the bottom row, the picture of five and two. */
export const Seven: Story = {};

/** No dots: the empty frame, drawn so a child can see the cells are there to fill. */
export const Empty: Story = { args: { count: 0 } };

/** A full frame: ten, the bond of ten made of two full rows. */
export const Full: Story = { args: { count: 10 } };

/** Thirteen dots on two frames: a number to twenty is more of the same picture. */
export const TwoFrames: Story = { args: { count: 13, className: "w-96" } };

/** Every count on one frame, from none to ten. */
export const Counts: Story = {
  render: (args) => (
    <div className="grid grid-cols-3 gap-4 sm:grid-cols-6">
      {Array.from({ length: 11 }, (_, count) => (
        <TenFrame key={count} {...args} count={count} className="w-full" />
      ))}
    </div>
  ),
  tags: ["visual-wide"],
};
