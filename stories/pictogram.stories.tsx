import type { Meta, StoryObj } from "@storybook/react-vite";
import { Pictogram } from "../src";

// A pictogram: a row of pictures per thing counted, with a key when one picture stands for more than one.

const meta = {
  title: "Data/Pictogram",
  component: Pictogram,
  parameters: { layout: "padded" },
  args: {
    rows: [
      { label: "Cats", value: 6 },
      { label: "Dogs", value: 3 },
      { label: "Fish", value: 5 },
    ],
    className: "w-full max-w-xl",
  },
} satisfies Meta<typeof Pictogram>;
export default meta;
type Story = StoryObj<typeof meta>;

/** One picture for each animal: count the pictures in each row. */
export const OnePerAnimal: Story = {};

/** One picture for two animals: the key says so, and the rows are halved to count. */
export const TwoEach: Story = {
  args: {
    each: 2,
    rows: [
      { label: "Cats", value: 6 },
      { label: "Dogs", value: 4 },
    ],
  },
};
