import type { Meta, StoryObj } from "@storybook/react-vite";
import { ValueEntryBoard, type ValueEntryResponse, type ValueEntryStimulus } from "../src/components/value-entry";
import rounds from "./fixtures/value-entry-rounds.json";

// Typed answers marked whole, on stimuli strata-python built.

const meta = { title: "Data/ValueEntry", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const go = () => {};
const empty = (name: keyof typeof rounds): Story => ({
  render: () => <ValueEntryBoard stimulus={rounds[name].stimulus as unknown as ValueEntryStimulus} onSubmit={go} />,
});
const answered = (name: keyof typeof rounds): Story => ({
  render: () => (
    <ValueEntryBoard
      stimulus={rounds[name].stimulus as unknown as ValueEntryStimulus}
      value={rounds[name].answer as unknown as ValueEntryResponse}
      onSubmit={go}
    />
  ),
});

export const Numbers: Story = empty("numbers");
export const Quantities: Story = answered("quantities");
export const Sets: Story = answered("sets");
export const Chain: Story = answered("chain");
export const Words: Story = answered("words");
export const Pairs: Story = answered("pairs");
export const Steps: Story = { ...answered("steps"), tags: ["visual-phone"] };
export const Art: Story = answered("art");
export const Wrong: Story = {
  render: () => (
    <ValueEntryBoard
      stimulus={rounds.quantities.stimulus as unknown as ValueEntryStimulus}
      value={rounds.quantities.answer as unknown as ValueEntryResponse}
      verdict={{ correct: false, score: 0.6, highlight: ["b"], item_statuses: ["correct", "wrong", "correct"] }}
      onSubmit={go}
    />
  ),
};
