import * as React from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { NumberPyramid } from "../src";

// A brick number pyramid where each brick is the sum of the two directly beneath it.

const meta = { title: "Data/NumberPyramid", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Three-row pyramid with the base visible and upper bricks blank. */
export const UpperBlank: Story = {
  render: () => <NumberPyramid rows={[[null], [null, null], [2, 3, 4]]} active={[1, 0]} />,
};

/** Mixed missing bricks requiring both forward addition and inverse subtraction. */
export const MixedMissing: Story = {
  render: () => <NumberPyramid rows={[[15], [null, 8], [3, null, 4]]} values={{ "1,0": 7 }} active={[2, 1]} />,
};

/** Completed four-row pyramid showing correct and wrong feedback states. */
export const CheckedFeedback: Story = {
  render: () => (
    <NumberPyramid
      rows={[[null], [null, null], [null, 6, null], [1, 2, 4, 3]]}
      values={{ "0,0": 18, "1,0": 9, "1,1": 12, "2,0": 3, "2,2": 7 }}
      statuses={{ "0,0": "wrong", "1,0": "correct", "1,1": "wrong", "2,0": "correct", "2,2": "correct" }}
    />
  ),
};

/** Interactive selection across hidden bricks. */
export const Interactive: Story = {
  render: function InteractivePyramid() {
    const [active, setActive] = React.useState<[number, number]>([1, 0]);
    return (
      <NumberPyramid
        rows={[[null], [null, 7], [2, 3, null]]}
        values={{ "0,0": 12 }}
        active={active}
        onSelectCell={(row, col) => setActive([row, col])}
      />
    );
  },
};
