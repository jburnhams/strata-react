import type { Meta, StoryObj } from "@storybook/react-vite";
import { CoinModelBoard, type CoinModelStimulus } from "../src/components/coin-model";

const meta = { title: "Data/CoinModel", component: CoinModelBoard, parameters: { layout: "padded" } } satisfies Meta<
  typeof CoinModelBoard
>;
export default meta;
type Story = StoryObj<typeof meta>;

const group = {
  kind: "coin_model",
  task: "group",
  instruction: "Make groups of coins that are worth 10p each.",
  coins: [
    { id: "c11", p: 2 },
    { id: "c7", p: 1 },
    { id: "c13", p: 2 },
    { id: "c21", p: 2 },
    { id: "c8", p: 2 },
    { id: "c2", p: 5 },
    { id: "c9", p: 1 },
    { id: "c16", p: 1 },
    { id: "c10", p: 2 },
    { id: "c20", p: 1 },
    { id: "c12", p: 1 },
    { id: "c4", p: 2 },
    { id: "c18", p: 1 },
    { id: "c14", p: 1 },
    { id: "c1", p: 5 },
    { id: "c17", p: 1 },
    { id: "c19", p: 1 },
    { id: "c15", p: 5 },
    { id: "c5", p: 1 },
    { id: "c3", p: 1 },
    { id: "c6", p: 5 },
  ],
  worked: [],
  min_groups: 3,
} as unknown as CoinModelStimulus;
const pair = {
  kind: "coin_model",
  task: "pair",
  instruction: "Write each total, then join two that make 12p.",
  holders: [
    {
      id: "h1",
      label: null,
      coins: [
        { id: "c1", p: 1 },
        { id: "c2", p: 1 },
        { id: "c3", p: 1 },
        { id: "c4", p: 2 },
        { id: "c5", p: 2 },
        { id: "c6", p: 1 },
        { id: "c7", p: 2 },
      ],
    },
    {
      id: "h2",
      label: null,
      coins: [
        { id: "c8", p: 1 },
        { id: "c9", p: 1 },
      ],
    },
    {
      id: "h3",
      label: null,
      coins: [
        { id: "c10", p: 1 },
        { id: "c11", p: 1 },
        { id: "c12", p: 2 },
        { id: "c13", p: 1 },
      ],
    },
    {
      id: "h4",
      label: null,
      coins: [
        { id: "c14", p: 1 },
        { id: "c15", p: 2 },
        { id: "c16", p: 1 },
        { id: "c17", p: 1 },
        { id: "c18", p: 1 },
        { id: "c19", p: 1 },
      ],
    },
  ],
} as unknown as CoinModelStimulus;
const match = {
  kind: "coin_model",
  task: "match",
  instruction: "Join the amounts that are worth the same.",
  holders: [
    {
      id: "h1",
      label: null,
      coins: [
        { id: "c1", p: 5 },
        { id: "c2", p: 1 },
        { id: "c3", p: 1 },
      ],
    },
    {
      id: "h2",
      label: null,
      coins: [
        { id: "c4", p: 1 },
        { id: "c5", p: 2 },
        { id: "c6", p: 2 },
        { id: "c7", p: 1 },
        { id: "c8", p: 1 },
      ],
    },
    {
      id: "h3",
      label: null,
      coins: [
        { id: "c9", p: 1 },
        { id: "c10", p: 2 },
        { id: "c11", p: 1 },
        { id: "c12", p: 5 },
        { id: "c13", p: 1 },
        { id: "c14", p: 2 },
      ],
    },
    {
      id: "h4",
      label: null,
      coins: [
        { id: "c15", p: 5 },
        { id: "c16", p: 1 },
        { id: "c17", p: 2 },
        { id: "c18", p: 1 },
        { id: "c19", p: 1 },
        { id: "c20", p: 1 },
        { id: "c21", p: 1 },
      ],
    },
    {
      id: "h5",
      label: null,
      coins: [
        { id: "c22", p: 1 },
        { id: "c23", p: 1 },
        { id: "c24", p: 1 },
        { id: "c25", p: 1 },
        { id: "c26", p: 1 },
        { id: "c27", p: 1 },
        { id: "c28", p: 1 },
        { id: "c29", p: 1 },
      ],
    },
    {
      id: "h6",
      label: null,
      coins: [
        { id: "c30", p: 2 },
        { id: "c31", p: 2 },
        { id: "c32", p: 1 },
        { id: "c33", p: 1 },
        { id: "c34", p: 1 },
        { id: "c35", p: 1 },
      ],
    },
  ],
} as unknown as CoinModelStimulus;
const add = {
  kind: "coin_model",
  task: "add",
  instruction: "Add coins to make each row up to its amount.",
  rows: [
    {
      id: "r1",
      coins: [
        { id: "c1", p: 5 },
        { id: "c2", p: 1 },
      ],
      target: 12,
    },
    { id: "r2", coins: [{ id: "c3", p: 2 }], target: 4 },
  ],
  addable: [1],
} as unknown as CoinModelStimulus;
const move = {
  kind: "coin_model",
  task: "move",
  instruction: "You pay 6p. Put the coins that are left in the After box.",
  coins: [
    { id: "c2", p: 5 },
    { id: "c3", p: 5 },
    { id: "c1", p: 5 },
    { id: "c4", p: 1 },
  ],
  paid: 6,
} as unknown as CoinModelStimulus;
const split = {
  kind: "coin_model",
  task: "split",
  instruction: "Split the coins into two piles and write what each is worth.",
  coins: [
    { id: "c5", p: 1 },
    { id: "c3", p: 5 },
    { id: "c4", p: 1 },
    { id: "c1", p: 5 },
    { id: "c2", p: 5 },
  ],
} as unknown as CoinModelStimulus;
const share = {
  kind: "coin_model",
  task: "share",
  instruction: "Give each person things worth 10p, all in different ways. Ann gets the fewest things.",
  items: [
    { id: "s1", p: 1, unlimited: true },
    { id: "s2", p: 2, unlimited: true },
    { id: "s3", p: 3, unlimited: true },
    { id: "s5", p: 5, unlimited: true },
  ],
  people: ["Ann", "Bo"],
} as unknown as CoinModelStimulus;
const left = {
  kind: "coin_model",
  task: "left",
  instruction: "You pay 6p. How much is left?",
  coins: [
    { id: "c4", p: 1 },
    { id: "c3", p: 1 },
    { id: "c5", p: 1 },
    { id: "c6", p: 5 },
    { id: "c2", p: 2 },
    { id: "c1", p: 5 },
  ],
  paid: 6,
} as unknown as CoinModelStimulus;

/** Coins into groups. */
export const Group: Story = { tags: ["visual-phone"], args: { stimulus: group } };

/** Totals typed and purses joined. */
export const Pair: Story = { tags: ["visual-phone"], args: { stimulus: pair } };

/** Equal amounts together. */
export const Match: Story = { args: { stimulus: match } };

/** Add pennies to each row. */
export const Add: Story = { args: { stimulus: add } };

/** Coins left after paying. */
export const Move: Story = { args: { stimulus: move } };

/** Two piles and their totals. */
export const Split: Story = { args: { stimulus: split } };

/** Things shared between people. */
export const Share: Story = { args: { stimulus: share } };

/** How much is left. */
export const Left: Story = { args: { stimulus: left } };

/** A coin already moved. */
export const Moved: Story = { args: { stimulus: move, value: { after: ["c2"] } } };

/** Judged and locked. */
export const Judged: Story = {
  args: { stimulus: move, value: { after: ["c2"] }, verdict: { correct: false, score: 0, item_statuses: ["wrong"] } },
};

/** Right. */
export const Correct: Story = {
  args: { stimulus: left, value: { amount: 3 }, verdict: { correct: true, score: 1, item_statuses: ["correct"] } },
};
