import type { Meta, StoryObj } from "@storybook/react-vite";
import { OpenAnswerBoard } from "../src/components/open-answer";

// Own-choice and open answers (the `rubric-marker` MEP component).

const meta = { title: "Exercises/OpenAnswerBoard", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const q = "Does the story add or take away?";

/** Two picture-free choices. */
export const Choices: Story = {
  render: () => (
    <OpenAnswerBoard
      stimulus={{ kind: "rubric", instruction: q, input: "choice", choices: ["adds", "takes away"] }}
      onSubmit={() => {}}
    />
  ),
};

/** Speaking, with typing as the other way, on a phone. */
export const SpeakOrType: Story = {
  tags: ["visual-phone"],
  render: () => (
    <OpenAnswerBoard
      stimulus={{ kind: "rubric", instruction: "Why will one child have no napkin?", input: "speech" }}
      renderSpeech={() => <span className="type-body-sm">Microphone</span>}
      onSubmit={() => {}}
    />
  ),
};

/** A table of blanks for several ways. */
export const Table: Story = {
  render: () => (
    <OpenAnswerBoard
      stimulus={{
        kind: "rubric",
        instruction: "Write two ways to make 10.",
        input: "slots",
        rows: 2,
        slots: [{ id: "first" }, { id: "second" }],
      }}
      onSubmit={() => {}}
    />
  ),
};

/** A physical task and a private question. */
export const DoneAndPrivate: Story = {
  render: () => (
    <OpenAnswerBoard
      stimulus={{ kind: "rubric", instruction: "Clap three times.", input: "completion", private: true }}
      privacyGuaranteed
    />
  ),
};

/** Right. */
export const Correct: Story = {
  render: () => (
    <OpenAnswerBoard
      stimulus={{ kind: "rubric", instruction: q, input: "choice", choices: ["adds", "takes away"] }}
      verdict={{ status: "correct", feedback: "The story adds." }}
    />
  ),
};

/** A hint after a miss. */
export const Hint: Story = {
  render: () => (
    <OpenAnswerBoard
      stimulus={{ kind: "rubric", instruction: "What colour are the shorts?", input: "text" }}
      verdict={{ status: "incorrect", feedback: "Have another look." }}
    />
  ),
};
