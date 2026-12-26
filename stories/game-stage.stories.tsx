import type { Meta, StoryObj } from "@storybook/react-vite";
import { IgnifxStage } from "../src/game";

const meta = {
  title: "Game/IgnifxStage",
  component: IgnifxStage,
  parameters: { layout: "padded" },
  args: {
    label: "BoingBox",
    setup: () => undefined,
  },
} satisfies Meta<typeof IgnifxStage>;
export default meta;
type Story = StoryObj<typeof meta>;

export const WebGpuUnavailable: Story = {
  args: {
    webgpuAvailable: false,
    className: "max-w-xl",
  },
};

export const CustomFallback: Story = {
  args: {
    webgpuAvailable: false,
    fallback: <p className="type-body text-muted-foreground">Try Chrome, Edge, Safari or Firefox to play BoingBox.</p>,
    className: "max-w-xl",
  },
};

export const Playground3DFallback: Story = {
  args: {
    label: "Physics Playground 3D",
    webgpuAvailable: false,
    className: "max-w-xl",
  },
};

export const WithOverlay: Story = {
  args: {
    webgpuAvailable: true,
    overlay: (
      <div className="flex items-start justify-between p-4">
        <span className="rounded-pill bg-card px-3 py-1 type-label text-foreground">Score 42</span>
      </div>
    ),
    className: "h-72 max-w-xl",
  },
  tags: ["no-visual"],
};
