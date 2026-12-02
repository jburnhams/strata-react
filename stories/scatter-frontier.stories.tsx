import type { Meta, StoryObj } from "@storybook/react-vite";
import { ScatterFrontier, type ScatterAxisOption, type ScatterPoint } from "../src";

const xAxes: ScatterAxisOption[] = [
  { id: "kb", label: "SVG size (KB)", direction: "lower", format: (v) => `${v} KB` },
  { id: "latency", label: "Latency (s)", direction: "lower", format: (v) => `${v.toFixed(1)} s` },
];

const yAxis: ScatterAxisOption = {
  id: "inkF1",
  label: "Ink F1",
  direction: "higher",
  format: (v) => `${Math.round(v * 100)}%`,
};

const points: ScatterPoint[] = [
  {
    id: "potrace",
    label: "Potrace (default)",
    group: "Tracer",
    values: { kb: 14, latency: 0.4, inkF1: 0.81 },
    xLow: 11,
    xHigh: 17,
    yLow: 0.77,
    yHigh: 0.85,
    n: 30,
    note: "Otsu threshold · turdsize 2 · 2x raster",
    status: { label: "Baseline", tone: "neutral" },
  },
  {
    id: "potrace-light",
    label: "Potrace light",
    group: "Tracer",
    values: { kb: 9, latency: 0.4, inkF1: 0.76 },
    n: 30,
    note: "Threshold 0.35 · preserves open hatching",
  },
  {
    id: "vtracer",
    label: "VTracer",
    group: "Tracer",
    values: { kb: 34, latency: 0.9, inkF1: 0.8 },
    n: 30,
    note: "Dominated: larger files with similar ink F1",
  },
  {
    id: "vlm-direct",
    label: "Claude SVG direct",
    group: "VLM direct",
    values: { kb: 6, latency: 11.2, inkF1: 0.58 },
    n: 30,
    note: "Clean editable paths but loses fine engraving lines",
  },
  {
    id: "hybrid",
    label: "Potrace + VLM clean",
    group: "Hybrid pipeline",
    values: { kb: 19, latency: 6.4, inkF1: 0.91 },
    xLow: 16,
    xHigh: 23,
    yLow: 0.88,
    yHigh: 0.94,
    n: 30,
    note: "Traced geometry pruned and grouped by VLM",
    status: { label: "Adopt", tone: "success" },
  },
];

function Stage({ selectedId = null as string | null, showIntervals = false }) {
  return (
    <div className="w-full max-w-4xl">
      <ScatterFrontier
        label="Vectorisation fidelity vs file complexity"
        points={points}
        xAxis={xAxes}
        yAxis={yAxis}
        selectedId={selectedId}
        showIntervals={showIntervals}
        caveat="Observed frontier on 30 public-domain plates; overlapping intervals are not proof of strict dominance."
      />
    </div>
  );
}

const meta = { title: "Data/ScatterFrontier", component: Stage, tags: ["visual-wide"] } satisfies Meta<typeof Stage>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Automatic Pareto frontier with category shapes and switchable X axes. */
export const Resting: Story = {};

/** Candidate selected with confidence crosshairs visible. */
export const SelectedWithIntervals: Story = { args: { selectedId: "hybrid", showIntervals: true } };

/** Gartner-style 2x2 executive quadrant mode with highlighted leader zone. */
export const QuadrantView: Story = {
  render: () => (
    <div className="w-full max-w-4xl">
      <ScatterFrontier
        label="Best-in-breed evidence quadrant"
        showFrontier={false}
        xAxis={{ id: "eff", label: "Local operational efficiency", direction: "higher", format: (v) => `${v}%` }}
        yAxis={{ id: "gain", label: "Measured gain vs baseline", direction: "higher", format: (v) => `${v}%` }}
        quadrants={{
          xSplit: 50,
          ySplit: 50,
          highlight: "topRight",
          labels: {
            topLeft: "CLOUD ESCALATION",
            topRight: "BEST-IN-BREED LEADERS",
            bottomLeft: "REJECTED",
            bottomRight: "CLASSICAL BASELINES",
          },
        }}
        points={[
          {
            id: "nemo",
            label: "Nemotron 3",
            group: "Local",
            values: { eff: 92, gain: 88 },
            status: { label: "Adopt", tone: "success" },
          },
          {
            id: "turbo",
            label: "Whisper turbo",
            group: "Local",
            values: { eff: 85, gain: 78 },
            status: { label: "Adopt", tone: "success" },
          },
          {
            id: "gemini",
            label: "Gemini Flash Image",
            group: "Cloud",
            values: { eff: 34, gain: 91 },
            status: { label: "Adopt", tone: "info" },
          },
          {
            id: "tess",
            label: "Tesseract",
            group: "Classical",
            values: { eff: 82, gain: 32 },
            status: { label: "Baseline", tone: "neutral" },
          },
        ]}
      />
    </div>
  ),
};
