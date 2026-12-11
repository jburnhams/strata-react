import type { Meta, StoryObj } from "@storybook/react-vite";
import { ReadAlong } from "../src";

// A run read aloud a part at a time, each lit as it is said, then the gap left lit and pulsing (Flashtap's Missing
// number and Missing day). The reading is the app's (useReadAloud); these stories fix where it is.

const numbers = ["4", "5", "?", "7", "8"].map((text, i) => ({ key: `p${i}`, text }));
const days = ["?", "Monday", "Tuesday", "Wednesday"].map((text, i) => ({ key: `p${i}`, text }));

const meta = {
  title: "Data/ReadAlong",
  component: ReadAlong,
  parameters: { layout: "padded" },
  args: { parts: numbers, label: "4, 5, missing, 7, 8", className: "type-picture" },
} satisfies Meta<typeof ReadAlong>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Before it is read: the run as plain text. */
export const Quiet: Story = {};

/** Being read: the part said now is lit. */
export const Reading: Story = { args: { reading: "p1" } };

/** Read: the gap stays lit and swells over and over (still here, as animations are frozen in a screenshot), and the run is a button to hear it again. */
export const Target: Story = { args: { target: "p2", onPress: () => {} } };

/** Words: a run of days, as a title. */
export const Days: Story = {
  args: { parts: days, label: "missing, Monday, Tuesday, Wednesday", className: "type-title", reading: "p2" },
};

// Issue #528 (Flashtap's story rounds): a sentence with a word left out, and a sentence to tap a word of.
const sentence = ["The", "duck", "ran", "home"].map((text, i) => ({ key: `w${i}`, text }));
const gapped = sentence.map((p) => (p.key === "w1" ? { ...p, text: null, gap: true } : p));

/** A gap: the missing word is a box with a sound icon, never a blank, pulsing as the target. */
export const Gap: Story = {
  args: { parts: gapped, label: "The, missing, ran home", className: "type-title", target: "w1" },
};

/** Answered: the completed sentence said whole, the word in the gap lit as it is said. */
export const GapFilled: Story = {
  args: {
    parts: gapped.map((p) => (p.key === "w1" ? { ...p, text: "duck" } : p)),
    label: "The duck ran home",
    className: "type-title",
    reading: "w1",
  },
};

/** A listening round: the words are bars, the gap its icon; the names stay for a screen reader. */
export const HiddenWords: Story = {
  args: { parts: gapped, label: "The, missing, ran home", className: "type-title", hideText: true, target: "w1" },
};

/** Tap a word ("tap the longest word"): each part a button, one tried and wrong (neutral, with its word). */
export const TapWord: Story = {
  args: {
    parts: sentence,
    label: "Tap the longest word",
    className: "type-title",
    onChoosePart: () => {},
    partState: (k: string) => (k === "w0" ? "wrong" : "open"),
    marks: { wrong: "Not this one", right: "Right", answer: "This one" },
  },
};

/** Tap a word, answered: the right word shown, the rest stopped. */
export const TapWordRight: Story = {
  args: {
    parts: sentence,
    label: "Tap the longest word",
    className: "type-title",
    onChoosePart: () => {},
    partState: (k: string) => (k === "w1" ? "right" : "open"),
    marks: { wrong: "Not this one", right: "Right", answer: "This one" },
  },
};
