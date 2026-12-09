import type { Meta, StoryObj } from "@storybook/react-vite";
import * as React from "react";
import { Hotspots, type ChoiceState, type HotspotRegion } from "../src";

// A picture with named regions to tap. The map here is a made-up island, so no real border is drawn.

const regions: HotspotRegion[] = [
  {
    id: "north",
    label: "North",
    shape: {
      kind: "polygon",
      points: [
        [0.3, 0.1],
        [0.7, 0.1],
        [0.75, 0.4],
        [0.25, 0.4],
      ],
    },
  },
  {
    id: "south",
    label: "South",
    shape: {
      kind: "polygon",
      points: [
        [0.25, 0.4],
        [0.75, 0.4],
        [0.7, 0.9],
        [0.3, 0.9],
      ],
    },
  },
  { id: "lake", label: "Lake", shape: { kind: "ellipse", x: 0.5, y: 0.4, rx: 0.1, ry: 0.06 } },
];
const island = (
  <svg viewBox="0 0 100 100">
    <rect width="100" height="100" className="fill-info-subtle" />
    <polygon
      points="30,10 70,10 75,40 70,90 30,90 25,40"
      className="fill-success-subtle stroke-foreground"
      strokeWidth="0.6"
    />
    <ellipse cx="50" cy="40" rx="10" ry="6" className="fill-info stroke-foreground" strokeWidth="0.6" />
  </svg>
);
const marks = { wrong: "Not this one", right: "Right", answer: "This one" };

function Round({ initial = {}, showNames }: { initial?: Record<string, ChoiceState>; showNames?: boolean }) {
  const [states, setStates] = React.useState(initial);
  return (
    <Hotspots
      label="Find the lake"
      regions={regions}
      marks={marks}
      showNames={showNames}
      state={(id) => states[id] ?? "open"}
      onChoose={(id) => setStates((s) => ({ ...s, [id]: id === "lake" ? "right" : "wrong" }))}
      className="w-72"
    >
      {island}
    </Hotspots>
  );
}

const meta = { title: "Data/Hotspots", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Find the lake: names hidden, so the map does not give the answer away. */
export const Find: Story = { render: () => <Round /> };

/** A wrong tap is neutral, never red. */
export const Wrong: Story = { render: () => <Round initial={{ north: "wrong" }} /> };

/** Found: the region tinted and marked, the round closed. */
export const Right: Story = { render: () => <Round initial={{ north: "wrong", lake: "right" }} /> };

/** Names shown on the map, for learning them. */
export const Names: Story = { render: () => <Round showNames /> };
