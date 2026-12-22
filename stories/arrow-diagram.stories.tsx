import type { Meta, StoryObj } from "@storybook/react-vite";
import { ArrowDiagramBoard, type ArrowDiagramStimulus } from "../src/components/arrow-diagram";

// Numbers joined by labelled arrows with blanks (`arrow-diagram`).

const meta = { title: "Data/ArrowDiagram", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const stimulus: ArrowDiagramStimulus = {
  kind: "arrow_diagram",
  numbers: [10, null, 2],
  arrows: [
    [0, 1, "−", 3],
    [1, 2, null, null],
    [2, 0, null, null],
  ],
  ops: ["+", "−"],
};

export const Empty: Story = { render: () => <ArrowDiagramBoard stimulus={stimulus} onSubmit={() => {}} /> };
export const Checked: Story = {
  tags: ["visual-phone"],
  render: () => (
    <ArrowDiagramBoard
      stimulus={stimulus}
      value={{
        values: [7],
        labels: [
          ["−", 5],
          ["+", 9],
        ],
      }}
      verdict={{ correct: false, score: 0.6, item_statuses: ["correct", "correct", "wrong"] }}
      disabled
    />
  ),
};
