import type { Meta, StoryObj } from "@storybook/react-vite";
import { EqualGroups } from "../src";

// Equal groups: the same number of dots in each outline, so "groups of" is the picture.

const meta = {
  title: "Data/EqualGroups",
  component: EqualGroups,
  parameters: { layout: "padded" },
  args: { groups: 3, perGroup: 4, className: "w-96" },
} satisfies Meta<typeof EqualGroups>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Three groups of four. */
export const ThreeOfFour: Story = {};

/** Four groups of three: the same twelve dots grouped the other way. */
export const FourOfThree: Story = { args: { groups: 4, perGroup: 3 } };

/** Six groups of five, wrapping after five groups. */
export const SixOfFive: Story = { args: { groups: 6, perGroup: 5 }, tags: ["visual-wide"] };
