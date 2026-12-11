import type { Meta, StoryObj } from "@storybook/react-vite";
import * as React from "react";
import { Bird } from "lucide-react";
import { ChangeSet } from "../src";

// A set that gains or loses things in front of the child, then the total is chosen (Flashtap's story number sentences).

const duck = () => <Bird aria-hidden strokeWidth={1.5} />;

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

const meta = { title: "Data/ChangeSet", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Three ducks, two more come: Watch runs it a duck at a time, and the total can be chosen once it has been seen. */
export const AddMore: Story = { render: () => <Change /> };

/** Five ducks, two fly away: the things leave from the end of the line. */
export const TakeAway: Story = { render: () => <Change start={5} change={-2} answers={[2, 3, 4]} /> };
