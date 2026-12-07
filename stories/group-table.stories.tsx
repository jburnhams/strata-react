import * as React from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { GroupTable, format, type GroupBy, type GroupMeasure, type GroupRow } from "../src";

// Counted groups by one or two attributes: the same cloud-spend breakdown strata-models shows, with a call that had no app and a
// figure that is not known.
const dimensions = [
  { key: "app", label: "App" },
  { key: "model", label: "Model" },
  { key: "size", label: "Request size" },
];

const groups: GroupRow[] = [
  { app: "scan", model: "haiku", size: "under 1k tokens", calls: 412, cost: 0.31 },
  { app: "scan", model: "sonnet", size: "10k to 100k tokens", calls: 37, cost: 4.82 },
  { app: null, model: "haiku", size: "1k to 10k tokens", calls: 9, cost: null },
  { app: "reels", model: "haiku", size: "under 1k tokens", calls: 120, cost: 0.06 },
];

const measures: GroupMeasure[] = [
  { key: "calls", header: "Calls", format: (v) => format.integer(v) },
  { key: "cost", header: "Cost", format: (v) => format.currency(v, { decimals: 2 }) },
];

function Breakdown({ initial }: { initial: GroupBy }) {
  const [by, setBy] = React.useState<GroupBy>(initial);
  return (
    <GroupTable
      caption="Cloud calls by group"
      dimensions={dimensions}
      by={by}
      onByChange={setBy}
      groups={groups}
      measures={measures}
    />
  );
}

const meta = { title: "Data/GroupTable", component: Breakdown, args: { initial: ["app", "model"] } } satisfies Meta<
  typeof Breakdown
>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Two attributes: the second splits the first. The choices are the selects above the table; a missing app prints the en dash. */
export const TwoAttributes: Story = {};

/** One attribute, and the table sorts by the first figure at first. */
export const OneAttribute: Story = { args: { initial: ["size"] } };
