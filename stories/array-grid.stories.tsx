import type { Meta, StoryObj } from "@storybook/react-vite";
import * as React from "react";
import { ArrayGrid } from "../src";

// Rows by columns of dots: multiplication as a rectangle, turned to show it is commutative.

const meta = {
  title: "Data/ArrayGrid",
  component: ArrayGrid,
  parameters: { layout: "padded" },
  args: { rows: 3, columns: 4, className: "w-56" },
} satisfies Meta<typeof ArrayGrid>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Three rows of four, twelve in all. */
export const Default: Story = {};

/** The same twelve turned on its side: four rows of three. */
export const Turned: Story = { args: { rotated: true } };

/** Fives gapped, so a ten by five reads as fives. */
export const Fives: Story = { args: { rows: 5, columns: 10, fives: true, className: "w-80" } };

/** With the turn control; press it. */
export const WithTurnControl: Story = {
  tags: ["no-visual"],
  render: (args) => {
    const [rotated, setRotated] = React.useState(false);
    return <ArrayGrid {...args} rotated={rotated} onRotate={() => setRotated((r) => !r)} />;
  },
};
