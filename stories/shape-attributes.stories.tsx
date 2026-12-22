import type { Meta, StoryObj } from "@storybook/react-vite";
import { ShapeAttributesBoard } from "../src/components/shape-attributes";
import { shape } from "./fixtures/picture-questions";

// Stimuli as the Python generator emits them.

const meta = { title: "Data/ShapeAttributes", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** count sides, empty. */
export const CountSides: Story = {
  render: () => <ShapeAttributesBoard stimulus={shape.count_sides!} onSubmit={() => undefined} />,
};

/** colour by class, empty. */
export const ColourByClass: Story = {
  render: () => <ShapeAttributesBoard stimulus={shape.colour_by_class!} onSubmit={() => undefined} />,
};

/** match name, empty. */
export const MatchName: Story = {
  render: () => <ShapeAttributesBoard stimulus={shape.match_name!} onSubmit={() => undefined} />,
};

/** count sticks, empty. */
export const CountSticks: Story = {
  render: () => <ShapeAttributesBoard stimulus={shape.count_sticks!} onSubmit={() => undefined} />,
};

/** differs, empty. */
export const Differs: Story = {
  render: () => <ShapeAttributesBoard stimulus={shape.differs!} onSubmit={() => undefined} />,
};

/** layer count, empty. */
export const LayerCount: Story = {
  render: () => <ShapeAttributesBoard stimulus={shape.layer_count!} onSubmit={() => undefined} />,
};

/** mirror, empty. */
export const Mirror: Story = {
  render: () => <ShapeAttributesBoard stimulus={shape.mirror!} onSubmit={() => undefined} />,
};

/** symmetry, empty. */
export const Symmetry: Story = {
  render: () => <ShapeAttributesBoard stimulus={shape.symmetry!} onSubmit={() => undefined} />,
};

/** count all, empty. */
export const CountAll: Story = {
  render: () => <ShapeAttributesBoard stimulus={shape.count_all!} onSubmit={() => undefined} />,
};

/** squares, empty. */
export const Squares: Story = {
  tags: ["visual-phone"],
  render: () => <ShapeAttributesBoard stimulus={shape.squares!} onSubmit={() => undefined} />,
};

/** triangle, empty. */
export const Triangle: Story = {
  render: () => <ShapeAttributesBoard stimulus={shape.triangle!} onSubmit={() => undefined} />,
};

/** copies, empty. */
export const Copies: Story = {
  render: () => <ShapeAttributesBoard stimulus={shape.copies!} onSubmit={() => undefined} />,
};

/** house, empty. */
export const House: Story = {
  render: () => <ShapeAttributesBoard stimulus={shape.house!} onSubmit={() => undefined} />,
};

/** A board filled. */
export const Filled: Story = {
  render: () => <ShapeAttributesBoard stimulus={shape.layer_count!} value={{ count: 6 }} onSubmit={() => undefined} />,
};

/** A board marked right. */
export const Correct: Story = {
  render: () => (
    <ShapeAttributesBoard
      stimulus={shape.layer_count!}
      value={{ count: 6 }}
      onSubmit={() => undefined}
      verdict={{ correct: true, score: 1 }}
    />
  ),
};

/** A board marked wrong. */
export const Wrong: Story = {
  render: () => (
    <ShapeAttributesBoard
      stimulus={shape.layer_count!}
      value={{ count: 6 }}
      onSubmit={() => undefined}
      verdict={{ correct: false, score: 0, feedback: "Count them again." }}
    />
  ),
};

/** A board read only. */
export const ReadOnly: Story = {
  render: () => (
    <ShapeAttributesBoard stimulus={shape.layer_count!} value={{ count: 6 }} onSubmit={() => undefined} disabled />
  ),
};
