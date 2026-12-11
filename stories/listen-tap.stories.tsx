import type { Meta, StoryObj } from "@storybook/react-vite";
import { ListenTap } from "../src";

// Tap when you hear it (Flashtap's story rounds): a big button, or Yes and No word by word.

const words = [
  { id: "w1", start: 0, end: 0.4 },
  { id: "w2", start: 0.5, end: 0.9 },
  { id: "w3", start: 1, end: 1.4 },
];
const labels = { tap: "Tap", yes: "Yes", no: "No", hear: "Hear the word" };

const meta = { title: "Data/ListenTap", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** The tap button while a sentence plays. */
export const Button: Story = {
  render: () => <ListenTap label="Tap at the odd word" words={words} targets={["w2"]} now={() => 0} labels={labels} />,
};

/** Over: the button is disabled once the sentence has ended. */
export const Done: Story = {
  render: () => (
    <ListenTap label="Tap at the odd word" words={words} targets={["w2"]} now={() => 0} done labels={labels} />
  ),
};

/** Step mode: for a child or a device where timing is unfair. */
export const StepMode: Story = {
  render: () => (
    <ListenTap
      label="Is it the odd word?"
      words={words}
      targets={["w2"]}
      stepMode
      onSayWord={() => {}}
      labels={labels}
    />
  ),
};
