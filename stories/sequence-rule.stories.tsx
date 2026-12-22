import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import {
  SequenceRuleBoard,
  type SequenceRuleResponse,
  type SequenceRuleStimulus,
} from "../src/components/sequence-rule";

// Step rules: continue, label, count between, take away until, three ways (`sequence-rule`).

const meta = { title: "Data/SequenceRule", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

// The board is controlled by `value`, so a story that can be edited holds it.
function Editable({ stimulus, start }: { stimulus: SequenceRuleStimulus; start: SequenceRuleResponse }) {
  const [value, setValue] = useState(start);
  return <SequenceRuleBoard stimulus={stimulus} value={value} onChange={setValue} />;
}

const base: SequenceRuleStimulus = {
  kind: "sequence_rule",
  mode: "terms",
  display: "list",
  terms: [1, 2, 4, 8],
  ask: 2,
  ask_step: true,
};

export const Empty: Story = { render: () => <SequenceRuleBoard stimulus={base} onSubmit={() => {}} /> };
export const Wrong: Story = {
  tags: ["visual-phone"],
  render: () => (
    <SequenceRuleBoard
      disabled
      stimulus={base}
      value={{ terms: [16, 30], step: ["×", 2] }}
      verdict={{ correct: false, score: 0.5, item_statuses: ["correct", "wrong"] }}
    />
  ),
};
export const Sentences: Story = {
  render: () => (
    <Editable
      stimulus={{
        ...base,
        display: "sentences",
        terms: undefined,
        ask_step: false,
        sentences: [[11, 2, 9]],
        start: 11,
        next_subtrahend: 3,
      }}
      start={{ terms: [8, null] }}
    />
  ),
};
export const Alternate: Story = {
  render: () => (
    <Editable
      stimulus={{ ...base, mode: "alternate", display: "arrows", terms: [10, 13, 12, 15, 14] }}
      start={{
        labels: [
          ["+", 3],
          [null, null],
        ],
      }}
    />
  ),
};
export const Between: Story = {
  render: () => (
    <Editable stimulus={{ ...base, mode: "between", terms: [0, 2, 4], low: 8, high: 18 }} start={{ count: 4 }} />
  ),
};
export const Until: Story = {
  render: () => <Editable stimulus={{ ...base, mode: "until", terms: [7] }} start={{ terms: [5, 3, null] }} />,
};
export const ThreeWays: Story = {
  tags: ["visual-phone"],
  render: () => (
    <Editable
      stimulus={{ ...base, mode: "open", terms: [1, 2, 4], sequences: 3 }}
      start={{
        sequences: [
          [1, 2, 4, 8, 16],
          [1, 2, 4, 7, 11],
          [1, 2, 4, null, null],
        ],
      }}
    />
  ),
};
