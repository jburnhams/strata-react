import type { Meta, StoryObj } from "@storybook/react-vite";
import { StoryReader, WordBlend, type StorySentence } from "../src";
import { silentWav } from "./fixtures/media";

// A story read aloud, each spoken word lit (Flashtap's story rounds). The recording is the app's; these stories have none,
// so they show the reader at rest, the sentence read last and the words hidden for a listening round.

const word = (text: string, i: number) => ({ text, start: i * 0.5, end: i * 0.5 + 0.4 });
const sentence = (id: string, paragraph: number, text: string, from = 0): StorySentence => ({
  id,
  paragraph,
  words: text.split(" ").map((t, i) => word(t, from + i)),
});
const story: StorySentence[] = [
  sentence("s1", 1, "The duck had a blue bag"),
  sentence("s2", 1, "She put it on the bench", 7),
  sentence("s3", 2, "Then the bell rang", 14),
];

const meta = {
  title: "Data/StoryReader",
  component: StoryReader,
  parameters: { layout: "padded" },
  args: { label: "The duck's bag", sentences: story, src: silentWav(10) },
} satisfies Meta<typeof StoryReader>;
export default meta;
type Story = StoryObj<typeof meta>;

/** At rest: the controls and the sentences, a paragraph break before the last. */
export const AtRest: Story = {};

/** For a listening round: bars the length of each word; the words stay for a screen reader. */
export const HiddenText: Story = { args: { hideText: true } };

/** Words that can be pressed to hear them again (off by default). */
export const PressWords: Story = { args: { onPressWord: () => {} } };

/** Driven by the app, with no buttons of its own. */
export const NoControls: Story = { args: { hideControls: true } };

/** A word that is a thing to do: "duck" drawn as its sounds to tap, small, in the sentence. */
export const SoundsInASentence: Story = {
  args: {
    hideControls: true,
    renderWord: (id, j) =>
      id === "s1" && j === 1 ? (
        <WordBlend
          inline
          label="duck sounds"
          word="duck"
          mode="tap"
          segments={[
            { id: "d", grapheme: "d" },
            { id: "uck", grapheme: "uck" },
          ]}
        />
      ) : undefined,
  },
};

const longStory: StorySentence[] = [
  sentence("s1", 1, "Jo had a toy mouse called Button and she made a little bed for him in a shoebox"),
  sentence("s2", 1, "A sock was the blanket and Jo tucked Button in with great care", 17),
  sentence("s3", 2, "Then Jo heard a squeak and sat down on his squeaky cheese by mistake", 30),
  sentence("s4", 2, "Supercalifragilisticexpialidocious", 44),
];

/** A story of long sentences on a phone: the sentences wrap inside the reader and nothing runs off the screen. */
export const LongSentencesPhone: Story = {
  tags: ["visual-phone"],
  args: { sentences: longStory, label: "Button's bed" },
};
