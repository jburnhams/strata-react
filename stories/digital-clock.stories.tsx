import type { Meta, StoryObj } from "@storybook/react-vite";
import { DigitalClock } from "../src";

// A digital clock: seven segments, flip tiles or plain figures; 12- or 24-hour, with am and pm when asked.

const meta = {
  title: "Data/DigitalClock",
  component: DigitalClock,
  parameters: { layout: "padded" },
  args: { hours: 3, minutes: 45 },
} satisfies Meta<typeof DigitalClock>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Seven segments, the unlit ones faint: an alarm clock. */
export const Segments: Story = {};

/** A 24-hour time keeps its leading zero. */
export const TwentyFourHour: Story = { args: { hours: 9, minutes: 5, hour12: false } };

/** Am and pm after a 12-hour time, with seconds. */
export const PeriodAndSeconds: Story = { args: { hours: 15, minutes: 45, seconds: 9, period: true } };

/** Flip tiles. */
export const Flip: Story = { args: { face: "flip", hours: 21, minutes: 30, period: true } };

/** Plain figures, as on a phone. */
export const Plain: Story = { args: { face: "plain", hours: 12, minutes: 0, period: true } };

/** Sizes: every face fills its width. */
export const Sizes: Story = {
  render: (args) => (
    <div className="grid gap-4">
      {(["segments", "flip", "plain"] as const).map((face) => (
        <div key={face} className="flex items-end gap-6">
          <DigitalClock {...args} face={face} className="w-24" />
          <DigitalClock {...args} face={face} />
          <DigitalClock {...args} face={face} className="w-80" />
        </div>
      ))}
    </div>
  ),
  args: { hours: 11, minutes: 58 },
};
