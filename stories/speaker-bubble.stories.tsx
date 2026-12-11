import type { Meta, StoryObj } from "@storybook/react-vite";
import * as React from "react";
import { Bird, Cat, Dog, type LucideIcon } from "lucide-react";
import { SpeakerBubble } from "../src";

// Who said it (Flashtap's story rounds): a bubble over two to four characters. Icons rather than emoji, so the
// screenshots need no emoji font.

type Who = { id: string; name: string; Icon: LucideIcon };
const cast: Who[] = [
  { id: "duck", name: "the duck", Icon: Bird },
  { id: "cat", name: "the cat", Icon: Cat },
  { id: "dog", name: "the dog", Icon: Dog },
];
const common = {
  label: "Who said it?",
  speakers: cast,
  speakerKey: (w: Who) => w.id,
  speakerLabel: (w: Who) => w.name,
  renderSpeaker: (w: Who) => <w.Icon aria-hidden className="size-16" strokeWidth={1.5} />,
  text: "Give the bag to me",
};

const meta = {
  title: "Data/SpeakerBubble",
  component: SpeakerBubble<Who>,
  parameters: { layout: "padded" },
} satisfies Meta<typeof SpeakerBubble<Who>>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Dialogue in a story: the words shown, the tail on the one speaking, the characters pictures only. */
export const Dialogue: Story = { args: { ...common, from: "cat" } };

/** A "who said it" round: the words heard, not shown (a sound icon), no tail, the characters to choose among. */
export const WhoSaidIt: Story = {
  args: { ...common, showText: false, from: null, onSay: () => {}, onChoose: () => {}, marks: { picked: "Picked" } },
};

function Answered() {
  const [picked, setPicked] = React.useState<string>("dog");
  return (
    <SpeakerBubble
      {...common}
      showText={false}
      from={picked === "cat" ? "cat" : null}
      state={(w) => (w.id === picked ? (w.id === "cat" ? "right" : "wrong") : "open")}
      marks={{ wrong: "Not this one", right: "Right", answer: "This one" }}
      onChoose={(w) => setPicked(w.id)}
    />
  );
}

/** After a wrong answer: the dog greyed, the bubble still not pointing at anyone. */
export const WrongAnswer: Story = { args: common, render: () => <Answered /> };

/** Two characters only, the redirected line of an instruction round. */
export const Two: Story = {
  args: { ...common, speakers: cast.slice(0, 2), from: "duck", text: "Actually, the blue bag goes under the bench" },
};

/** On a phone. */
export const Phone: Story = { tags: ["visual-phone"], args: { ...common, from: "dog" } };
