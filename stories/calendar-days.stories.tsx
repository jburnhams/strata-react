import type { Meta, StoryObj } from "@storybook/react-vite";
import { CalendarDaysBoard, type CalendarDaysStimulus } from "../src/components/calendar-days";

// Days, months, seasons and dates, against a stated date.

const meta = { title: "Data/CalendarDays", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const q = (op: string, prompt: string, more: Partial<CalendarDaysStimulus> = {}): CalendarDaysStimulus => ({
  kind: "calendar_days",
  op,
  prompt,
  instruction: prompt,
  open: false,
  calendar: null,
  ask: null,
  unit: null,
  ...more,
});
const relative = q("relative", "Today is Thursday. What day was the day before yesterday?", {
  wheel: { highlight: "Thursday" },
});
const read = q("read_date", "Which date is marked, and what day is it?", {
  calendar: { view: "month", year: 2018, marks: ["2018-05-17"] },
});

/** Weekday buttons with today lit. */
export const Relative: Story = { render: () => <CalendarDaysBoard stimulus={relative} onSubmit={() => undefined} /> };
/** A marked date, on a phone. */
export const ReadDate: Story = { tags: ["visual-phone"], render: () => <CalendarDaysBoard stimulus={read} /> };
/** A month with two marks and the number pad. */
export const Span: Story = {
  render: () => (
    <CalendarDaysBoard
      stimulus={q("span", "How many days are between 3 June and 8 June?", {
        ask: "days_between",
        calendar: { view: "month", year: 2018, marks: ["2018-06-03", "2018-06-08"] },
      })}
      value={{ answer: 4, events: [] }}
      verdict={{ correct: true, score: 1 }}
    />
  ),
};
/** Months into seasons, some placed. */
export const Seasons: Story = {
  render: () => (
    <CalendarDaysBoard
      stimulus={q("season_of", "Put each month into its season.", { ask: "all" })}
      value={{ answer: { winter: [12, 1], spring: [3] }, events: [] }}
    />
  ),
};
/** A three-week strip. */
export const DaysLeft: Story = {
  render: () => (
    <CalendarDaysBoard
      stimulus={q("days_left", "Today is 10 June. How many days until 24 June?", {
        calendar: {
          view: "week_strip",
          year: 2018,
          marks: ["2018-06-10", "2018-06-24"],
          start: "2018-06-04",
          weeks: 3,
        },
      })}
    />
  ),
};
/** Ordering. */
export const Order: Story = {
  render: () => (
    <CalendarDaysBoard stimulus={q("order", "Put these in order.", { items: ["Wednesday", "Monday", "Tuesday"] })} />
  ),
};
/** Which months have how many days. */
export const Lengths: Story = {
  render: () => (
    <CalendarDaysBoard
      stimulus={q("group_by_length", "Which months have 31 days, which 30, and which is the shortest?")}
    />
  ),
};
/** Marked wrong. */
export const Wrong: Story = {
  render: () => (
    <CalendarDaysBoard
      stimulus={relative}
      value={{ answer: "Saturday", events: [] }}
      verdict={{ correct: false, score: 0, feedback: "Count back, not forwards." }}
    />
  ),
};
