import type { Meta, StoryObj } from "@storybook/react-vite";
import { YearCalendar, yearDays } from "../src";

const values = new Map(yearDays(2025).days.flatMap((d, i) => (i % 3 ? [[d, (i * 37) % 90] as const] : [])));

const meta = {
  title: "Data/YearCalendar",
  component: YearCalendar,
  args: { label: "Distance each day of 2025", year: 2025, values, formatValue: (v: number) => `${v} km` },
} satisfies Meta<typeof YearCalendar>;
export default meta;

export const Year: StoryObj<typeof meta> = { args: { selected: "2025-03-04" } };
