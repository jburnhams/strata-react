import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  NumberLineMarkingBoard,
  type NumberLineMarkingStimulus,
  type NumberLineShape,
  type NumberLineSpec,
} from "../src/components/number-line-marking";

// Number lines to mark, label, colour, hop along and join to (`number-line-marking`).

const meta = { title: "Data/NumberLineMarking", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const line = (over: Partial<NumberLineSpec> = {}): NumberLineSpec => ({
  id: "L1",
  start: 0,
  end: 10,
  step: 1,
  shape: "straight",
  labels: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  dots: [],
  ...over,
});
const stim = (over: Partial<NumberLineMarkingStimulus>): NumberLineMarkingStimulus => ({
  kind: "number_line_marking",
  task: "mark",
  instruction: "Tap the numbers 3 less and 3 more than 5.",
  lines: [line()],
  ...over,
});
const range = (n: number) => Array.from({ length: n + 1 }, (_, i) => i);

export const Empty: Story = { render: () => <NumberLineMarkingBoard stimulus={stim({})} onSubmit={() => {}} /> };
export const Marked: Story = {
  tags: ["visual-phone"],
  render: () => <NumberLineMarkingBoard stimulus={stim({})} value={{ marks: [[2, 8]] }} />,
};
export const Correct: Story = {
  render: () => (
    <NumberLineMarkingBoard
      stimulus={stim({})}
      value={{ marks: [[2, 8]] }}
      verdict={{ correct: true, score: 1, item_statuses: ["correct"] }}
      disabled
    />
  ),
};
export const Wrong: Story = {
  render: () => (
    <NumberLineMarkingBoard
      stimulus={stim({})}
      value={{ marks: [[2]] }}
      verdict={{ correct: false, score: 0, item_statuses: ["wrong"] }}
    />
  ),
};
export const ThirtyOneTicks: Story = {
  tags: ["visual-phone"],
  render: () => (
    <NumberLineMarkingBoard
      stimulus={stim({ lines: [line({ end: 30, labels: range(30) })] })}
      value={{ marks: [[17]] }}
    />
  ),
};
const shaped = (shape: NumberLineShape) => stim({ lines: [line({ shape, end: 20, labels: range(20) })] });
export const Vertical: Story = { render: () => <NumberLineMarkingBoard stimulus={shaped("vertical")} /> };
export const Zigzag: Story = { render: () => <NumberLineMarkingBoard stimulus={shaped("zigzag")} /> };
export const Spiral: Story = { render: () => <NumberLineMarkingBoard stimulus={shaped("spiral")} /> };
export const Colour: Story = {
  render: () => (
    <NumberLineMarkingBoard
      stimulus={stim({ task: "colour", palette: ["green", "red"], instruction: "Even green, odd red." })}
      value={{ colours: [{ "0": "green", "1": "red", "2": "green" }] }}
    />
  ),
};
export const Labels: Story = {
  render: () => (
    <NumberLineMarkingBoard
      stimulus={stim({ task: "label", lines: [line({ end: 7, labels: [0], spare: true })] })}
      value={{ labels: [[null, 1, 2, null, null, null, null, null, null]] }}
    />
  ),
};
export const JoinPoint: Story = {
  tags: ["visual-phone"],
  render: () => (
    <NumberLineMarkingBoard
      stimulus={stim({
        task: "join-point",
        cards: [
          { id: "c1", label: "2 + 3" },
          { id: "c2", label: "4 + 5" },
          { id: "c3", label: "my own", pupil: true },
        ],
      })}
      value={{ joins: [{ card: "c1", value: 5 }], results: { c3: 4 } }}
    />
  ),
};
export const JoinLine: Story = {
  render: () => (
    <NumberLineMarkingBoard
      stimulus={stim({
        task: "join-line",
        lines: [line(), line({ id: "L2" })],
        cards: [
          { id: "c1", label: "3 + 4 = 7" },
          { id: "c2", label: "9 - 2 = 7" },
        ],
      })}
      value={{ joins: [{ card: "c1", line: "L2" }] }}
    />
  ),
};
export const Jumps: Story = {
  render: () => (
    <NumberLineMarkingBoard
      stimulus={stim({ task: "jumps", starts: [0] })}
      value={{
        jumps: [
          [
            [0, 3],
            [3, 6],
          ],
        ],
      }}
    />
  ),
};
export const Show: Story = {
  render: () => (
    <NumberLineMarkingBoard
      stimulus={stim({
        task: "show",
        arcs: [
          [
            [10, 5],
            [5, 0],
          ],
        ],
      })}
    />
  ),
};
