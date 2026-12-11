import type { Meta, StoryObj } from "@storybook/react-vite";
import * as React from "react";
import { SentenceBuilder, orderOf, type SentenceTile } from "../src";

// Word tiles put in order to build a sentence (Flashtap's story rounds): PlaceBoard's word tiles with a capital letter
// and a full stop as tiles of their own. The app owns the placement and judges the order; these keep it in state.

const tiles: SentenceTile[] = [
  { key: "w2", text: "ran" },
  { key: "w0", text: "the" },
  { key: "w3", text: "home" },
  { key: "w1", text: "duck" },
];
const marks = { held: "Picked up", right: "Right", wrong: "Not yet" };

function Round({
  initial = {},
  capital,
  stop,
  checked,
}: {
  initial?: Record<string, string>;
  capital?: boolean;
  stop?: boolean;
  checked?: boolean;
}) {
  const [placement, setPlacement] = React.useState<Record<string, string | undefined>>(initial);
  const count = tiles.length + (capital ? 1 : 0) + (stop ? 1 : 0);
  const order = orderOf(placement, count);
  return (
    <SentenceBuilder
      label="Build the sentence you heard"
      tiles={tiles}
      capital={capital}
      stop={stop}
      placement={placement}
      onMove={(tile, slot) => setPlacement((p) => ({ ...p, [tile]: slot ?? undefined }))}
      onSay={() => {}}
      onSayWord={() => {}}
      check={{ label: "Check", onCheck: () => {} }}
      slotState={
        checked ? (i) => (order[i] === ["capital", "w0", "w1", "w2", "w3", "stop"][i] ? "right" : "wrong") : undefined
      }
      marks={marks}
      locked={checked}
    />
  );
}

const meta = { title: "Data/SentenceBuilder", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Four words in the pile, four empty slots, the Check greyed. */
export const Empty: Story = { render: () => <Round /> };

/** Half built: two words placed, the pile keeping their gaps. */
export const HalfBuilt: Story = { render: () => <Round initial={{ w0: "slot-0", w1: "slot-1" }} /> };

/** With a capital letter and a full stop to place as well. */
export const WithCapitalAndStop: Story = { render: () => <Round capital stop /> };

/** Checked: each slot marked, wrong neutral. */
export const Checked: Story = {
  render: () => (
    <Round
      capital
      stop
      checked
      initial={{ capital: "slot-0", w0: "slot-1", w1: "slot-2", w3: "slot-3", w2: "slot-4", stop: "slot-5" }}
    />
  ),
};

/** On a phone: the words wrap as words do. */
export const Phone: Story = { tags: ["visual-phone"], render: () => <Round capital stop /> };
