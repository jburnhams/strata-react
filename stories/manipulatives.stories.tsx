import type { Meta, StoryObj } from "@storybook/react-vite";
import { ManipulativesBoard, type ManipulativesStimulus } from "../src/components/manipulatives";

// Counters, coins and matchsticks put into places (the `manipulatives` MEP component).

const meta = { title: "Exercises/ManipulativesBoard", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const topUp: ManipulativesStimulus = {
  kind: "manipulatives",
  items: [{ kind: "apple", supply: 30 }],
  zones: [{ id: "z", preset: { apple: 6 }, label: "Basket", capacity: 16 }],
};

/** Six there already, room for sixteen. */
export const TopUp: Story = { render: () => <ManipulativesBoard stimulus={topUp} onSubmit={() => {}} /> };

/** Thirty things on a narrow phone, in rows of five. */
export const ThirtyOnAPhone: Story = {
  tags: ["visual-phone"],
  render: () => (
    <ManipulativesBoard
      stimulus={{ ...topUp, zones: [{ id: "z", preset: { apple: 30 }, label: "Basket" }] }}
      onSubmit={() => {}}
    />
  ),
};

/** Coins and coloured eggs shared between two boxes, with a number box. */
export const TwoBoxesAndCoins: Story = {
  render: () => (
    <ManipulativesBoard
      stimulus={{
        kind: "manipulatives",
        items: [
          { kind: "p1", value: 1 },
          { kind: "p10", value: 10 },
          { kind: "egg-red", colour: "red", supply: 4 },
        ],
        zones: [
          { id: "a", label: "Box A", preset: { p10: 1 } },
          { id: "b", label: "Box B", preset: { "egg-red": 2 } },
        ],
        inputs: ["total"],
      }}
    />
  ),
};

const sticks: ManipulativesStimulus = {
  kind: "manipulatives",
  items: [],
  zones: [],
  sticks: {
    slots: [
      { id: "a", x1: 6, y1: 0, x2: 34, y2: 60 },
      { id: "b", x1: 34, y1: 0, x2: 6, y2: 60 },
      { id: "h", x1: 52, y1: 30, x2: 84, y2: 30 },
      { id: "p", x1: 68, y1: 14, x2: 68, y2: 46 },
      { id: "i", x1: 116, y1: 0, x2: 116, y2: 60 },
      { id: "e1", x1: 148, y1: 20, x2: 180, y2: 20 },
      { id: "e2", x1: 148, y1: 40, x2: 180, y2: 40 },
    ],
    preset: ["a", "b", "h", "i", "e1", "e2"],
  },
};

/** A matchstick sum to fix by moving one stick. */
export const Matchsticks: Story = { render: () => <ManipulativesBoard stimulus={sticks} onSubmit={() => {}} /> };

/** After checking: what failed, with the arrangement kept. */
export const NotYet: Story = {
  render: () => (
    <ManipulativesBoard
      stimulus={topUp}
      verdict={{ correct: false, rules: [{ passed: false, message: "Basket must have 16. It has 6." }] }}
    />
  ),
};

/** Right, and locked. */
export const Right: Story = {
  render: () => <ManipulativesBoard stimulus={sticks} verdict={{ correct: true, statement: "X-I=IX" }} />,
};

/** Read only. */
export const ReadOnly: Story = { render: () => <ManipulativesBoard stimulus={topUp} disabled /> };
