import type { Meta, StoryObj } from "@storybook/react-vite";
import { PipelineDiagram, type PipelineStep } from "../src";

const linearSteps: PipelineStep[] = [
  {
    id: "flatten",
    label: "Page flatten",
    subtitle: "runtimes/pageclean.py",
    status: { label: "OK", tone: "success" },
    metrics: [{ label: "Time", value: "0.35 s" }],
    edgeLabel: "cleaned PNG",
  },
  {
    id: "tesseract",
    label: "Tesseract OCR",
    subtitle: "tesseract-eng · psm 3",
    status: { label: "OK", tone: "success" },
    metrics: [
      { label: "Time", value: "0.82 s" },
      { label: "Boxes", value: "41 lines" },
    ],
    edgeLabel: "boxes + draft",
  },
  {
    id: "vlm-fix",
    label: "VLM correction",
    subtitle: "qwen3.5-9b-vl · ocr-fix-v1",
    status: { label: "OK", tone: "success" },
    metrics: [
      { label: "Time", value: "3.90 s" },
      { label: "VRAM", value: "7.4 GB" },
    ],
    detail: "Fixes broken ligatures and foxing artefacts while retaining Tesseract line boxes.",
  },
];

const architectureSteps: PipelineStep[] = [
  {
    id: "queue",
    label: "Priority Queue",
    subtitle: "high · normal · low (evals)",
    metrics: [{ label: "Store", value: "PostgreSQL" }],
    edgeLabel: "dispatch",
  },
  {
    id: "lanes",
    groupLabel: "Scheduler lanes (one GPU owner)",
    parallel: [
      {
        id: "gpu",
        label: "GPU Lane",
        subtitle: "VRAM budget + LRU eviction",
        status: { label: "Active", tone: "info" },
        metrics: [{ label: "Cap", value: "12 GB" }],
      },
      {
        id: "cpu",
        label: "CPU Lane",
        subtitle: "0-VRAM classical runtimes",
        metrics: [{ label: "Examples", value: "Tesseract, Potrace" }],
      },
      {
        id: "wait",
        label: "Wait Lane",
        subtitle: "Batched cloud API calls",
        metrics: [{ label: "Examples", value: "Claude, Gemini" }],
      },
    ],
    edgeLabel: "result",
  },
  {
    id: "ledger",
    label: "Result & Spend Ledger",
    subtitle: "evals + API expenditure",
    status: { label: "Logged", tone: "success" },
    metrics: [{ label: "Telemetry", value: "nvidia-smi" }],
  },
];

function Stage({ variant = "linear" as "linear" | "architecture" }) {
  if (variant === "architecture") {
    return (
      <div className="w-full max-w-5xl">
        <PipelineDiagram
          label="strata-models scheduler architecture"
          note="Single GPU owner with priority queue, VRAM budget and exclusive leases"
          steps={architectureSteps}
          selectedId="gpu"
        />
      </div>
    );
  }

  return (
    <div className="w-full max-w-5xl">
      <PipelineDiagram
        label="Tesseract + Qwen correction pipeline"
        note="Stage-level timing and resource profile"
        steps={linearSteps}
        summary={[
          { label: "Wall time", value: "5.12 s" },
          { label: "Summed stage time", value: "5.07 s" },
          { label: "API cost", value: "$0.00 (local)" },
        ]}
      />
    </div>
  );
}

const meta = { title: "Data/PipelineDiagram", component: Stage, tags: ["visual-wide"] } satisfies Meta<typeof Stage>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Sequential multi-stage evaluation candidate pipeline. */
export const LinearPipeline: Story = {};

/** Architecture flow with parallel execution lanes. */
export const ParallelArchitecture: Story = { args: { variant: "architecture" } };
