import type { Meta, StoryObj } from "@storybook/react-vite";
import * as React from "react";
import { ForestPlot, type ForestRow } from "../src";

const diarizeRows: ForestRow[] = [
  {
    id: "pyannote",
    label: "pyannote-community-1",
    subtitle: "baseline · 3.87 s/item",
    estimate: 0,
    n: 60,
    baseline: true,
    guards: [{ label: "Failed", passed: true }],
    verdict: { label: "Baseline", tone: "neutral" },
  },
  {
    id: "nemotron-3",
    label: "nemotron-3",
    subtitle: "0.66 s/item · <1 GB VRAM",
    estimate: 4.6,
    low: 3.4,
    high: 5.9,
    n: 60,
    guards: [
      { label: "Failed", passed: true },
      { label: "Latency", passed: true },
    ],
    verdict: { label: "Adopt", tone: "success" },
  },
  {
    id: "diarizen",
    label: "diarizen-large-v2",
    subtitle: "6.75 s/item · batch 8",
    estimate: -0.9,
    low: -2.3,
    high: 0.6,
    n: 60,
    guards: [
      { label: "Failed", passed: true },
      { label: "Latency", passed: false },
    ],
    verdict: { label: "Unclear", tone: "warning" },
  },
  {
    id: "failed-cand",
    label: "experimental-v0",
    subtitle: "timeout on 6 items",
    estimate: -3.2,
    low: -5.4,
    high: -1.0,
    n: 54,
    guards: [{ label: "Failed", passed: false }],
    verdict: { label: "Reject", tone: "danger" },
  },
];

function Stage({ selectedInitial = null as string | null, withGuards = true }) {
  const [selectedId, setSelectedId] = React.useState<string | null>(selectedInitial);
  const rows = withGuards ? diarizeRows : diarizeRows.map(({ guards: _g, ...rest }) => rest);
  return (
    <div className="w-full max-w-4xl">
      <ForestPlot
        label="Paired DER reduction vs pyannote-community-1"
        note="95% paired bootstrap CI · positive = lower DER"
        rows={rows}
        formatValue={(v) => `${v > 0 ? "+" : ""}${v.toFixed(1)} pts`}
        minEffect={2.0}
        minEffectLabel="Min worthwhile effect (+2.0 pts)"
        selectedId={selectedId}
        onSelect={(row) => setSelectedId((prev) => (prev === row.id ? null : row.id))}
      />
    </div>
  );
}

const meta = { title: "Data/ForestPlot", component: Stage, tags: ["visual-wide"] } satisfies Meta<typeof Stage>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Full paired-effect plot with minimum-effect band, guardrails and verdicts. */
export const Resting: Story = {};

/** A candidate selected to inspect its configuration or paired outputs. */
export const Selected: Story = { args: { selectedInitial: "nemotron-3" } };

/** Compact variant without guardrail badges. */
export const WithoutGuards: Story = { args: { withGuards: false } };
