import type { Meta, StoryObj } from "@storybook/react-vite";
import * as React from "react";
import { ChoiceGrid, FEELINGS, FEELING_WORDS, FeelingFace, type Feeling } from "../src";

// Faces for "how did they feel?" (Flashtap's story rounds): eight plain faces, then a round of three in a ChoiceGrid.

const meta = { title: "Data/FeelingFace", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** All eight, as a person looks them over: the feeling's word under each. */
export const All: Story = {
  render: () => (
    <ul className="grid max-w-3xl grid-cols-4 gap-6">
      {FEELINGS.map((f) => (
        <li key={f} className="grid justify-items-center gap-2">
          <span className="block size-24">
            <FeelingFace feeling={f} />
          </span>
          <span className="type-body">{FEELING_WORDS[f]}</span>
        </li>
      ))}
    </ul>
  ),
};

function Round({ states = {} }: { states?: Partial<Record<Feeling, "wrong" | "right">> }) {
  const [chosen, setChosen] = React.useState(states);
  const items: Feeling[] = ["happy", "worried", "sad"];
  return (
    <ChoiceGrid
      label="How did the duck feel when the bag was lost?"
      items={items}
      itemKey={(f) => f}
      itemLabel={(f) => FEELING_WORDS[f]}
      renderPicture={(f) => <FeelingFace feeling={f} className="size-[1em]" />}
      state={(f) => chosen[f] ?? "open"}
      marks={{ wrong: "Not this one", right: "Right", answer: "This one" }}
      onChoose={(f) => setChosen((s) => ({ ...s, [f]: f === "sad" ? "right" : "wrong" }))}
      size="lg"
      columns={3}
    />
  );
}

/** As the choices of a round: three faces, none tried. */
export const AsChoices: Story = { render: () => <Round /> };

/** The same round once answered: the wrong face greyed and the right one shown. */
export const Answered: Story = { render: () => <Round states={{ worried: "wrong", sad: "right" }} /> };
