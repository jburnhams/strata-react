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

/** A count the pupil must find: the table grows and rows can be taken away. */
export const GrownRows: Story = {
  render: () => (
    <OpenAnswerBoard
      stimulus={{
        kind: "rubric",
        instruction: "Write every way to make 4 by adding two numbers.",
        input: "slots",
        add_rows: true,
        slots: [{ id: "first" }, { id: "second" }],
      }}
      defaultValue={{
        input: "slots",
        rows: [
          { first: 0, second: 4 },
          { first: 1, second: 3 },
        ],
      }}
      onSubmit={() => {}}
    />
  ),
};

/** A sign and a word, each tapped, on a phone. */
export const SignAndChoice: Story = {
  tags: ["visual-phone"],
  render: () => (
    <OpenAnswerBoard
      stimulus={{
        kind: "rubric",
        instruction: "Compare Ann's 7 with Ben's 5. Choose the sign, then who has more.",
        input: "slots",
        rows: 1,
        slots: [
          { id: "sign", type: "sign" },
          { id: "who", type: "word", choices: ["Ann", "Ben", "the same"] },
        ],
      }}
      defaultValue={{ input: "slots", rows: [{ sign: ">", who: "Ann" }] }}
      onSubmit={() => {}}
    />
  ),
};

/** Symbol keys beside the text box, under a long instruction, on a phone. */
export const SymbolKeys: Story = {
  tags: ["visual-phone"],
  render: () => (
    <OpenAnswerBoard
      stimulus={{
        kind: "rubric",
        instruction:
          "A farmer has three pens with four hens in each. In the morning she counts them one pen at a time, and then all together. Write the number sentence that says how many hens she has, using numbers and signs.",
        input: "text",
        keys: [".", ",", "+", "-", "×", "÷", "<", ">"],
      }}
      defaultValue={{ input: "text", text: "3 × 4 = 12" }}
      onSubmit={() => {}}
    />
  ),
};
