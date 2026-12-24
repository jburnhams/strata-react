import type { Meta, StoryObj } from "@storybook/react-vite";
import { userEvent, within } from "storybook/test";
import {
  DiagramEntryBoard,
  type DiagramEntryResponse,
  type DiagramEntryStimulus,
} from "../src/components/diagram-entry";
import rounds from "./fixtures/diagram-entry-rounds.json";

// Boxes to fill on tables, drawings and factor trees, on stimuli strata-python built.

const meta = { title: "Data/DiagramEntry", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const go = () => {};
const stimulus = (name: keyof typeof rounds) => rounds[name].stimulus as unknown as DiagramEntryStimulus;
const empty = (name: keyof typeof rounds): Story => ({
  render: () => <DiagramEntryBoard stimulus={stimulus(name)} onSubmit={go} />,
});
const answered = (name: keyof typeof rounds): Story => ({
  render: () => (
    <DiagramEntryBoard
      stimulus={stimulus(name)}
      value={rounds[name].answer as unknown as DiagramEntryResponse}
      onSubmit={go}
    />
  ),
});

export const Table: Story = answered("table");
export const Columns: Story = empty("columns");
export const Lists: Story = answered("sets");
export const Arrows: Story = answered("relation");
export const Chain: Story = { ...answered("chain"), tags: ["visual-phone"] };
export const Tree: Story = answered("tree");
export const TreeEmpty: Story = empty("tree");
export const Levels: Story = answered("levels");
export const Picture: Story = answered("picture");
export const Wrong: Story = {
  render: () => (
    <DiagramEntryBoard
      stimulus={stimulus("table")}
      value={rounds.table.answer as unknown as DiagramEntryResponse}
      verdict={{ correct: false, score: 0.5, highlight: ["b"], items: ["a", "b"], item_statuses: ["correct", "wrong"] }}
      onSubmit={go}
    />
  ),
};
export const Pad: Story = {
  ...empty("table"),
  tags: ["visual-phone"],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "A, Half, empty" }));
    await userEvent.click(canvas.getByRole("button", { name: "4" }));
  },
};
