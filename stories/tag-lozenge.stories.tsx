import type { Meta, StoryObj } from "@storybook/react-vite";
import { TAG_SLOTS, TagLozenge } from "../src";

const meta = {
  title: "Status and figures/TagLozenge",
  component: TagLozenge,
  args: { name: "Christmas", slot: 2, type: "Occasion" },
} satisfies Meta<typeof TagLozenge>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Single: Story = {};

/** The colour belongs to the type: one value in each of the eight slots. */
export const EverySlot: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      {Array.from({ length: TAG_SLOTS }, (_, i) => (
        <TagLozenge key={i} slot={i} name={`Type ${i + 1}`} />
      ))}
    </div>
  ),
};

/** An item can carry several values of one type, and values of other types; with `to` each is a link to its page. */
export const OnAnItem: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      <TagLozenge slot={0} type="Franchise" name="Paw Patrol" to="/tags/franchise/paw-patrol" />
      <TagLozenge slot={1} type="Occasion" name="Christmas" to="/tags/occasion/christmas" />
      <TagLozenge slot={1} type="Occasion" name="Winter" to="/tags/occasion/winter" />
      <TagLozenge slot={4} type="Audience" name="Age 3 to 5" />
    </div>
  ),
};

/** A long value is cut with an ellipsis inside a narrow box rather than breaking the row. */
export const LongValue: Story = {
  render: () => (
    <div className="w-40">
      <TagLozenge slot={5} name="A very long free-form tag value that does not fit" />
    </div>
  ),
};
