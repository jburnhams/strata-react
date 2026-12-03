import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, within } from "storybook/test";
import { CopyButton } from "../src";

const meta = {
  title: "Actions/CopyButton",
  component: CopyButton,
  args: { text: "Thanks for the quick turnaround. The glaze test fired clean at cone 6." },
} satisfies Meta<typeof CopyButton>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Generated text the person copies out. */
export const Idle: Story = {};

/** Its own words, the same verb through all three. */
export const Link: Story = {
  args: {
    text: "https://example.com/kiln/4",
    labels: { idle: "Copy link", pending: "Copying link…", done: "Link copied" },
  },
};

/** The clipboard refused: the sentence says why and what to do, beside the button. */
export const Refused: Story = {
  play: async ({ canvasElement }) => {
    const original = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
    try {
      await userEvent.click(within(canvasElement).getByRole("button", { name: /Copy text/ }));
      await expect((await within(canvasElement).findAllByText(/needs a secure connection/))[1]).toBeVisible();
    } finally {
      Object.defineProperty(navigator, "clipboard", { value: original, configurable: true });
    }
  },
};
