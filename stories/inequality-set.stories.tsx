import type { Meta, StoryObj } from "@storybook/react-vite";
import { InequalitySetBoard, type InequalitySetStimulus } from "../src/components/inequality-set";

// Numbers, signs and pairs that make comparisons true (`inequality-set`).

const meta = { title: "Data/InequalitySet", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const base: InequalitySetStimulus = {
  kind: "inequality_set",
  mode: "any",
  vars: [
    { name: "a", input: "type", min: 0, max: 10 },
    { name: "b", input: "count", min: 0, max: 10 },
  ],
  constraints: [
    { left: "a", op: "<", right: 4 },
    { left: "b", op: ">=", right: "a" },
  ],
};
const all: InequalitySetStimulus = {
  kind: "inequality_set",
  mode: "all",
  vars: [{ name: "n", input: "choose", min: 0, max: 20 }],
  constraints: [
    { left: 9, op: "<", right: "n" },
    { left: "n", op: "<", right: 13 },
  ],
  domain: { min: 0, max: 20 },
};

export const Empty: Story = { render: () => <InequalitySetBoard stimulus={base} onSubmit={() => {}} /> };
export const Wrong: Story = {
  tags: ["visual-phone"],
  render: () => (
    <InequalitySetBoard
      stimulus={base}
      value={{ values: { a: 5, b: 6 } }}
      verdict={{ correct: false, score: 0.5, item_statuses: ["wrong", "correct"] }}
    />
  ),
};
export const Coloured: Story = {
  render: () => (
    <InequalitySetBoard
      stimulus={{
        ...base,
        vars: [{ name: "a", input: "count", min: 0, max: 5, coloured: true }],
        constraints: [{ left: "a", op: "<", right: 5 }],
      }}
      value={{ values: { a: 4 }, coloured: { a: 2 } }}
    />
  ),
};
export const SolutionSet: Story = {
  tags: ["visual-phone"],
  render: () => <InequalitySetBoard stimulus={all} value={{ set: { n: [10, 11] } }} />,
};
export const Signs: Story = {
  render: () => (
    <InequalitySetBoard
      stimulus={{ kind: "inequality_set", mode: "signs", stacks: [{ left: 3, right: 3, boxes: 3 }] }}
      value={{ signs: [["=", "<=", null]] }}
    />
  ),
};
export const Pairs: Story = {
  render: () => (
    <InequalitySetBoard
      stimulus={{ kind: "inequality_set", mode: "pairs", sum_to: 4, rows: 5 }}
      value={{
        pairs: [
          [0, 4],
          [1, 3],
          [null, null],
          [null, null],
          [null, null],
        ],
      }}
    />
  ),
};
export const Balance: Story = {
  render: () => (
    <InequalitySetBoard
      stimulus={{
        ...base,
        scene: "balance",
        vars: [{ name: "n", input: "choose", min: 0, max: 5 }],
        constraints: [{ left: { sub: [4, "n"] }, op: ">", right: 2 }],
      }}
      value={{ values: { n: 1 } }}
    />
  ),
};
