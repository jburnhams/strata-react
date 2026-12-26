import type { Meta, StoryObj } from "@storybook/react-vite";
import { HoldToConfirmButton } from "../src/game";

const meta = {
  title: "Game/HoldToConfirmButton",
  component: HoldToConfirmButton,
  parameters: { layout: "padded" },
  args: {
    label: "Exit to games",
    holdingLabel: "Keep holding…",
    onConfirm: () => undefined,
  },
} satisfies Meta<typeof HoldToConfirmButton>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Compact: Story = { args: { size: "sm", label: "Exit" } };
export const Primary: Story = { args: { variant: "default", label: "Hold to reset" } };
export const Disabled: Story = { args: { disabled: true } };
