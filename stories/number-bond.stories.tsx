import type { Meta, StoryObj } from "@storybook/react-vite";
import { NumberBond } from "../src";

// A number bond: the whole above, its two parts below. A `null` part is the box a child fills in.

const meta = {
  title: "Data/NumberBond",
  component: NumberBond,
  parameters: { layout: "padded" },
  args: { whole: 7, parts: [3, 4], className: "w-64" },
} satisfies Meta<typeof NumberBond>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Seven is three and four: the bond with both parts shown. */
export const Complete: Story = {};

/** Seven with three: the missing part is the box to fill in. */
export const MissingPart: Story = { args: { parts: [3, null] } };

/** A bond to ten, with the other part hidden, for the bond round. */
export const BondToTen: Story = { args: { whole: 10, parts: [null, 6], className: "w-64" } };

/** Find the whole: both parts shown, the whole is the box. */
export const HiddenWhole: Story = { args: { whole: null, parts: [3, 4] } };
