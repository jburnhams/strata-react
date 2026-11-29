import type { Meta, StoryObj } from "@storybook/react-vite";
import { ClockFace } from "../src";

// One time on an analogue clock (Flashtap's clock rounds): the hour hand short and dark, the minute hand long and in
// the primary colour, the hour hand part way to the next number as the minutes pass.

const meta = {
  title: "Data/ClockFace",
  component: ClockFace,
  parameters: { layout: "padded" },
  args: { hours: 3, minutes: 0 },
} satisfies Meta<typeof ClockFace>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Three o'clock: both hands on numbers. */
export const OClock: Story = {};

/** Half past three: the hour hand half way from 3 to 4. */
export const HalfPast: Story = { args: { minutes: 30 } };

/** Quarter to four: the hour hand nearly on the 4, so it reads as "to four". */
export const QuarterTo: Story = { args: { minutes: 45 } };

/** Twenty-five past ten, a five-minute time. */
export const FiveMinutes: Story = { args: { hours: 10, minutes: 25 } };

/** Only 12, 3, 6 and 9: a harder step, read from the hour marks. */
export const Quarters: Story = { args: { hours: 7, minutes: 15, numbers: "quarters" } };

/** No numbers and no minute marks: the hardest step. */
export const Bare: Story = { args: { hours: 8, minutes: 40, numbers: "none", minuteMarks: false } };

/** Sizes: the clock fills its width, numbers and all. */
export const Sizes: Story = {
  render: (args) => (
    <div className="flex items-end gap-6">
      <ClockFace {...args} className="w-24" />
      <ClockFace {...args} />
      <ClockFace {...args} className="w-80" />
    </div>
  ),
  args: { hours: 11, minutes: 55 },
};
