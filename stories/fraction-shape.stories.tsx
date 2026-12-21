import * as React from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { FRACTION_OUTLINES, FractionShape } from "../src";

// A shape cut into parts with some shaded: halves and quarters drawn the usual ways, and a shape cut in two that is not
// cut in halves.

const meta = {
  title: "Data/FractionShape",
  component: FractionShape,
  parameters: { layout: "padded" },
  args: { shape: "circle", parts: 2, shaded: 1, className: "w-40" },
} satisfies Meta<typeof FractionShape>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A half of a circle. */
export const Half: Story = {};

/** Three quarters of a square, cut in a grid. */
export const ThreeQuarters: Story = { args: { shape: "square", parts: 4, shaded: 3, cut: "grid" } };

/** A rectangle cut in two parts that are not halves: the picture a first fraction is most often mistaken on. */
export const Unequal: Story = { args: { shape: "rectangle", parts: 2, shaded: 1, cut: "unequal" } };

/** Which parts are shaded can be chosen, not only the first ones. */
export const ChosenParts: Story = { args: { shape: "circle", parts: 8, shaded: [0, 2, 4, 6] } };

/** Every shape, cut in halves and in quarters each way. */
export const Gallery: Story = {
  render: (args) => (
    <div className="grid gap-4">
      {FRACTION_OUTLINES.map((shape) => (
        <div key={shape} className="flex flex-wrap gap-4">
          {(["strips", "rows", "grid", "diagonal", "unequal"] as const).flatMap((cut) =>
            [2, 4].map((parts) => (
              <FractionShape
                key={`${cut}-${parts}`}
                {...args}
                shape={shape}
                cut={cut}
                parts={parts}
                shaded={1}
                className="w-20"
              />
            )),
          )}
        </div>
      ))}
    </div>
  ),
  parameters: { layout: "padded" },
  tags: ["visual-wide"],
};

/** Interactive circle where each quarter toggles on click or keyboard activation. */
export const Interactive: Story = {
  render: function InteractiveFraction() {
    const [shaded, setShaded] = React.useState<number[]>([0]);
    const toggle = (index: number) =>
      setShaded((prev) => (prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index].sort()));
    return <FractionShape shape="circle" parts={4} shaded={shaded} onTogglePart={toggle} className="w-40" />;
  },
};

/** Feedback states outlining correct and wrong shaded shapes. */
export const Feedback: Story = {
  render: () => (
    <div className="flex flex-wrap gap-6">
      <FractionShape shape="square" parts={4} shaded={[0, 1]} cut="grid" status="correct" className="w-32" />
      <FractionShape shape="square" parts={4} shaded={[0]} cut="grid" status="wrong" className="w-32" />
    </div>
  ),
};
