import type { Meta, StoryObj } from "@storybook/react-vite";
import { MeasureCompareBoard } from "../src/components/measure-compare";
import { NumberLineMarkingBoard } from "../src/components/number-line-marking";
import { PathCountBoard, type PathCountStimulus } from "../src/components/path-count";
import { ShapeAttributesBoard } from "../src/components/shape-attributes";
import { measure, shape } from "./fixtures/picture-questions";

// What the MEP boards show after an answer, and the states a drawing gesture leaves behind.

const meta = { title: "Data/BoardFeedback", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const wrong = { correct: false, score: 0 } as const;

const crossings: PathCountStimulus = {
  kind: "path_count",
  task: "crossings",
  prompt: "Go from the start to the flag. How many crossings do you pass?",
  monotone: false,
  trace: true,
  starts: ["a"],
  goals: ["e"],
  nodes: [
    { id: "a", x: 0.08, y: 0.8 },
    { id: "b", x: 0.3, y: 0.8, crossing: true },
    { id: "c", x: 0.5, y: 0.3, crossing: true },
    { id: "d", x: 0.72, y: 0.8, crossing: true },
    { id: "e", x: 0.92, y: 0.3 },
  ],
  edges: [
    { a: "a", b: "b" },
    { a: "b", b: "c" },
    { a: "c", b: "d" },
    { a: "d", b: "e" },
  ],
  routes: [
    { id: "r1", path: ["a", "b", "c", "d", "e"] },
    { id: "r2", path: ["a", "b"] },
  ],
};

/** The route walked again with its count, and the routes pulled straight. */
export const PathWalked: Story = {
  render: () => (
    <PathCountBoard
      stimulus={crossings}
      value={{ paths: [["a", "b", "c", "d", "e"]], count: 2 }}
      verdict={{ ...wrong, feedback: "Count the crossings again." }}
    />
  ),
};

/** A correct hop shown after a second miss. */
export const NumberLineDemo: Story = {
  render: () => (
    <NumberLineMarkingBoard
      stimulus={{
        kind: "number_line_marking",
        task: "jumps",
        instruction: "Jump on 3 from 2.",
        lines: [{ id: "L1", start: 0, end: 10, step: 1, shape: "straight", labels: [0, 2, 5, 10], dots: [] }],
        starts: [2],
      }}
      value={{ jumps: [[[2, 4]]] }}
      verdict={{
        ...wrong,
        item_statuses: ["wrong"],
        feedback: "Count the hops again.",
        demo: { line: 0, jumps: [[2, 5]] },
      }}
    />
  ),
};

/** Each side of the shape traced and numbered. */
export const ShapeSidesTraced: Story = {
  render: () => (
    <ShapeAttributesBoard
      stimulus={shape.count_sides!}
      value={{ sides: { s1: 3 } }}
      verdict={{ ...wrong, feedback: "Count the sides again.", highlight: ["s1"] }}
    />
  ),
};

/** The chosen picture flipped over the first one. */
export const ShapeMirrorOverlay: Story = {
  render: () => (
    <ShapeAttributesBoard
      stimulus={shape.mirror!}
      value={{ choice: "o1" }}
      verdict={{ ...wrong, feedback: "Look again at the mirror." }}
    />
  ),
};

/** The pictures lined up to compare after a wrong order. */
export const MeasureLinedUp: Story = {
  render: () => (
    <MeasureCompareBoard
      stimulus={measure.order!}
      value={{
        pairs: [
          ["i3", "i1"],
          ["i1", "i2"],
        ],
      }}
      verdict={{ ...wrong, item_statuses: ["wrong", "correct"], feedback: "Look at the two tallest again." }}
    />
  ),
};

/** A strip with two cuts drawn across it. */
export const MeasureCuts: Story = {
  render: () => <MeasureCompareBoard stimulus={measure.cuts!} value={{ at_cm: [3, 9] }} />,
};

/** A tree to draw taller than the first. */
export const MeasureDraw: Story = {
  render: () => (
    <MeasureCompareBoard
      stimulus={{
        ...measure.order!,
        task: "order",
        prompt: "Draw a taller tree.",
        instruction: "Draw a taller tree.",
        items: [
          { id: "i1", magnitude: 50, kind: null },
          { id: "i2", magnitude: null, kind: null },
        ],
        draw: { id: "i2", taller_than: "i1" },
        direction: "shorter_to_longer",
      }}
      value={{
        drawing: [
          [
            [50, 95],
            [50, 25],
            [30, 45],
          ],
        ],
      }}
    />
  ),
};
