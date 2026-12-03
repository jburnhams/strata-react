import type { Meta, StoryObj } from "@storybook/react-vite";
import { Radar } from "../src";

const axes = [
  { id: "speed", label: "Speed" },
  { id: "cost", label: "Cost" },
  { id: "quality", label: "Quality" },
  { id: "safety", label: "Safety" },
  { id: "reach", label: "Reach" },
];
const series = [
  { id: "a", label: "Model A", values: { speed: 0.9, cost: 0.4, quality: 0.75, safety: 0.6, reach: 0.7 } },
  { id: "b", label: "Model B", values: { speed: 0.5, cost: 0.8, quality: 0.55, safety: 0.95, reach: 0.45 } },
  { id: "c", label: "Model C", values: { speed: 0.3, cost: 0.55, quality: 0.9, safety: 0.7, reach: 0.85 } },
];

const meta = {
  title: "Data/Radar",
  component: Radar,
  tags: ["visual-wide"],
  args: { label: "Candidate profiles", axes, series },
} satisfies Meta<typeof Radar>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Three series: colour and dash both tell them apart; the table sits beside the chart. */
export const Default: Story = {};

/** One series, the table below. */
export const Single: Story = { args: { series: [series[0]!], table: "below" } };
