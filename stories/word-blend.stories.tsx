import type { Meta, StoryObj } from "@storybook/react-vite";
import { Fish, Ship } from "lucide-react";
import { WordBlend, type BlendSegment } from "../src";

// A word shown as its sounds, each in a box (Flashtap's story rounds, phonics).

const ship: BlendSegment[] = [
  { id: "1", grapheme: "sh" },
  { id: "2", grapheme: "i" },
  { id: "3", grapheme: "p" },
];
const choices = [
  { id: "ship", label: "ship", picture: <Ship aria-hidden className="size-12" strokeWidth={1.5} /> },
  { id: "fish", label: "fish", picture: <Fish aria-hidden className="size-12" strokeWidth={1.5} /> },
];
const marks = { picked: "Chosen" };

const meta = { title: "Data/WordBlend", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Tap each sound to hear it. */
export const Tap: Story = {
  render: () => (
    <WordBlend label="Read the word" word="ship" segments={ship} mode="tap" choices={choices} marks={marks} />
  ),
};

/** Slide to blend: the thumb at the start. */
export const Slide: Story = {
  render: () => (
    <WordBlend label="Read the word" word="ship" segments={ship} mode="slide" slideLabel="Slide to blend" />
  ),
};

/** Read: nothing is said; the child reads and chooses the picture. */
export const Read: Story = {
  render: () => (
    <WordBlend label="Read the word" word="ship" segments={ship} mode="read" choices={choices} marks={marks} />
  ),
};

/** A tricky word: dashed, not decoded by its sounds. */
export const Tricky: Story = {
  render: () => (
    <WordBlend label="Read the word" word="the" segments={[{ id: "1", grapheme: "the", tricky: true }]} mode="tap" />
  ),
};
