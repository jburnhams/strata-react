import type { Meta, StoryObj } from "@storybook/react-vite";
import { Landscape } from "../src";

const levels = (names: string[]) => names.map((n) => ({ id: n.toLowerCase(), label: n }));

const meta = {
  title: "Data/Landscape",
  component: Landscape,
  tags: ["visual-wide"],
  args: {
    label: "Kiln controllers",
    xAxis: { label: "Completeness of vision", levels: levels(["Narrow", "Partial", "Broad"]) },
    yAxis: { label: "Ability to execute", levels: levels(["Weak", "Fair", "Strong"]) },
    target: { x: "broad", y: "strong" },
    items: [
      { id: "1", label: "Ember", x: "broad", y: "strong" },
      { id: "2", label: "Glaze Pro", x: "broad", y: "strong" },
      { id: "3", label: "Cone", x: "partial", y: "strong" },
      { id: "4", label: "Pyro", x: "partial", y: "fair" },
      { id: "5", label: "Kilnr", x: "partial", y: "fair" },
      { id: "6", label: "FireBox", x: "partial", y: "fair" },
      { id: "7", label: "Soak", x: "partial", y: "fair" },
      { id: "8", label: "Slab", x: "narrow", y: "weak" },
    ],
  },
} satisfies Meta<typeof Landscape>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The target cell ringed and named; a crowded cell shows three names and "+ 1 more", its count always true. */
export const Default: Story = {};

/** A cell picked: everything in it listed under the grid. */
export const Selected: Story = { args: { selected: { x: "partial", y: "fair" } } };
