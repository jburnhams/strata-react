import type { Meta, StoryObj } from "@storybook/react-vite";
import { EmptyState, EventLog, createFormat, useExpanded, type EventLogEntry } from "../src";

const fmt = createFormat("en-GB", { timeZone: "UTC" });

const ENTRIES: EventLogEntry[] = [
  {
    id: 1,
    seq: 1,
    kind: "run_started",
    at: "2026-11-29T10:00:00Z",
    status: "running",
    tone: "info",
    summary: "vectorise@1 · claude-haiku-5-5-api",
    payload: { priority: "normal", budget_turns: 8 },
  },
  {
    id: 2,
    seq: 2,
    kind: "tool_result",
    at: "2026-11-29T10:00:04Z",
    status: "ok",
    tone: "success",
    summary: "render_svg",
    payload: { iou: 0.94, shapes: 12 },
  },
  {
    id: 3,
    seq: 3,
    kind: "complete",
    at: "2026-11-29T10:00:07Z",
    status: "done",
    tone: "success",
    summary: fmt.currency(0.0042, { decimals: 4 }),
  },
];

const meta = {
  title: "Data/EventLog",
  component: EventLog,
  parameters: { layout: "padded" },
} satisfies Meta<typeof EventLog>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    label: "Run events",
    entries: ENTRIES,
    format: fmt,
  },
};

// no-visual: the browser's own audio bar is drawn in a system font, which strata-visual rejects.
export const WithAudio: Story = {
  tags: ["no-visual"],
  args: {
    label: "Run events",
    format: fmt,
    entries: [
      {
        id: 1,
        seq: 1,
        kind: "tool_result",
        at: "2026-11-29T10:00:04Z",
        status: "ok",
        tone: "success",
        summary: "transcribe@1",
        audio: [
          {
            src: "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAACJWAAACABAAZGF0YQAAAAA=",
            label: "Heard: door knock",
          },
        ],
      },
    ],
  },
};

export const Collapsible: Story = {
  args: {
    label: "Run events",
    entries: ENTRIES,
    format: fmt,
    collapsible: true,
  },
  render: (args) => {
    const expanded = useExpanded({ initial: ["2"] });
    return <EventLog {...args} expanded={expanded} />;
  },
};

export const Empty: Story = {
  args: {
    label: "Run events",
    entries: [],
    empty: <EmptyState title="No events recorded">Events will appear here as the run executes.</EmptyState>,
  },
};
