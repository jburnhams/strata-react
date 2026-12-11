import type { Meta, StoryObj } from "@storybook/react-vite";
import * as React from "react";
import { Anchor, Apple, Feather, Key, Ship } from "lucide-react";
import { SortBins } from "../src";

// Things sorted into labelled bins, or shared out equally (Flashtap's story rounds). The placement is the app's; these keep it in state.

const icon = (I: typeof Apple) => <I aria-hidden className="size-8" strokeWidth={1.5} />;
const items = [
  { id: "boat", label: "boat", picture: icon(Ship) },
  { id: "feather", label: "feather", picture: icon(Feather) },
  { id: "key", label: "key", picture: icon(Key) },
  { id: "anchor", label: "anchor", picture: icon(Anchor) },
];
const bins = [
  { id: "float", label: "Floats" },
  { id: "sink", label: "Sinks" },
];
const answer = { boat: "float", feather: "float", key: "sink", anchor: "sink" };

function Round({
  initial = {},
  ...rest
}: { initial?: Record<string, string> } & Partial<React.ComponentProps<typeof SortBins>>) {
  const [placed, setPlaced] = React.useState(initial);
  return (
    <SortBins
      label="Sort the things that float"
      items={items}
      bins={bins}
      placed={placed}
      onPlace={(i, b) =>
        setPlaced((p) => {
          const { [i]: _gone, ...others } = p;
          return b === null ? others : { ...others, [i]: b };
        })
      }
      answer={answer}
      marks={{ held: "Picked up", pile: "Left to sort" }}
      check={{ label: "Check", onCheck: () => {} }}
      {...rest}
    />
  );
}

const meta = { title: "Data/SortBins", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** At the start: everything in the pile. */
export const Start: Story = { render: () => <Round /> };

/** Part sorted, each bin with its count. */
export const Sorted: Story = { render: () => <Round initial={{ boat: "float", key: "sink", anchor: "sink" }} /> };

/** Counts off, for an early counting round. */
export const NoCounts: Story = { render: () => <Round showCount={false} initial={{ boat: "float" }} /> };

/** Sharing out: right when every bin holds the same, whichever things they hold. */
export const EqualShare: Story = {
  render: () => (
    <Round
      equalShare
      answer={undefined}
      bins={[
        { id: "a", label: "Mia" },
        { id: "b", label: "Sam" },
      ]}
      initial={{ boat: "a", feather: "b" }}
    />
  ),
};

/** On a phone. */
export const Phone: Story = {
  tags: ["visual-phone"],
  render: () => <Round initial={{ boat: "float", key: "sink" }} />,
};
