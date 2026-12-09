import type { Meta, StoryObj } from "@storybook/react-vite";
import { Apple, Cat, Star } from "lucide-react";
import { PictureGroup, PictureRow, PictureRows, groupBox } from "../src";

// Groups of pictures as a tile and as a row (Flashtap's More or fewer, Same number and What comes next rounds).
// Icons rather than emoji, so the screenshots need no emoji font.

const apple = () => <Apple aria-hidden className="text-danger" strokeWidth={1.5} />;
const cat = () => <Cat aria-hidden strokeWidth={1.5} />;
const star = () => <Star aria-hidden className="text-primary" strokeWidth={1.5} />;

const meta = {
  title: "Data/PictureGroup",
  component: PictureGroup,
  parameters: { layout: "padded" },
  args: { count: 7, renderThing: apple, className: "w-56" },
} satisfies Meta<typeof PictureGroup>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Seven things in a tight block, the short row centred. */
export const Bunched: Story = {};

/** The same seven with room between them: a different thing to count. */
export const Spread: Story = { args: { spread: "spread" } };

/** Groups being compared share a box, so a group of three and a group of nine have things of the same size. */
export const SharedScale: Story = {
  render: () => {
    const box = groupBox([3, 9]);
    return (
      <div className="flex items-end gap-6">
        <PictureGroup count={3} box={box} renderThing={apple} className="w-40" />
        <PictureGroup count={9} box={box} renderThing={apple} className="w-40" />
      </div>
    );
  },
};

/** A row with a gap after the fifth: five and three. */
export const RowWithGap: Story = {
  render: () => <PictureRow count={8} gaps={[5]} renderThing={star} />,
};

/** A repeating pattern, cat and apple, with the last picture hidden. */
export const PatternWithSlot: Story = {
  render: () => <PictureRow count={7} slot={6} renderThing={(i) => (i % 2 ? apple() : cat())} />,
};

/** More, fewer or the same: each kind in its own row, lined up at the left to match one to one. */
export const Rows: Story = {
  render: () => (
    <PictureRows
      label="Are there more apples or more cats?"
      rows={[
        { count: 5, renderThing: apple, label: "Apples" },
        { count: 3, renderThing: cat, label: "Cats" },
      ]}
    />
  ),
};
