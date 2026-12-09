import type { Meta, StoryObj } from "@storybook/react-vite";
import * as React from "react";
import { BookScene, bookPartKind, type ChoiceState } from "../src";

// A book whose parts are the answers: the front, the spine, a word, a letter, a full stop. The words are invented.

const text = ["tep di mo.", "sun lat po"];

function Round({
  view,
  grain,
  right,
  ...rest
}: Omit<React.ComponentProps<typeof BookScene>, "onChoose" | "label"> & { right: string }) {
  const [states, setStates] = React.useState<Record<string, ChoiceState>>({});
  return (
    <BookScene
      label={`Find the ${right}`}
      view={view}
      grain={grain}
      state={(id) => states[id] ?? "open"}
      onChoose={(id) => setStates((s) => ({ ...s, [id]: bookPartKind(id) === right ? "right" : "wrong" }))}
      className="w-96"
      {...rest}
    />
  );
}

const meta = { title: "Data/BookScene", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** A closed book: tap the front. */
export const Closed: Story = { render: () => <Round view="closed" right="front" /> };
/** The front cover ringed, as a question's own finger. */
export const ClosedRinged: Story = { render: () => <Round view="closed" right="spine" highlight="spine" /> };
/** An open book: tap a word. */
export const OpenWords: Story = { render: () => <Round view="open" text={text} right="word" /> };
/** Tap a single letter. */
export const OpenLetters: Story = { render: () => <Round view="open" text={text} grain="letter" right="letter" /> };
/** Tap the full stop, with the full stop ringed. */
export const FullStop: Story = { render: () => <Round view="open" text={text} right="stop" highlight="stop-1" /> };
/** Which way do we read: the arrow along the first line. */
export const Arrow: Story = { render: () => <Round view="open" text={text} arrow="left-to-right" right="word" /> };
/** The way backwards, to ask which is the way we read. */
export const ArrowBackwards: Story = {
  render: () => <Round view="open" text={text} arrow="right-to-left" right="word" />,
};
