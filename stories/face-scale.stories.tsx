import type { Meta, StoryObj } from "@storybook/react-vite";
import * as React from "react";
import { FaceScale, type FaceScaleProps } from "../src";

// Three faces to say how something was (Flashtap's rating at the end of a story round): one tap picks, another face
// changes it, and no face is right or wrong.

const steps: FaceScaleProps["steps"] = [
  { value: 1, word: "Liked it" },
  { value: 0, word: "It was all right" },
  { value: -1, word: "Did not like it" },
];

function Rate(props: Partial<FaceScaleProps>) {
  const [value, setValue] = React.useState<number | null>(props.value ?? null);
  return <FaceScale label="How was that one?" steps={steps} {...props} value={value} onChange={setValue} />;
}

const meta = { title: "Data/FaceScale", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Nothing chosen yet: the faces can be left alone. */
export const Open: Story = { render: () => <Rate /> };

/** A face chosen: the primary border and a tick, never the colour of a right answer. */
export const Chosen: Story = { render: () => <Rate value={0} /> };

/** The choice is being stored: it stays drawn and the faces cannot be pressed. */
export const Saving: Story = { render: () => <Rate value={1} saving /> };

/** The round is over: still, named, not pressable. */
export const Disabled: Story = { render: () => <Rate value={-1} disabled /> };

/** On a phone: three faces still share one row. */
export const Phone: Story = { tags: ["visual-phone"], render: () => <Rate value={1} /> };
