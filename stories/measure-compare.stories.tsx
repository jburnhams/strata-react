import type { Meta, StoryObj } from "@storybook/react-vite";
import { MeasureCompareBoard } from "../src/components/measure-compare";
import { measure } from "./fixtures/picture-questions";

// Stimuli as the Python generator emits them.

const meta = { title: "Data/MeasureCompare", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** order, empty. */
export const Order: Story = {
  render: () => <MeasureCompareBoard stimulus={measure.order!} onSubmit={() => undefined} />,
};

/** measure, empty. */
export const Measure: Story = {
  tags: ["visual-phone"],
  render: () => <MeasureCompareBoard stimulus={measure.measure!} onSubmit={() => undefined} />,
};

/** locate, empty. */
export const Locate: Story = {
  render: () => <MeasureCompareBoard stimulus={measure.locate!} onSubmit={() => undefined} />,
};

/** cuts, empty. */
export const Cuts: Story = {
  render: () => <MeasureCompareBoard stimulus={measure.cuts!} onSubmit={() => undefined} />,
};

/** strip, empty. */
export const Strip: Story = {
  render: () => <MeasureCompareBoard stimulus={measure.strip!} onSubmit={() => undefined} />,
};

/** match tool, empty. */
export const MatchTool: Story = {
  render: () => <MeasureCompareBoard stimulus={measure.match_tool!} onSubmit={() => undefined} />,
};

/** level, empty. */
export const Level: Story = {
  render: () => <MeasureCompareBoard stimulus={measure.level!} onSubmit={() => undefined} />,
};

/** steps, empty. */
export const Steps: Story = {
  render: () => <MeasureCompareBoard stimulus={measure.steps!} onSubmit={() => undefined} />,
};

/** rank, empty. */
export const Rank: Story = {
  render: () => <MeasureCompareBoard stimulus={measure.rank!} onSubmit={() => undefined} />,
};

/** paths, empty. */
export const Paths: Story = {
  render: () => <MeasureCompareBoard stimulus={measure.paths!} onSubmit={() => undefined} />,
};

/** jugs, empty. */
export const Jugs: Story = {
  render: () => <MeasureCompareBoard stimulus={measure.jugs!} onSubmit={() => undefined} />,
};

/** A board filled. */
export const Filled: Story = {
  render: () => (
    <MeasureCompareBoard
      stimulus={measure.order!}
      value={{ rank: { i2: 1, i1: 2, i3: 3 } }}
      onSubmit={() => undefined}
    />
  ),
};

/** A board marked right. */
export const Correct: Story = {
  render: () => (
    <MeasureCompareBoard
      stimulus={measure.order!}
      value={{ rank: { i2: 1, i1: 2, i3: 3 } }}
      onSubmit={() => undefined}
      verdict={{ correct: true, score: 1 }}
    />
  ),
};

/** A board marked wrong. */
export const Wrong: Story = {
  render: () => (
    <MeasureCompareBoard
      stimulus={measure.order!}
      value={{ rank: { i2: 1, i1: 2, i3: 3 } }}
      onSubmit={() => undefined}
      verdict={{ correct: false, score: 0, feedback: "Count them again." }}
    />
  ),
};

/** A board read only. */
export const ReadOnly: Story = {
  render: () => (
    <MeasureCompareBoard
      stimulus={measure.order!}
      value={{ rank: { i2: 1, i1: 2, i3: 3 } }}
      onSubmit={() => undefined}
      disabled
    />
  ),
};
