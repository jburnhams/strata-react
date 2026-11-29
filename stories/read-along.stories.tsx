import type { Meta, StoryObj } from "@storybook/react-vite";
import { ReadAlong } from "../src";

// A run read aloud a part at a time, each lit as it is said, then the gap left lit and pulsing (Flashtap's Missing
// number and Missing day). The reading is the app's (useReadAloud); these stories fix where it is.

const numbers = ["4", "5", "?", "7", "8"].map((text, i) => ({ key: `p${i}`, text }));
const days = ["?", "Monday", "Tuesday", "Wednesday"].map((text, i) => ({ key: `p${i}`, text }));

const meta = {
  title: "Data/ReadAlong",
  component: ReadAlong,
  parameters: { layout: "padded" },
  args: { parts: numbers, label: "4, 5, missing, 7, 8", className: "type-picture" },
} satisfies Meta<typeof ReadAlong>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Before it is read: the run as plain text. */
export const Quiet: Story = {};

/** Being read: the part said now is lit. */
export const Reading: Story = { args: { reading: "p1" } };

/** Read: the gap stays lit and swells over and over (still here, as animations are frozen in a screenshot), and the run is a button to hear it again. */
export const Target: Story = { args: { target: "p2", onPress: () => {} } };

/** Words: a run of days, as a title. */
export const Days: Story = {
  args: { parts: days, label: "missing, Monday, Tuesday, Wednesday", className: "type-title", reading: "p2" },
};
