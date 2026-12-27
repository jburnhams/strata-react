import type { Meta, StoryObj } from "@storybook/react-vite";
import { MonthCalendar, type MonthCalendarItem } from "../src";

const items = new Map<string, MonthCalendarItem[]>([
  ["2025-03-04", [{ id: "a", text: "Theatre", tone: "solid", state: "confirmed" }]],
  [
    "2025-03-12",
    [
      { id: "b", text: "Train north", tone: "solid", state: "confirmed" },
      { id: "c", text: "Lunch", tone: "dashed", state: "possible" },
      { id: "d", text: "Museum", tone: "dashed", state: "possible" },
      { id: "e", text: "Dinner", tone: "dashed", state: "possible" },
    ],
  ],
  ["2025-03-21", [{ id: "f", text: "Dentist, a very long title", tone: "quiet", state: "future" }]],
]);

const meta = {
  title: "Data/MonthCalendar",
  component: MonthCalendar,
  args: { label: "What happened in March 2025", month: "2025-03", items, today: "2025-03-18" },
} satisfies Meta<typeof MonthCalendar>;
export default meta;

export const Month: StoryObj<typeof meta> = { args: { selected: "2025-03-12" } };
export const Empty: StoryObj<typeof meta> = { args: { items: new Map() } };
export const Phone: StoryObj<typeof meta> = { tags: ["visual-phone"] };
