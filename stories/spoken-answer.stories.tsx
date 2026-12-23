import type { Meta, StoryObj } from "@storybook/react-vite";
import { userEvent, within } from "storybook/test";
import { MicrophoneContext } from "../src";
import { SpokenAnswerBoard, type SpokenAnswerStimulus } from "../src/components/spoken-answer";
import { fakeMicrophone } from "../src/testing/microphone";

// Spoken turns (the MEP `spoken-answer` spec). The recogniser answers at once; the microphone is a fake.

const meta = { title: "Exercises/SpokenAnswerBoard", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const stimulus: SpokenAnswerStimulus = {
  kind: "spoken_answer",
  speaker: "pupil",
  capture: "either",
  turns: [
    { id: "t1", say: "How many items are in this row?", input: "speech" },
    { id: "t2", say: "How many animals are there?", input: "speech", choices: ["1", "2", "3"] },
  ],
};
const recognise = async () => ({ text: "six", confidence: 0.9 });

/** Talk, or a grown-up says they answered. */
export const Speak: Story = {
  render: () => (
    <MicrophoneContext.Provider value={fakeMicrophone()}>
      <SpokenAnswerBoard stimulus={stimulus} recognise={recognise} onSubmit={() => {}} />
    </MicrophoneContext.Provider>
  ),
};

/** With no recogniser an adult confirms, on a phone. */
export const AdultOnly: Story = {
  tags: ["visual-phone"],
  render: () => <SpokenAnswerBoard stimulus={stimulus} onSubmit={() => {}} />,
};

/** A turn marked wrong, with its hint. */
export const Hint: Story = {
  render: () => (
    <SpokenAnswerBoard stimulus={stimulus} results={[{ id: "t1", status: "incorrect", feedback: "Count again." }]} />
  ),
};

const animals = { ...stimulus, turns: [stimulus.turns[1]!] };

/** A second unclear take: the choices and the grown-up. */
export const Choices: Story = {
  render: () => (
    <MicrophoneContext.Provider value={fakeMicrophone()}>
      <SpokenAnswerBoard
        stimulus={{ ...animals, capture: "speech" }}
        recognise={recognise}
        results={[{ id: "t2", status: "unsure", reason: "offer_choices", feedback: "Choose an answer." }]}
      />
    </MicrophoneContext.Provider>
  ),
};

/** The microphone would not open. */
export const MicrophoneFailed: Story = {
  render: () => (
    <MicrophoneContext.Provider value={fakeMicrophone({ refuse: "The microphone is blocked for this page." })}>
      <SpokenAnswerBoard stimulus={{ ...stimulus, capture: "speech" }} recognise={recognise} />
    </MicrophoneContext.Provider>
  ),
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Talk" }));
    await within(canvasElement).findByRole("alert");
  },
};

/** Waiting for the recogniser. */
export const Recognising: Story = {
  render: () => (
    <MicrophoneContext.Provider value={fakeMicrophone()}>
      <SpokenAnswerBoard stimulus={stimulus} recognise={() => new Promise(() => {})} />
    </MicrophoneContext.Provider>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Talk" }));
    await userEvent.click(await canvas.findByRole("button", { name: "Stop" }));
    await canvas.findByText("Listening");
  },
};

/** The picture to remember, before any question. */
export const Recall: Story = {
  render: () => (
    <SpokenAnswerBoard
      stimulus={{
        ...stimulus,
        cover_after_s: 60,
        scene: {
          viewBox: [400, 160],
          nodes: [{ id: "a", type: "object", at: [200, 80], size: 100, props: { kind: "apple" } }],
        },
      }}
    />
  ),
};
