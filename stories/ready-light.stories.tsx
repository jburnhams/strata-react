import type { Meta, StoryObj } from "@storybook/react-vite";
import * as React from "react";
import { Button, CUE_SIGNS, CueSign, ReadyLight } from "../src";

// What a round shows before a word is read: a lamp that says when a press counts, and a sign for the round's aim
// (Flashtap's boards). The words are the app's.

const words = { shut: "Wait", open: "Tap now" };

const meta = { title: "Data/ReadyLight", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** The board is not open yet: red, an hourglass and its word. */
export const Shut: Story = { render: () => <ReadyLight open={false} words={words} /> };

/** A press counts now: green, a pointing hand and its word. */
export const Open: Story = { render: () => <ReadyLight open words={words} /> };

/** The larger lamp, both states, for a board seen across a table. */
export const Large: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-6">
      <ReadyLight open={false} words={words} size="lg" />
      <ReadyLight open words={words} size="lg" />
    </div>
  ),
};

function Pressing() {
  const [presses, setPresses] = React.useState(0);
  const [open, setOpen] = React.useState(false);
  return (
    <div className="grid justify-items-start gap-4">
      <ReadyLight open={open} words={words} presses={presses} size="lg" />
      <div className="flex gap-2">
        <Button disabled={open} onPress={() => setPresses((n) => n + 1)}>
          Press the shut board
        </Button>
        <Button onPress={() => setOpen((o) => !o)}>{open ? "Shut the board" : "Open the board"}</Button>
      </div>
    </div>
  );
}

/** Each press on the shut board pulses the lamp once and does nothing else. */
export const PressedWhileShut: Story = { tags: ["no-visual"], render: () => <Pressing /> };

/** The whole set of signs, each with the aim it stands for. */
export const Signs: Story = {
  render: () => (
    <ul className="grid grid-cols-4 gap-4">
      {CUE_SIGNS.map((sign) => (
        <li key={sign} className="grid justify-items-center gap-1">
          <CueSign sign={sign} label={sign} />
          <span className="type-caption text-muted-foreground">{sign}</span>
        </li>
      ))}
    </ul>
  ),
};

/** A sign at its larger size, beside what the question is about. */
export const SignBesideATarget: Story = {
  render: () => (
    <div className="flex items-center gap-4">
      <CueSign sign="different" label="Which is different?" size="lg" />
      <span role="img" aria-label="b, d, b" className="type-picture">
        b d b
      </span>
    </div>
  ),
};
