import type { Meta, StoryObj } from "@storybook/react-vite";
import { ComparisonCountBoard } from "../src/components/comparison-count";
import { comparison } from "./fixtures/picture-questions";

// Stimuli as the Python generator emits them.

const meta = { title: "Data/ComparisonCount", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** count, empty. */
export const Count: Story = {
  render: () => <ComparisonCountBoard stimulus={comparison.count!} onSubmit={() => undefined} />,
};

/** total, empty. */
export const Total: Story = {
  render: () => <ComparisonCountBoard stimulus={comparison.total!} onSubmit={() => undefined} />,
};

/** compare, empty. */
export const Compare: Story = {
  tags: ["visual-phone"],
  render: () => <ComparisonCountBoard stimulus={comparison.compare!} onSubmit={() => undefined} />,
};

/** extreme, empty. */
export const Extreme: Story = {
  render: () => <ComparisonCountBoard stimulus={comparison.extreme!} onSubmit={() => undefined} />,
};

/** relative, empty. */
export const Relative: Story = {
  render: () => <ComparisonCountBoard stimulus={comparison.relative!} onSubmit={() => undefined} />,
};

/** possible, empty. */
export const Possible: Story = {
  render: () => <ComparisonCountBoard stimulus={comparison.possible!} onSubmit={() => undefined} />,
};

/** signs, empty. */
export const Signs: Story = {
  render: () => <ComparisonCountBoard stimulus={comparison.signs!} onSubmit={() => undefined} />,
};

/** make, empty. */
export const Make: Story = {
  render: () => <ComparisonCountBoard stimulus={comparison.make!} onSubmit={() => undefined} />,
};

/** match, empty. */
export const Match: Story = {
  render: () => <ComparisonCountBoard stimulus={comparison.match!} onSubmit={() => undefined} />,
};

/** lengths, empty. */
export const Lengths: Story = {
  render: () => <ComparisonCountBoard stimulus={comparison.lengths!} onSubmit={() => undefined} />,
};

/** A board filled. */
export const Filled: Story = {
  render: () => (
    <ComparisonCountBoard
      stimulus={comparison.compare!}
      value={{ side: "a", difference: 2 }}
      onSubmit={() => undefined}
    />
  ),
};

/** A board marked right. */
export const Correct: Story = {
  render: () => (
    <ComparisonCountBoard
      stimulus={comparison.compare!}
      value={{ side: "a", difference: 2 }}
      onSubmit={() => undefined}
      verdict={{ correct: true, score: 1 }}
    />
  ),
};

/** A board marked wrong. */
export const Wrong: Story = {
  render: () => (
    <ComparisonCountBoard
      stimulus={comparison.compare!}
      value={{ side: "a", difference: 2 }}
      onSubmit={() => undefined}
      verdict={{ correct: false, score: 0, feedback: "Count them again." }}
    />
  ),
};

/** A board read only. */
export const ReadOnly: Story = {
  render: () => (
    <ComparisonCountBoard
      stimulus={comparison.compare!}
      value={{ side: "a", difference: 2 }}
      onSubmit={() => undefined}
      disabled
    />
  ),
};
