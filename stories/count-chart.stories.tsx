import type { Meta, StoryObj } from "@storybook/react-vite";
import { BlockDiagram, CountTable } from "../src";

// A block diagram and a simple table to read: the charts beside the pictogram in Year 2.

const meta = { title: "Data/CountChart", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const PETS = [
  { label: "Cats", value: 4 },
  { label: "Dogs", value: 6 },
  { label: "Fish", value: 2 },
];

export const Blocks: Story = { render: () => <BlockDiagram rows={PETS} className="max-w-sm" /> };
/** Nobody chose one of them, a long name, and no numbers up the side: the blocks are to be counted. */
export const BlocksToCount: Story = {
  render: () => <BlockDiagram rows={[...PETS, { label: "Guinea pigs", value: 0 }]} axis={false} className="max-w-sm" />,
};
export const Table: Story = {
  render: () => <CountTable headings={["Pet", "How many"]} rows={PETS} className="max-w-xs" />,
};
