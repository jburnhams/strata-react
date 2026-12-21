import * as React from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { FractionShading } from "../src";

// Equal-area subdivided fraction shading grid(s) (`fraction-shading` family).

const meta = { title: "Data/FractionShading", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Interactive 12-cell subdivided grid asking for three quarters. */
export const Interactive: Story = {
  render: function InteractiveGrid() {
    const [selections, setSelections] = React.useState<number[][]>([[0, 1, 2, 4, 5]]);
    return (
      <FractionShading cells={12} numerator={3} denominator={4} selections={selections} onChange={setSelections} />
    );
  },
};

/** Read-only worked example for one half on an 8-cell grid. */
export const WorkedExample: Story = {
  render: () => (
    <FractionShading cells={8} numerator={1} denominator={2} selections={[[0, 1, 4, 5]]} statuses={["correct"]} />
  ),
};

/** Three requested arrangements showing correct, duplicate, and wrong-count feedback. */
export const MultipleArrangementsFeedback: Story = {
  render: () => (
    <FractionShading
      cells={6}
      numerator={1}
      denominator={2}
      arrangements={3}
      selections={[
        [0, 1, 2],
        [0, 1, 2],
        [0, 3],
      ]}
      statuses={["correct", "wrong", "wrong"]}
      messages={[undefined, "Duplicate arrangement", "Shade a different number of parts"]}
    />
  ),
  tags: ["visual-wide"],
};

/** Disabled interactive grid for locked or review states. */
export const Disabled: Story = {
  render: () => (
    <FractionShading
      cells={9}
      numerator={2}
      denominator={3}
      selections={[[0, 1, 2, 3, 4, 5]]}
      disabled
      onChange={() => {}}
    />
  ),
};
