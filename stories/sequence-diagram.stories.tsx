import type { Meta, StoryObj } from "@storybook/react-vite";
import { SequenceDiagram } from "../src";

const meta = { title: "Diagrams/SequenceDiagram", component: SequenceDiagram, tags: ["visual-wide"] } satisfies Meta<
  typeof SequenceDiagram
>;
export default meta;
type Story = StoryObj<typeof meta>;

const lanes = [
  { id: "browser", label: "Browser" },
  { id: "gateway", label: "Gateway" },
  { id: "model", label: "Model" },
];

/** Requests solid, replies dashed, one step emphasised, and a service calling itself. */
export const Default: Story = {
  args: {
    label: "A report request",
    lanes,
    messages: [
      { from: "browser", to: "gateway", label: "GET /report" },
      { from: "gateway", to: "gateway", label: "check cache" },
      { from: "gateway", to: "model", label: "summarise this month", emphasis: true },
      { from: "model", to: "gateway", label: "summary (412 tokens)", kind: "reply" },
      { from: "gateway", to: "browser", label: "200 OK", kind: "reply" },
    ],
  },
};

/** The steps as visible text under the drawing. */
export const WithSteps: Story = { args: { ...Default.args, describe: "visible" } };
