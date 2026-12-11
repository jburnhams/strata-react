import type { Meta, StoryObj } from "@storybook/react-vite";
import * as React from "react";
import { Apple, Bird } from "lucide-react";
import { ChangeSet, CompareSets, CountObjects } from "../src";

// Count by tapping each picture, then choose the total (Flashtap's story rounds). Counted things take a ring and their number.

const duck = () => <Bird aria-hidden strokeWidth={1.5} />;
const apple = () => <Apple aria-hidden className="text-danger" strokeWidth={1.5} />;

function Count(props: Partial<React.ComponentProps<typeof CountObjects>> & { taps?: number }) {
  const [chosen, setChosen] = React.useState<number | null>(null);
  return (
    <CountObjects
      label="Count the ducks"
      count={5}
      renderThing={duck}
      undoLabel="Undo"
      answers={[4, 5, 6]}
      chosen={chosen}
      onAnswer={setChosen}
      {...props}
    />
  );
}

const meta = { title: "Data/CountObjects", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** A line: the easiest to keep track of. */
export const Line: Story = { render: () => <Count layout="line" /> };

/** A tight group. */
export const Group: Story = { render: () => <Count layout="group" count={7} answers={[6, 7, 8]} /> };

/** A scatter: the same things with room between them, the hardest. */
export const Scatter: Story = { render: () => <Count layout="scatter" count={6} answers={[5, 6, 7]} /> };

/** A ten-frame: two rows of five. */
export const TenFrame: Story = { render: () => <Count layout="ten-frame" count={7} answers={[6, 7, 8]} /> };

/** Hidden after a look, for counting from memory. */
export const Hidden: Story = { render: () => <Count hidden count={5} /> };

/** Which group has more: two groups drawn at one scale, one chosen. */
export const Compare: Story = {
  render: () => (
    <CompareSets
      label="Which has more?"
      sets={[
        { id: "a", count: 3, label: "The red bag", renderThing: apple },
        { id: "b", count: 5, label: "The blue bag", renderThing: apple },
      ]}
      picked="b"
      onPick={() => {}}
      className="max-w-lg"
    />
  ),
};

function Change(props: Partial<React.ComponentProps<typeof ChangeSet>>) {
  const [chosen, setChosen] = React.useState<number | null>(null);
  return (
    <ChangeSet
      label="How many ducks now?"
      start={3}
      change={2}
      renderThing={duck}
      playLabel="Watch"
      describe={(n) => `${n} ducks`}
      answers={[4, 5, 6]}
      chosen={chosen}
      onAnswer={setChosen}
      {...props}
    />
  );
}

/** Three ducks, two more come: Watch runs it a duck at a time, and the total can be chosen once it has been seen. */
export const AddMore: Story = { render: () => <Change /> };

/** Five ducks, two fly away: the things leave from the end of the line. */
export const TakeAway: Story = { render: () => <Change start={5} change={-2} answers={[2, 3, 4]} /> };
