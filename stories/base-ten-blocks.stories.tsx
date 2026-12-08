import type { Meta, StoryObj } from "@storybook/react-vite";
import { BaseTenBlocks } from "../src";

// Base-ten blocks: a rod for each ten, a square for each one, rods first.

const meta = {
  title: "Data/BaseTenBlocks",
  component: BaseTenBlocks,
  parameters: { layout: "padded" },
  args: { tens: 3, ones: 4, className: "w-80" },
} satisfies Meta<typeof BaseTenBlocks>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Thirty-four: three rods and four squares. */
export const ThirtyFour: Story = {};

/** Nine ones: no rods, the squares in rows of five. */
export const OnesOnly: Story = { args: { tens: 0, ones: 9 } };

/** Ninety-nine: the biggest picture the place-value round uses. */
export const NinetyNine: Story = { args: { tens: 9, ones: 9, className: "w-96" }, tags: ["visual-wide"] };

/** Options side by side, each given the room of ninety-nine: twenty and fifty-six at one scale. */
export const OneScale: Story = {
  render: (args) => (
    <div className="flex items-end gap-6">
      <BaseTenBlocks {...args} tens={2} ones={0} room={{ tens: 9, ones: 9 }} className="w-40" />
      <BaseTenBlocks {...args} tens={5} ones={6} room={{ tens: 9, ones: 9 }} className="w-40" />
    </div>
  ),
};
