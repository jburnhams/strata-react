import type { Meta, StoryObj } from "@storybook/react-vite";
import { CombinationsBoard, type CombinationsStimulus } from "../src/components/combinations";
import { GrowingPatternBoard, type GrowingPatternStimulus } from "../src/components/growing-pattern";
import { RuleRewriteBoard, type RuleRewriteStimulus } from "../src/components/rule-rewrite";
import rounds from "./fixtures/table-rounds.json";

// Sharing and combining, growing patterns and a long rule table, on stimuli strata-python built.

const meta = { title: "Data/TableBoards", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const c = (name: keyof typeof rounds) => rounds[name] as unknown as CombinationsStimulus;
const g = (name: keyof typeof rounds) => rounds[name] as unknown as GrowingPatternStimulus;
const wrong = { correct: false, score: 0.5 };

export const Share: Story = {
  render: () => (
    <CombinationsBoard
      stimulus={c("share")}
      value={{ ways: [{ A: ["red"], B: ["green", "blue"] }] }}
      onSubmit={() => {}}
    />
  ),
};
export const Dominoes: Story = { render: () => <CombinationsBoard stimulus={c("dominoes")} onSubmit={() => {}} /> };
export const Coins: Story = {
  tags: ["visual-phone"],
  render: () => <CombinationsBoard stimulus={c("coins")} value={{ ways: [[10, 5]] }} onSubmit={() => {}} />,
};
export const CannotBeDone: Story = {
  render: () => <CombinationsBoard stimulus={c("split")} value={{ ways: [], impossible: true }} onSubmit={() => {}} />,
};
export const ChainsChecked: Story = {
  render: () => (
    <CombinationsBoard
      stimulus={c("chain")}
      value={{
        chains: [
          ["3", "−", "3", "=", "0"],
          ["5", "−", "3", "=", "1"],
          ["9", "−", "3", "−", "3", "=", "3"],
        ],
      }}
      verdict={wrong}
    />
  ),
};
export const Runs: Story = {
  tags: ["visual-phone"],
  render: () => <GrowingPatternBoard stimulus={g("runs")} onSubmit={() => {}} />,
};
export const Differences: Story = {
  render: () => (
    <GrowingPatternBoard
      stimulus={g("differences")}
      value={{ rows: [["18", null]], diffs: [["1", "3", "5", "7", null]] }}
      onSubmit={() => {}}
    />
  ),
};
export const OneChangeChecked: Story = {
  render: () => (
    <GrowingPatternBoard
      stimulus={g("oneChange")}
      value={{
        rows: [
          ["triangle-blue-small", "triangle-blue-big", "triangle-yellow-small", null, null, null, null, null, null],
        ],
      }}
      verdict={wrong}
    />
  ),
};
export const RuleChecked: Story = {
  render: () => (
    <GrowingPatternBoard
      stimulus={g("rule")}
      value={{ rows: [["12", "15", "19"]], rules: [[["+", 3]]] }}
      verdict={wrong}
    />
  ),
};
export const Shade: Story = {
  render: () => <GrowingPatternBoard stimulus={g("shade")} value={{ shaded: [4] }} onSubmit={() => {}} />,
};
export const WideTableAskedNumber: Story = {
  render: () => <RuleRewriteBoard stimulus={rounds.askK as unknown as RuleRewriteStimulus} onSubmit={() => {}} />,
};
