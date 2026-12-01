import type { Meta, StoryObj } from "@storybook/react-vite";
import * as React from "react";
import { SpeakerTimeline, UNCLEAR, useTimelineZoom, type SpeakerReference, type SpeakerTurn } from "../src";

// A person correcting a model's answer to "who speaks when" on two minutes of a home video: their marks (drafted from one
// model) as a lane per voice, with two other models' answers read-only beneath to compare. The resting stories are the
// visual baselines; "Live" takes the keys (s, the digits, n, u, m, [ and ], c, Delete).

const marks: SpeakerTurn[] = [
  { id: "t1", start: 2, end: 9.5, speaker: "Mum" },
  { id: "t2", start: 8.8, end: 14, speaker: "Tom" },
  { id: "t3", start: 15.2, end: 22, speaker: "Mum" },
  { id: "t4", start: 22.4, end: 25, speaker: UNCLEAR },
  { id: "t5", start: 26, end: 38, speaker: "Grandad" },
  { id: "t6", start: 39, end: 44.5, speaker: "Tom" },
];
const answers: SpeakerReference[] = [
  {
    id: "a",
    label: "A",
    turns: [
      { id: "a1", start: 2.1, end: 9.4, speaker: "S1" },
      { id: "a2", start: 9.4, end: 14.2, speaker: "S2" },
      { id: "a3", start: 15, end: 25, speaker: "S1" },
      { id: "a4", start: 26, end: 44, speaker: "S3" },
    ],
  },
  {
    id: "b",
    label: "B",
    turns: [
      { id: "b1", start: 1.8, end: 14, speaker: "S1" },
      { id: "b2", start: 15.4, end: 22, speaker: "S2" },
      { id: "b3", start: 26.2, end: 38, speaker: "S3" },
      { id: "b4", start: 39.1, end: 44.4, speaker: "S2" },
    ],
  },
];

function Stage({ position = 12, selected = [] as string[], references = answers }) {
  const [turns, setTurns] = React.useState(marks);
  const [at, setAt] = React.useState(position);
  const z = useTimelineZoom({ initial: 16 });
  return (
    <div className="w-full max-w-4xl">
      <SpeakerTimeline
        label="Who speaks, 0:00 to 0:48"
        turns={turns}
        onChange={(e) => setTurns(e.turns)}
        references={references}
        to={48}
        zoom={z.zoom}
        onZoomChange={z.setZoom}
        position={at}
        onPositionChange={setAt}
        selectedIds={selected.length ? new Set(selected) : undefined}
      />
    </div>
  );
}

const meta = { title: "Media/SpeakerTimeline", component: Stage, tags: ["visual-wide"] } satisfies Meta<typeof Stage>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The person's voices, the unclear lane, and two models' answers to compare against. */
export const Resting: Story = {};

/** A turn chosen: the keys that act on it are live in the legend. */
export const Chosen: Story = { args: { selected: ["t2"], position: 11 } };

/** Without other answers: marking from scratch. */
export const Alone: Story = { args: { references: [] } };

/** Takes the keys. */
export const Live: Story = { tags: ["no-visual"] };
