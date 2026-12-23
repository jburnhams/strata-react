import type { Meta, StoryObj } from "@storybook/react-vite";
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
