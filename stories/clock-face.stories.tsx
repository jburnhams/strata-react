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

/** The minutes written round the rim, for reading five minutes. */
export const MinuteNumbers: Story = { args: { hours: 4, minutes: 35, minuteNumbers: true } };

/** Roman numerals on the teaching clock: IIII at four, as dials write it. */
export const RomanNumerals: Story = { args: { hours: 9, minutes: 50, numerals: "roman" } };

/** The Swiss railway clock: bars for marks, tapered bar hands, the red disc on the second hand. */
export const Railway: Story = { args: { face: "railway", hours: 10, minutes: 9, seconds: 36 } };

/** A classic dial: Roman numerals, a minute track between two rings, Breguet hands. */
export const Classic: Story = { args: { face: "classic", hours: 10, minutes: 9 } };

/** Bauhaus: fine numerals and ticks, stick hands, a fine second hand in the accent. */
export const Bauhaus: Story = { args: { face: "bauhaus", hours: 10, minutes: 9, seconds: 30 } };

/** A pilot's watch: a triangle at 12, bold numerals, the minutes round the rim, sword hands. */
export const Aviator: Story = { args: { face: "aviator", hours: 10, minutes: 9 } };

/** Modern: dots for the hours, rounded baton hands, no rim. */
export const Modern: Story = { args: { face: "modern", hours: 10, minutes: 9 } };

/** Minimal: the hands alone, on a thin rim. */
export const Minimal: Story = { args: { face: "minimal", hours: 10, minutes: 9 } };
