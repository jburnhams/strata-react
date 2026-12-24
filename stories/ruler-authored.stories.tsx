import type { Meta, StoryObj } from "@storybook/react-vite";
import type { GeoResponse } from "../src/components/geo-sheet";
import { RulerBoard, type RulerStimulus } from "../src/components/ruler-board";
import rounds from "./fixtures/ruler-rounds.json";

// Authored ruler rounds built by strata-python, with its own right answers.

const meta = { title: "Data/RulerAuthored", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

type Name = keyof typeof rounds;
const stimulus = (name: Name) => rounds[name].stimulus as unknown as RulerStimulus;
const answer = (name: Name) => rounds[name].answer as unknown as GeoResponse;
const check = () => {};

const pencil = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 700">' +
    '<path d="M100 300 L140 280 H600 V320 H140 Z" fill="#f2c200" stroke="#1b1b1f" stroke-width="3"/></svg>',
)}`;

const story = (name: Name, answered = true): Story => ({
  render: () => (
    <RulerBoard
      stimulus={stimulus(name)}
      value={answered ? answer(name) : undefined}
      art={() => pencil}
      onSubmit={check}
    />
  ),
});

export const Measure: Story = story("measure");
export const MeasureWrong: Story = {
  render: () => (
    <RulerBoard
      stimulus={stimulus("measure")}
      value={answer("measure")}
      verdict={{ correct: false, score: 0.6, feedback: "Measure the short side again.", highlight: ["short", "round"] }}
    />
  ),
};
export const Estimate: Story = story("estimate", false);
export const Estimated: Story = story("estimate");
export const Lines: Story = story("lines");
export const Strip: Story = story("strip");
export const Stamps: Story = story("stamps");
export const Ribbon: Story = story("ribbon");
export const Picture: Story = story("picture", false);
export const SomeSides: Story = story("perimeter");
