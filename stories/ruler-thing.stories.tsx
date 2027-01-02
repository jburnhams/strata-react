import type { Meta, StoryObj } from "@storybook/react-vite";
import { Ruler } from "../src";

// Something laid along a ruler: how long is it?

const meta = {
  title: "Data/RulerThing",
  component: Ruler,
  parameters: { layout: "padded" },
  args: { length: 10, divisions: 1, label: "A ribbon on a ruler", className: "max-w-xl", thing: { length: 6 } },
} satisfies Meta<typeof Ruler>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Ribbon: Story = {};
/** A pencil that starts past nought, with every millimetre marked. */
export const PencilFromTwo: Story = {
  args: { divisions: 10, label: "A pencil on a ruler", thing: { length: 7, start: 2, look: "pencil" } },
};
