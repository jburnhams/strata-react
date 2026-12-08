import type { Meta, StoryObj } from "@storybook/react-vite";
import * as React from "react";
import { CycleWheel } from "../src";

// Cards placed round a ring: the seasons, with the way round drawn.

const seasons = ["spring", "summer", "autumn", "winter"];
const marks = { held: "Picked up", right: "Right", wrong: "Not yet" };
const face = (s: string) => s[0]!.toUpperCase() + s.slice(1, 3);

function Wheel({
  initial = {},
  anchor,
  state,
}: {
  initial?: Record<string, number>;
  anchor?: boolean;
  state?: (s: number) => "open" | "right" | "wrong";
}) {
  const [placement, setPlacement] = React.useState<Record<string, number | undefined>>(initial);
  return (
    <CycleWheel
      label="Put the seasons in order"
      pieces={anchor ? seasons.slice(1) : seasons}
      pieceKey={(s) => s}
      pieceLabel={(s) => s}
      renderPiece={face}
      slots={4}
      anchor={anchor ? { label: "spring", render: face("spring") } : undefined}
      placement={placement}
      onMove={(k, s) => setPlacement((m) => ({ ...m, [k]: s ?? undefined }))}
      slotState={state}
      marks={marks}
      pileLabel="Seasons"
    />
  );
}

const meta = { title: "Data/CycleWheel", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** A new round: an empty ring and the four seasons in the pile. */
export const Empty: Story = { render: () => <Wheel /> };

/** Spring fixed at the top, so the ring has a start. */
export const Anchored: Story = { render: () => <Wheel anchor initial={{ summer: 1 }} /> };

/** Checked: right and wrong slots marked with a word as well as a tint. */
export const Checked: Story = {
  render: () => (
    <Wheel initial={{ spring: 0, summer: 1, autumn: 3, winter: 2 }} state={(s) => (s < 2 ? "right" : "wrong")} />
  ),
};
