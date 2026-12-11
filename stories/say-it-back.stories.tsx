import type { Meta, StoryObj } from "@storybook/react-vite";
import { Bird, Cat } from "lucide-react";
import { MicrophoneContext, SayItBack } from "../src";
import { fakeMicrophone } from "../src/testing/microphone";

// A speaking round: say a sentence or retell picture cards, checked leniently (Flashtap's story rounds). The recogniser here answers at once; the microphone is a fake.

const labels = {
  record: "Say it",
  stop: "Done",
  checking: "Listening",
  match: "You said it",
  near: "Nearly. Try once more",
  miss: "Not this time",
  hear: "Hear yourself",
  grownUp: "A grown-up can mark it",
  right: "Right",
  notYet: "Not yet",
};
const recognise = async () => ({ text: "the frog hops", confidence: 0.9 });
// For the retell, what a child would say for each card in turn.
const heard = ["the cat sat", "the bird flew"];
let turn = 0;
const retell = async () => ({ text: heard[turn++ % heard.length]!, confidence: 0.9 });
const cards = [
  { id: "c1", label: "Cat sat", picture: <Cat aria-hidden className="size-full" />, target: "The cat sat" },
  { id: "c2", label: "Bird flew", picture: <Bird aria-hidden className="size-full" />, target: "The bird flew" },
];

const meta = { title: "Data/SayItBack", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** One sentence to say: the button, nothing else until a take. */
export const Sentence: Story = {
  render: () => (
    <MicrophoneContext.Provider value={fakeMicrophone()}>
      <SayItBack label="Say the sentence" target="The frog hops" recognise={recognise} labels={labels} />
    </MicrophoneContext.Provider>
  ),
};

/** A retell: the cards in order, the first the one to say. */
export const Retell: Story = {
  render: () => (
    <MicrophoneContext.Provider value={fakeMicrophone()}>
      <SayItBack label="Tell the story" cards={cards} recognise={retell} labels={labels} />
    </MicrophoneContext.Provider>
  ),
};
