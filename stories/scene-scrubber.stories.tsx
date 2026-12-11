import type { Meta, StoryObj } from "@storybook/react-vite";
import * as React from "react";
import { SceneScrubber, type ScrubberStop } from "../src";

// A slider along a story's scenes (Flashtap's story rounds). The value is a stop's id; these keep it in state.

const stops: ScrubberStop[] = [
  { id: "a", label: "The hat is on the peg" },
  { id: "b", label: "The frog is out" },
  { id: "c", label: "The frog is at the pond" },
  { id: "d", label: "The frog is home" },
];
const six: ScrubberStop[] = Array.from({ length: 6 }, (_, i) => ({ id: `s${i}`, label: `Scene ${i + 1}` }));

function Scrubber({
  start = "a",
  list = stops,
  ...rest
}: { start?: string | null; list?: ScrubberStop[] } & Partial<React.ComponentProps<typeof SceneScrubber>>) {
  const [value, setValue] = React.useState<string | null>(start);
  const [flag, setFlag] = React.useState<string | null>(null);
  return (
    <SceneScrubber
      label="Scenes of the story"
      stops={list}
      value={value}
      onChange={setValue}
      flag={flag}
      onMark={setFlag}
      renderScene={(s) => <p className="type-heading rounded-overlay bg-muted p-6 text-center">{s.label}</p>}
      className="max-w-xl"
      {...rest}
    />
  );
}

const meta = { title: "Data/SceneScrubber", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Explore: move the thumb or tap a stop and the scene changes. */
export const Explore: Story = { render: () => <Scrubber start="b" /> };

/** Mark: put the flag on the stop where the event happened. */
export const Mark: Story = { render: () => <Scrubber mode="mark" flagLabel="Flag this scene" start="c" /> };

/** Pick: no thumb, tap which stop. */
export const Pick: Story = { render: () => <Scrubber mode="pick" start={null} /> };

/** Six stops: the labels become dots, the names stay on the buttons. */
export const SixStops: Story = { render: () => <Scrubber list={six} start="s2" /> };

/** Labels hidden for a listening-only round. */
export const HiddenLabels: Story = { render: () => <Scrubber showLabels={false} start="b" /> };
