import type { Meta, StoryObj } from "@storybook/react-vite";
import { ValueView } from "../src";

const meta = {
  title: "Data/ValueView",
  component: ValueView,
  decorators: [
    (Story) => (
      <div className="max-w-xl">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ValueView>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A reply: the text first, how it was made folded away. */
export const Reply: Story = {
  args: {
    value: {
      text: "The glaze fired clean at cone 6.\nNo crawling on the rim.",
      model: "claude-sonnet-5-5",
      cost: 0.0042,
      tokens: 312,
    },
  },
};

/** A structured answer: the fields of `json` read as the output's own. */
export const Structured: Story = {
  args: {
    value: {
      json: {
        verdict: "pass",
        confidence: 0.8213,
        reasons: ["clean surface", "even colour"],
        flags: [],
        reviewed: false,
      },
      model: "m-1",
      latency: 2.4,
    },
  },
};

/** Blind: nothing that names the model. */
export const Blind: Story = { args: { blind: true, value: { text: "Pass.", model: "secret-model", tokens: 12 } } };

/** Nested records numbered, and past the depth limit a code block. */
export const Nested: Story = {
  args: {
    value: {
      pieces: [
        { name: "Bowl", fired: true, notes: { glaze: "celadon" } },
        { name: "Jug", fired: false, notes: null },
      ],
      deep: { a: { b: { c: { d: 1 } } } },
    },
  },
};
