import type { Meta, StoryObj } from "@storybook/react-vite";
import { ColourMixer, Experiment, SinkFloat } from "../src/index";

const meta: Meta = { title: "Components/Experiment", parameters: { layout: "padded" } };
export default meta;

const items = [
  { key: "cork", label: "Cork", floats: true, draw: "C" },
  { key: "coin", label: "Coin", floats: false, draw: "M" },
];
const base = {
  label: "Sink or float",
  question: "Will the coin float?",
  options: [
    { key: "float", label: "Float" },
    { key: "sink", label: "Sink" },
  ],
  onPredict: () => {},
  onRun: () => {},
  outcome: "sink",
  resultText: "The coin sank.",
  words: { run: "Run it", right: "You were right.", notYet: "Not quite." },
  scene: (ran: boolean) => <SinkFloat items={items} ran={ran} />,
};

/** Before the run: a guess made, the things held above the water. */
export const Predicted: StoryObj = { render: () => <Experiment {...base} prediction="sink" ran={false} /> };
/** After the run: the guess marked against what happened. */
export const Result: StoryObj = { render: () => <Experiment {...base} prediction="float" ran /> };

/** Two paints chosen. */
export const Mixer: StoryObj = {
  render: () => (
    <ColourMixer
      label="Mix two paints"
      paints={[
        { key: "red", label: "Red", css: "#c00" },
        { key: "yellow", label: "Yellow", css: "#fc0" },
        { key: "blue", label: "Blue", css: "#00c" },
      ]}
      mixes={[{ a: "red", b: "yellow", result: { key: "orange", label: "Orange", css: "#f80" } }]}
      first="red"
      second="yellow"
      onPick={() => {}}
    />
  ),
};

/** A guess that matches what happened. */
export const RightGuess: StoryObj = { render: () => <Experiment {...base} prediction="sink" ran /> };
/** No guess yet: the run waits for one. */
export const NoGuess: StoryObj = { render: () => <Experiment {...base} prediction={null} ran={false} /> };
