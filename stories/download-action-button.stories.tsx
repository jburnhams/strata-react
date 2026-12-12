import type { Meta, StoryObj } from "@storybook/react-vite";
import { DownloadActionButton } from "../src";

const meta = {
  title: "Actions/DownloadActionButton",
  component: DownloadActionButton,
  parameters: { layout: "padded" },
  args: {
    getUrl: () => "/api/still?at=12.5",
    fallbackName: "still.png",
    labels: { idle: "Export still", pending: "Exporting…", done: "Exported" },
  },
} satisfies Meta<typeof DownloadActionButton>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Default idle state, shown with both custom export labels and default download labels. */
export const Idle: Story = {
  render: (args) => (
    <div className="flex flex-wrap items-center gap-3">
      <DownloadActionButton {...args} />
      <DownloadActionButton getUrl={() => "/api/export.zip"} fallbackName="export.zip" />
    </div>
  ),
};

/** Disabled state when no target resource or frame is available to download. */
export const Disabled: Story = {
  args: { disabled: true },
};
