import type { Meta, StoryObj } from "@storybook/react-vite";
import { PositionOrdinalBoard } from "../src/components/position-ordinal";
import { position } from "./fixtures/picture-questions";

// Stimuli as the Python generator emits them.

const meta = { title: "Data/PositionOrdinal", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** nth, empty. */
export const Nth: Story = {
  render: () => <PositionOrdinalBoard stimulus={position.nth!} onSubmit={() => undefined} />,
};

/** ordinal of, empty. */
export const OrdinalOf: Story = {
  render: () => <PositionOrdinalBoard stimulus={position.ordinal_of!} onSubmit={() => undefined} />,
};

/** between, empty. */
export const Between: Story = {
  render: () => <PositionOrdinalBoard stimulus={position.between!} onSubmit={() => undefined} />,
};

/** beside, empty. */
export const Beside: Story = {
  render: () => <PositionOrdinalBoard stimulus={position.beside!} onSubmit={() => undefined} />,
};

/** relative, empty. */
export const Relative: Story = {
  render: () => <PositionOrdinalBoard stimulus={position.relative!} onSubmit={() => undefined} />,
};

/** facing, empty. */
export const Facing: Story = {
  render: () => <PositionOrdinalBoard stimulus={position.facing!} onSubmit={() => undefined} />,
};

/** order, empty. */
export const Order: Story = {
  tags: ["visual-phone"],
  render: () => <PositionOrdinalBoard stimulus={position.order!} onSubmit={() => undefined} />,
};

/** pick by position, empty. */
export const PickByPosition: Story = {
  render: () => <PositionOrdinalBoard stimulus={position.pick_by_position!} onSubmit={() => undefined} />,
};

/** ahead, empty. */
export const Ahead: Story = {
  render: () => <PositionOrdinalBoard stimulus={position.ahead!} onSubmit={() => undefined} />,
};

/** seats, empty. */
export const Seats: Story = {
  render: () => <PositionOrdinalBoard stimulus={position.seats!} onSubmit={() => undefined} />,
};

/** region, empty. */
export const Region: Story = {
  render: () => <PositionOrdinalBoard stimulus={position.region!} onSubmit={() => undefined} />,
};

/** side, empty. */
export const Side: Story = {
  render: () => <PositionOrdinalBoard stimulus={position.side!} onSubmit={() => undefined} />,
};

/** colours, empty. */
export const Colours: Story = {
  render: () => <PositionOrdinalBoard stimulus={position.colours!} onSubmit={() => undefined} />,
};

/** The memory pictures before they go (no timer, so the shot is steady). */
export const MemoryShown: Story = {
  render: () => (
    <PositionOrdinalBoard stimulus={{ ...position.memory!, hide_after_s: null }} onSubmit={() => undefined} />
  ),
};

/** memory, live: the pictures go after a few seconds. */
export const Memory: Story = {
  tags: ["no-visual"],
  render: () => <PositionOrdinalBoard stimulus={position.memory!} onSubmit={() => undefined} />,
};

/** A board filled. */
export const Filled: Story = {
  render: () => (
    <PositionOrdinalBoard
      stimulus={position.nth!}
      value={{ answer: { ids: [position.nth!.items[0]!.id] }, events: [] }}
      onSubmit={() => undefined}
    />
  ),
};

/** A board marked right. */
export const Correct: Story = {
  render: () => (
    <PositionOrdinalBoard
      stimulus={position.nth!}
      value={{ answer: { ids: [position.nth!.items[0]!.id] }, events: [] }}
      onSubmit={() => undefined}
      verdict={{ correct: true, score: 1 }}
    />
  ),
};

/** A board marked wrong. */
export const Wrong: Story = {
  render: () => (
    <PositionOrdinalBoard
      stimulus={position.nth!}
      value={{ answer: { ids: [position.nth!.items[0]!.id] }, events: [] }}
      onSubmit={() => undefined}
      verdict={{ correct: false, score: 0, feedback: "Count them again." }}
    />
  ),
};

/** A board read only. */
export const ReadOnly: Story = {
  render: () => (
    <PositionOrdinalBoard
      stimulus={position.nth!}
      value={{ answer: { ids: [position.nth!.items[0]!.id] }, events: [] }}
      onSubmit={() => undefined}
      disabled
    />
  ),
};
