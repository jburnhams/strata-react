import type { Meta, StoryObj } from "@storybook/react-vite";
import { FlowDiagram, type FlowEdge, type FlowNode } from "../src";

const meta = { title: "Diagrams/FlowDiagram", component: FlowDiagram, tags: ["visual-wide"] } satisfies Meta<
  typeof FlowDiagram
>;
export default meta;
type Story = StoryObj<typeof meta>;

const nodes: FlowNode[] = [
  { id: "task", label: "Receive task", kind: "terminal", col: 0, row: 1 },
  {
    id: "plan",
    label: "Plan next step",
    sub: "reads the notes",
    col: 1,
    row: 1,
    detail: <p>The model reads the task and what it has done so far, and picks one tool to call.</p>,
  },
  {
    id: "tool",
    label: "Call tool",
    col: 2,
    row: 0,
    status: { label: "Slow", tone: "warning" },
    detail: <p>Tools run one at a time; a call that fails goes to the retry step.</p>,
  },
  {
    id: "check",
    label: "Finished?",
    kind: "decision",
    col: 3,
    row: 1,
    detail: <p>Done when the answer cites a source and no step is open.</p>,
  },
  { id: "retry", label: "Back off and retry", col: 2, row: 2, status: { label: "Failing", tone: "danger" } },
  { id: "answer", label: "Write answer", kind: "terminal", col: 4, row: 1 },
];
const edges: FlowEdge[] = [
  { from: "task", to: "plan" },
  { from: "plan", to: "tool", label: "tool call", via: [[1, 0]] },
  { from: "tool", to: "check", label: "result" },
  { from: "tool", to: "retry", label: "error", kind: "exception" },
  { from: "retry", to: "plan", label: "again", kind: "exception" },
  { from: "check", to: "answer", label: "yes" },
  { from: "check", to: "plan", label: "no" },
];

/** Boxes, a decision diamond, pills, a dashed failure path, status words and routed edges with labels clear of the nodes. */
export const Default: Story = { args: { label: "Agent loop", nodes, edges } };

/** A step selected: its edges are drawn heavier and its detail is in the panel. */
export const Selected: Story = { args: { label: "Agent loop", nodes, edges, defaultSelectedId: "check" } };

/** The panel below, for a narrow column. */
export const PanelBelow: Story = {
  args: { label: "Agent loop", nodes, edges, defaultSelectedId: "tool", panel: "below" },
};
