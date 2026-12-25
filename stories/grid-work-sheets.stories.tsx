import type { Meta, StoryObj } from "@storybook/react-vite";
import { GridWorkBoard, type GridWorkResponse, type GridWorkStimulus } from "../src/components/grid-work";
import { ValueEntryBoard } from "../src/components/value-entry";
import rounds from "./fixtures/grid-rounds.json";

// The `grid_work@1` sheets and grids, on rounds `strata_python` built, each part worked.

const meta = { title: "Exercises/Grid sheets", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const all = rounds as unknown as { label: string; stimulus: GridWorkStimulus; answer: GridWorkResponse }[];
const show = (label: string, value?: GridWorkResponse): Story => {
  const r = all.find((x) => x.label === label)!;
  return { render: () => <GridWorkBoard stimulus={r.stimulus} value={value ?? r.answer} /> };
};

export const FindByRules: Story = show("find rules");
export const FindTurned: Story = show("find turns");
export const WriteMoves: Story = { ...show("path written"), tags: ["visual-phone"] };
export const OwnDrawing: Story = show("path own");
export const LabelledSquares: Story = show("pieces labelled");
export const Split: Story = show("split");
export const Copy: Story = show("draw copy");
export const Measure: Story = { ...show("draw measure"), tags: ["visual-phone"] };
export const FillSquares: Story = show("draw cells");
export const Slanted: Story = show("draw slanted");
export const Cuts: Story = show("draw cuts");
export const Triangles: Story = show("draw triangles");
export const Plot: Story = show("plot");
export const DrawLines: Story = show("lines draw");
export const JoinDots: Story = show("lines join");
export const MarkLines: Story = show("lines mark");
export const Shade: Story = show("shade");
export const Terms: Story = show("terms");
export const TermsTakenAway: Story = show("terms subtract");

export const FigureToRead: Story = {
  render: () => (
    <ValueEntryBoard
      stimulus={{
        kind: "value_entry",
        prompt: "What is the area of the shaded triangle?",
        items: [{ id: "a", kind: "number", input: "text" }],
        art: {
          alt: "A shaded triangle on squared paper",
          figure: {
            lattice: { cols: 5, rows: 4 },
            polygons: [
              {
                points: [
                  [1, 1],
                  [4, 1],
                  [1, 3],
                ],
                fill: "grey",
              },
            ],
            segments: [
              [
                [0, 3],
                [5, 3],
              ],
            ],
            labels: [{ at: [2, 2], text: "A" }],
          },
        },
      }}
    />
  ),
};
