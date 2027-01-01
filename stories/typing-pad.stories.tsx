import type { Meta, StoryObj } from "@storybook/react-vite";
import { ExerciseBoard, Field, Input, TypingPad, largestNumber } from "../src";

const meta = { title: "Data/TypingPad", parameters: { layout: "padded" }, tags: ["visual-wide"] } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const small = { kind: "missing_equation", left: 3, op: "+", right: null, result: 7 };
const big = { kind: "missing_equation", left: 30, op: "+", right: null, result: 72 };

/** Small numbers: one press on the line fills the box. */
export const NumberLine: Story = {
  render: () => (
    <TypingPad largest={largestNumber(small)}>
      <ExerciseBoard stimulus={small} onSubmit={() => undefined} />
    </TypingPad>
  ),
};

/** Bigger numbers: a pad of digits. */
export const Digits: Story = {
  render: () => (
    <TypingPad largest={largestNumber(big)}>
      <ExerciseBoard stimulus={big} onSubmit={() => undefined} />
    </TypingPad>
  ),
};

/** A word. */
export const Letters: Story = {
  render: () => (
    <TypingPad>
      <Field label="Answer">
        <Input />
      </Field>
    </TypingPad>
  ),
};
