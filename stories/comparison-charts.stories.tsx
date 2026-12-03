import type { Meta, StoryObj } from "@storybook/react-vite";
import { BarList, HeatTable } from "../src";

const meta = { title: "Data/BarList and HeatTable", tags: ["visual-wide"] } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const latency = [
  { id: "a", label: "Local 7B", value: 412 },
  { id: "b", label: "Hosted small", value: 168 },
  { id: "c", label: "Hosted large", value: 940, note: "n = 6" },
  { id: "d", label: "Distilled", value: 233 },
  { id: "e", label: "Preview build", value: null },
];

/** Sorted, from zero, the number in text on every row, one row highlighted, a row with no reading last. */
export const Bars: Story = {
  render: () => (
    <div className="max-w-xl">
      <BarList label="Median latency (ms)" items={latency} highlight="b" formatValue={(v) => `${v} ms`} />
    </div>
  ),
};

/** Given order kept, for a fixed one. */
export const BarsInOrder: Story = {
  render: () => (
    <div className="max-w-xl">
      <BarList label="Median latency (ms)" items={latency} sort="none" max={1000} formatValue={(v) => `${v} ms`} />
    </div>
  ),
};

const rows = [
  { id: "m1", label: "Local 7B" },
  { id: "m2", label: "Hosted small" },
  { id: "m3", label: "Hosted large" },
];
const columns = [
  { id: "t1", label: "Summaries" },
  { id: "t2", label: "Extraction" },
  { id: "t3", label: "Code" },
];
const scores: Record<string, number | null> = {
  "m1:t1": 0.62,
  "m1:t2": 0.48,
  "m1:t3": 0.31,
  "m2:t1": 0.81,
  "m2:t2": 0.77,
  "m2:t3": null,
  "m3:t1": 0.93,
  "m3:t2": 0.88,
  "m3:t3": 0.74,
};

/** Cells tinted by value, the number kept in each, and a hatched cell where there is no reading. */
export const Heat: Story = {
  render: () => (
    <div className="max-w-2xl">
      <HeatTable
        label="Task scores"
        rowsLabel="Model"
        rows={rows}
        columns={columns}
        value={(r, c) => scores[`${r}:${c}`]}
        formatValue={(v) => v.toFixed(2)}
        domain={[0, 1]}
      />
    </div>
  ),
};
