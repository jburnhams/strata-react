import type { Meta, StoryObj } from "@storybook/react-vite";
import * as React from "react";
import { CloudRain, Footprints, Shirt, Snowflake } from "lucide-react";
import { MatchPairs, type MatchPair } from "../src";

// Two columns of cards joined in pairs (Flashtap's cause and effect, problem and fix). The pairs are the app's; these keep them in state.

const icon = (I: typeof CloudRain) => <I aria-hidden className="size-8" strokeWidth={1.5} />;
const left = [
  { id: "rain", label: "It rained all night", picture: icon(CloudRain) },
  { id: "cold", label: "The wind was cold", picture: icon(Snowflake) },
];
const right = [
  { id: "wet", label: "The path was wet", picture: icon(Footprints) },
  { id: "coat", label: "Mia put on her coat", picture: icon(Shirt) },
  { id: "decoy", label: "The bell rang" },
];
const answer = { rain: "wet", cold: "coat" };

function Round({
  initial = [],
  ...rest
}: { initial?: MatchPair[] } & Partial<React.ComponentProps<typeof MatchPairs>>) {
  const [pairs, setPairs] = React.useState<MatchPair[]>(initial);
  return (
    <MatchPairs
      label="Match each cause to its effect"
      left={left}
      right={right}
      pairs={pairs}
      onJoin={(p) => setPairs((q) => [...q, p])}
      onUndo={(p) => setPairs((q) => q.filter((x) => x !== p))}
      answer={answer}
      marks={{ held: "Picked up" }}
      check={{ label: "Check", onCheck: () => {} }}
      {...rest}
    />
  );
}

const meta = { title: "Data/MatchPairs", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** At the start: nothing joined, a decoy on the right. */
export const Start: Story = { render: () => <Round /> };

/** One pair joined: the same number on both cards. */
export const Joined: Story = { render: () => <Round initial={[{ left: "rain", right: "wet" }]} /> };

/** Both pairs joined. */
export const AllJoined: Story = {
  render: () => (
    <Round
      initial={[
        { left: "rain", right: "wet" },
        { left: "cold", right: "coat" },
      ]}
    />
  ),
};

/** Each join is judged as it is made: a wrong one springs back. */
export const Immediate: Story = { tags: ["no-visual"], render: () => <Round immediate /> };

/** Rows, for a phone. */
export const Phone: Story = {
  tags: ["visual-phone"],
  render: () => <Round layout="rows" initial={[{ left: "rain", right: "wet" }]} />,
};
