import type { Meta, StoryObj } from "@storybook/react-vite";
import { PatternContinueBoard, type PatternContinueStimulus } from "../src/components/pattern-continue";

// Carry on a pattern.

const meta = { title: "Data/PatternContinue", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const objects = {
  kind: "pattern_continue",
  mode: "objects",
  input: "choose",
  instruction: "Carry on the pattern.",
  rows: [
    {
      shown: [
        { token: "nut", colour: "brown", shape: "nut" },
        { token: "pebble", colour: "grey", shape: "pebble" },
        { token: "nut", colour: "brown", shape: "nut" },
        { token: "pebble", colour: "grey", shape: "pebble" },
      ],
      ask: 4,
    },
  ],
  bank: [
    { token: "pebble", colour: "grey", shape: "pebble" },
    { token: "nut", colour: "brown", shape: "nut" },
    { token: "star", colour: "green", shape: "star" },
  ],
} as unknown as PatternContinueStimulus;
const strokes: PatternContinueStimulus = {
  kind: "pattern_continue",
  mode: "strokes",
  input: "choose",
  instruction: "Carry on the pattern.",
  rows: [{ shown: [{ token: "line" }, null, { token: "line" }, null], ask: 4 }],
  bank: [{ token: "line" }, { token: "cross" }],
};
const typed: PatternContinueStimulus = {
  kind: "pattern_continue",
  mode: "tokens",
  input: "type",
  instruction: "Carry on the pattern.",
  rows: [{ shown: [{ token: "10" }, { token: "4" }, { token: "11" }, { token: "5" }], ask: 2 }],
  bank: [],
};
const colours: PatternContinueStimulus = {
  kind: "pattern_continue",
  mode: "objects",
  input: "colour",
  instruction: "Colour the next beads.",
  rows: [
    {
      shown: [
        { token: "a", colour: "red", shape: "circle" },
        { token: "b", colour: "blue", shape: "circle" },
      ],
      ask: 3,
    },
  ],
  bank: [
    { token: "a", colour: "red" },
    { token: "b", colour: "blue" },
  ],
};

/** Empty. */
export const Objects: Story = { render: () => <PatternContinueBoard stimulus={objects} onSubmit={() => undefined} /> };
/** Every other cell, on a phone. */
export const Strokes: Story = { tags: ["visual-phone"], render: () => <PatternContinueBoard stimulus={strokes} /> };
/** Typed numbers. */
export const Typed: Story = {
  render: () => <PatternContinueBoard stimulus={typed} value={{ rows: [["12", null]] }} />,
};
/** Colours, marked right. */
export const Right: Story = {
  render: () => (
    <PatternContinueBoard
      stimulus={colours}
      value={{ rows: [["red", "blue", "red"]] }}
      verdict={{ correct: true, score: 1 }}
    />
  ),
};
/** Marked wrong. */
export const Wrong: Story = {
  render: () => (
    <PatternContinueBoard
      stimulus={colours}
      value={{ rows: [["red", "red", "red"]] }}
      verdict={{ correct: false, score: 0.6 }}
    />
  ),
};
/** Read-only. */
export const Disabled: Story = { render: () => <PatternContinueBoard stimulus={objects} disabled /> };
