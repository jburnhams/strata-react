import type { Meta, StoryObj } from "@storybook/react-vite";
import { SliceMatrix, type SliceColumn, type SliceRow } from "../src";

const columns: SliceColumn[] = [
  { id: "all", label: "All", n: 60 },
  { id: "clean", label: "Clean", n: 30 },
  { id: "vhs", label: "Simulated VHS", n: 30 },
  { id: "overlap", label: "Heavy overlap", n: 4 },
];

const rows: SliceRow[] = [
  {
    id: "pyannote",
    label: "pyannote-community-1",
    subtitle: "baseline",
    baseline: true,
    cells: {
      all: { value: 10.9 },
      clean: { value: 11.4 },
      vhs: { value: 10.4 },
      overlap: { value: 24.5 },
    },
  },
  {
    id: "nemotron-3",
    label: "nemotron-3",
    subtitle: "adopt",
    cells: {
      all: { value: 6.3, delta: -4.6 },
      clean: { value: 5.5, delta: -5.9 },
      vhs: { value: 7.0, delta: -3.4 },
      overlap: { value: 16.2, delta: -8.3 },
    },
  },
  {
    id: "diarizen",
    label: "diarizen-large-v2",
    subtitle: "unclear",
    cells: {
      all: { value: 11.7, delta: 0.8 },
      clean: { value: 11.7, delta: 0.3 },
      vhs: { value: 11.8, delta: 1.4 },
      overlap: { value: 22.0, delta: -2.5 },
    },
  },
];

function Stage({ selectedCell = null as { rowId: string; columnId: string } | null }) {
  return (
    <div className="w-full max-w-4xl">
      <SliceMatrix
        label="Diarisation error rate by channel slice"
        note="Lower DER is better · slices with n < 5 muted"
        direction="lower"
        columns={columns}
        rows={rows}
        formatValue={(v) => `${v.toFixed(1)}%`}
        formatDelta={(d) => `${d > 0 ? "+" : ""}${d.toFixed(1)} pts`}
        selectedCell={selectedCell}
      />
    </div>
  );
}

const meta = { title: "Data/SliceMatrix", component: Stage, tags: ["visual-wide"] } satisfies Meta<typeof Stage>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Candidate-by-slice matrix showing deltas vs baseline and low-N muting. */
export const Resting: Story = {};

/** Selected cell highlighted for example inspection. */
export const SelectedCell: Story = { args: { selectedCell: { rowId: "nemotron-3", columnId: "vhs" } } };
