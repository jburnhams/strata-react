import type { Meta, StoryObj } from "@storybook/react-vite";
import { InputRequestNotice } from "../src";

// The three outcomes of a request for input. A cancelled request is a warning, not a failure: nothing broke, but
// the call may have done part of its work, so the notice says what to check before running it again.

const meta = {
  title: "Feedback/InputRequestNotice",
  component: InputRequestNotice,
  parameters: { layout: "padded" },
  args: { tool: "send_invoice", inputs: ["confirm"], outcome: "cancelled" },
  decorators: [(Story) => <div className="max-w-xl">{<Story />}</div>],
} satisfies Meta<typeof InputRequestNotice>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The request is open: the call waits for a person. */
export const Waiting: Story = { args: { outcome: "waiting" } };

/** Someone answered and the call ran again with the answers. */
export const Answered: Story = { args: { outcome: "answered", inputs: ["confirm", "email"] } };

/** No one answered, so the call was cancelled. The one that matters: the words say what to check. */
export const Cancelled: Story = { args: { outcome: "cancelled", inputs: ["confirm", "email", "reason"] } };
