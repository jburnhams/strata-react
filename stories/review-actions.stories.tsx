import type { Meta, StoryObj } from "@storybook/react-vite";
import { ReviewActions } from "../src";

// What a person can decide about one asset of a library, from where it stands.

const meta = {
  title: "Actions/ReviewActions",
  component: ReviewActions,
  parameters: { layout: "padded" },
  args: { label: "Decide about chair", status: "candidate", onDecide: () => Promise.resolve() },
} satisfies Meta<typeof ReviewActions>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Nobody has decided yet. */
export const Waiting: Story = {};

/** In use, but another answers for its name. */
export const Approved: Story = { args: { status: "approved" } };

/** Already the one its name is answered with. */
export const Preferred: Story = { args: { status: "approved", preferred: true } };

/** Turned down: it waits again before it can be approved. */
export const Rejected: Story = { args: { status: "rejected" } };

/** A newer one took its place. */
export const Superseded: Story = { args: { status: "superseded" } };
