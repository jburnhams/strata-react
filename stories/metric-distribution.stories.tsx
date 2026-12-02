import type { Meta, StoryObj } from "@storybook/react-vite";
import { MetricDistribution, type DistributionMode, type DistributionSeries } from "../src";

const series: DistributionSeries[] = [
  {
    id: "pyannote",
    label: "pyannote-community-1",
    subtitle: "baseline",
    baseline: true,
    items: [5.2, 6.8, 7.5, 8.9, 9.4, 10.2, 11.0, 11.8, 12.6, 13.4, 15.1, 18.7, 21.3].map((v, i) => ({
      id: `clip-${i + 1}`,
      label: `Clip ${i + 1}`,
      value: v,
    })),
  },
  {
    id: "nemotron-3",
    label: "nemotron-3",
    subtitle: "adopt · 6x faster",
    items: [1.8, 2.5, 3.1, 4.0, 4.6, 5.2, 5.8, 6.3, 6.9, 7.4, 8.2, 9.8, 11.2].map((v, i) => ({
      id: `clip-${i + 1}`,
      label: `Clip ${i + 1}`,
      value: v,
    })),
  },
  {
    id: "diarizen",
    label: "diarizen-large-v2",
    subtitle: "batch 8",
    missing: 2,
    items: [6.0, 7.1, 8.4, 9.8, 10.6, 11.5, 12.0, 13.1, 14.5, 16.0, 19.2].map((v, i) => ({
      id: `clip-${i + 1}`,
      label: `Clip ${i + 1}`,
      value: v,
    })),
  },
];

function Stage({ defaultMode = "strip" as DistributionMode }) {
  return (
    <div className="w-full max-w-4xl">
      <MetricDistribution
        label="Per-clip diarisation error rate"
        metricLabel="DER (%)"
        series={series}
        formatValue={(v) => `${v.toFixed(1)}%`}
        defaultMode={defaultMode}
      />
    </div>
  );
}

const meta = { title: "Data/MetricDistribution", component: Stage, tags: ["visual-wide"] } satisfies Meta<typeof Stage>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Strip + IQR box plot with explicit missing count. */
export const StripAndIQR: Story = {};

/** Empirical cumulative distribution function overlay. */
export const ECDF: Story = { args: { defaultMode: "ecdf" } };
