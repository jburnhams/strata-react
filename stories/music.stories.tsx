import * as React from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { BeatTap, PitchLadder, StepSequencer } from "../src/index";

const meta: Meta = { title: "Components/Music", parameters: { layout: "padded" } };
export default meta;

function Seq() {
  const [steps, set] = React.useState([
    [true, false, false, false, true, false, false, false],
    [false, false, true, false, false, false, true, false],
  ]);
  return (
    <StepSequencer
      label="Make a rhythm"
      rows={[
        { label: "Drum", frequency: 110 },
        { label: "Clap", frequency: 330 },
      ]}
      steps={steps}
      onChange={set}
      active={2}
      onPlay={() => {}}
      muted
    />
  );
}

/** A beat grid with two rows; the lit step is the picture of time. */
export const Sequencer: StoryObj = { render: () => <Seq /> };

/** Tap along: the beats light in turn. */
export const Tap: StoryObj = {
  tags: ["no-visual"],
  render: () => <BeatTap label="Tap with the beat" pulse={600} beats={4} onFinish={() => {}} />,
};

/** Two sounds to compare: height is pitch, width is how long, depth is loudness. */
export const Ladder: StoryObj = {
  render: () => (
    <PitchLadder
      label="Which sound is higher?"
      tones={[
        { key: "a", frequency: 220, volume: 0.6, ms: 300 },
        { key: "b", frequency: 880, volume: 0.2, ms: 600 },
        { key: "c", frequency: 440, volume: 0.4, ms: 450 },
      ]}
      onPick={() => {}}
      state={(k) => (k === "b" ? "right" : k === "a" ? "wrong" : "open")}
      marks={{ picked: "Picked", right: "Right", wrong: "Not this one" }}
      muted
    />
  ),
};
