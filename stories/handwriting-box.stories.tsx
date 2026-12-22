import type { Meta, StoryObj } from "@storybook/react-vite";
import { HandwritingBox } from "../src";

const meta = {
  title: "Exercises/HandwritingBox",
  component: HandwritingBox,
  args: { kind: "numbers", label: "Write the missing number", onUse: () => {} },
} satisfies Meta<typeof HandwritingBox>;

export default meta;

export const Empty: StoryObj<typeof meta> = {};
