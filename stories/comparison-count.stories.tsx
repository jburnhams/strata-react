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

const scattered = [
  ["duck", 150, 150],
  ["tree", 420, 120],
  ["duck", 760, 180],
  ["flower", 260, 380],
  ["duck", 560, 340],
  ["tree", 860, 420],
  ["flower", 120, 560],
  ["tree", 420, 560],
  ["duck", 700, 580],
] as const;

/** Things of several kinds in one picture: finding them is part of the question. Two are marked as counted. */
export const MixedScene: Story = {
  render: () => (
    <ComparisonCountBoard
      stimulus={{
        kind: "comparison_count",
        op: "count",
        scene: [],
        ids: [],
        prompt: "How many ducks are there?",
        instruction: "",
        dimension: "count",
        difference: true,
        signs: [],
        mark: true,
        picture: {
          viewBox: [1000, 700],
          nodes: scattered.map(([kind, x, y], i) => ({
            id: `o${i + 1}`,
            type: "object",
            at: [x, y],
            size: 110,
            props: { kind },
            interactive: "tap",
          })),
        },
      }}
      value={{ marks: ["o1", "o5"] }}
    />
  ),
};

const doing = ["drinking", "eating", "playing", "reading", "running", "sitting", "sleeping", "waving"] as const;

/** People told apart by what they are doing, after a second miss: the taps are marked and one to count is ringed. */
export const MixedDoingJudged: Story = {
  render: () => (
    <ComparisonCountBoard
      stimulus={{
        kind: "comparison_count",
        op: "count",
        scene: [],
        ids: [],
        prompt: "How many people are drinking?",
        instruction: "",
        dimension: "count",
        difference: true,
        signs: [],
        mark: true,
        picture: {
          viewBox: [1000, 700],
          nodes: doing.map((what, i) => ({
            id: `o${i + 1}`,
            type: "object",
            at: [150 + (i % 4) * 230, 200 + Math.floor(i / 4) * 280],
            size: 160,
            props: { kind: "person", doing: what },
            interactive: "tap",
          })),
        },
      }}
      value={{ marks: ["o1", "o2"], n: 2 }}
      verdict={{
        correct: false,
        score: 0,
        feedback: "Look at each one you touched. Is it what was asked about?",
        item_statuses: ["correct", "wrong"],
        demo: { node: "o1" },
      }}
    />
  ),
};
