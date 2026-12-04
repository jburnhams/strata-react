import type { Meta, StoryObj } from "@storybook/react-vite";
import { Rekenrek } from "../src";

// A rekenrek: beads slide along the top rod from the left and then the bottom rod, with a gap after each five.

const meta = {
  title: "Data/Rekenrek",
  component: Rekenrek,
  parameters: { layout: "padded" },
  args: { count: 7, className: "w-96" },
} satisfies Meta<typeof Rekenrek>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Seven beads: a full group of five on the top rod and two more beside it. */
export const Seven: Story = {};

/** No beads: the rack as it starts, so a child sees the rods are there to slide along. */
export const Empty: Story = { args: { count: 0 } };

/** Ten beads: the top rod full, the bottom rod still empty. */
export const TopRodFull: Story = { args: { count: 10 } };

/** Thirteen beads: the top rod full and three slid along the bottom rod. */
export const IntoBottomRod: Story = { args: { count: 13 } };

/** Every count from none to twenty, on a grid, so the order of the beads can be checked by eye. */
export const Counts: Story = {
  render: (args) => (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
      {Array.from({ length: 21 }, (_, count) => (
        <Rekenrek key={count} {...args} count={count} className="w-full" />
      ))}
    </div>
  ),
  args: { count: 0 },
  tags: ["visual-wide"],
};
