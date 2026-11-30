import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { clockWords, DigitalClock, SetClock, type ClockTime, type SetClockProps } from "../src";

// A clock whose hands are moved to a time (key stage 1: "draw the hands on a clock face to show these times"): press
// or drag anywhere on the face and the nearer hand goes there; arrows step the focused hand; the hands are geared.

function Demo(props: Omit<SetClockProps, "value" | "onChange"> & { start?: ClockTime; readout?: boolean }) {
  const { start = { hours: 12, minutes: 0 }, readout = false, ...rest } = props;
  const [time, setTime] = useState(start);
  return (
    <div className="grid justify-items-center gap-3">
      <SetClock {...rest} value={time} onChange={setTime} />
      <p className="type-body">{clockWords(time.hours, time.minutes)}</p>
      {readout && <DigitalClock hours={time.hours} minutes={time.minutes} className="w-32" />}
    </div>
  );
}

const meta = {
  title: "Data/SetClock",
  component: Demo,
  parameters: { layout: "padded" },
} satisfies Meta<typeof Demo>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Twelve o'clock, ready to be set; the minute hand snaps to five minutes. */
export const FiveMinutes: Story = {};

/** Halves only, and the digits under the clock as a cue, changing as the hands move. */
export const HalfHours: Story = { args: { step: 30, readout: true, start: { hours: 3, minutes: 30 } } };

/** The railway face, set to the minute. */
export const Railway: Story = { args: { face: "railway", step: 1, start: { hours: 10, minutes: 9 } } };

/** Answered: the hands stay where they are. */
export const Disabled: Story = { args: { isDisabled: true, start: { hours: 3, minutes: 45 } } };
