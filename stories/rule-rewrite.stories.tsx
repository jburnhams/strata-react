import type { Meta, StoryObj } from "@storybook/react-vite";
import { RuleRewriteBoard, type RuleRewriteStimulus } from "../src/components/rule-rewrite";

// A rule's table and tile rows to write it another way (`rule-rewrite`).

const meta = { title: "Data/RuleRewrite", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const stimulus: RuleRewriteStimulus = {
  kind: "rule_rewrite",
  vars: ["a", "b"],
  table: [
    [10, null],
    [null, 3],
    [8, null],
    [null, 12],
  ],
  own_column: true,
  forms: 2,
  given: ["a", "+", "b", "=", "17"],
  tiles: { variables: ["a", "b"], numbers: ["16", "17", "18", "19"], operators: ["+", "−", "="] },
};

export const Empty: Story = { render: () => <RuleRewriteBoard stimulus={stimulus} onSubmit={() => {}} /> };
export const Checked: Story = {
  tags: ["visual-phone"],
  render: () => (
    <RuleRewriteBoard
      stimulus={stimulus}
      value={{
        values: [7, 14, 9, 5],
        own: [1, 16],
        forms: [
          ["b", "=", "17", "−", "a"],
          ["a", "=", "b", "−", "17"],
        ],
      }}
      verdict={{
        correct: false,
        score: 0.8,
        item_statuses: ["correct", "correct", "correct", "correct", "correct", "correct", "wrong"],
      }}
    />
  ),
};
