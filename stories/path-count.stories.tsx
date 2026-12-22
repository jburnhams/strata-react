import type { Meta, StoryObj } from "@storybook/react-vite";
import { PathCountBoard, type PathCountStimulus } from "../src/components/path-count";

// Route questions on a map of junctions and roads.

const meta = { title: "Data/PathCount", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const grid = (w: number, h: number) => {
  const nodes = [];
  const edges = [];
  for (let r = 0; r <= h; r++)
    for (let c = 0; c <= w; c++) {
      nodes.push({ id: `n${c}_${r}`, x: 0.1 + (0.8 * c) / w, y: 0.9 - (0.8 * r) / h });
      if (c < w) edges.push({ a: `n${c}_${r}`, b: `n${c + 1}_${r}` });
      if (r < h) edges.push({ a: `n${c}_${r}`, b: `n${c}_${r + 1}` });
    }
  return { nodes, edges };
};
const base = {
  kind: "path_count",
  monotone: false,
  trace: false,
  starts: ["n0_0"],
  goals: ["n2_2"],
  routes: [],
} as const;
const allRoutes: PathCountStimulus = {
  ...base,
  task: "all-routes",
  prompt: "Find every way to the flag.",
  monotone: true,
  ...grid(2, 2),
};
const sumRoute = {
  kind: "path_count",
  task: "sum-route",
  prompt: "Find a way whose numbers add up to 24.",
  monotone: false,
  trace: false,
  nodes: [
    { id: "n0_0", x: 0.1, y: 0.9, value: 5 },
    { id: "n1_0", x: 0.3666666666666667, y: 0.9, value: 5 },
    { id: "n2_0", x: 0.6333333333333333, y: 0.9, value: 2 },
    { id: "n3_0", x: 0.9000000000000001, y: 0.9, value: 3 },
    { id: "n0_1", x: 0.1, y: 0.5, value: 5 },
    { id: "n1_1", x: 0.3666666666666667, y: 0.5, value: 4 },
    { id: "n2_1", x: 0.6333333333333333, y: 0.5, value: 6 },
    { id: "n3_1", x: 0.9000000000000001, y: 0.5, value: 5 },
    { id: "n0_2", x: 0.1, y: 0.09999999999999998, value: 1 },
    { id: "n1_2", x: 0.3666666666666667, y: 0.09999999999999998, value: 5 },
    { id: "n2_2", x: 0.6333333333333333, y: 0.09999999999999998, value: 1 },
    { id: "n3_2", x: 0.9000000000000001, y: 0.09999999999999998, value: 4 },
  ],
  edges: [
    { a: "n0_0", b: "n1_0" },
    { a: "n1_0", b: "n2_0" },
    { a: "n2_0", b: "n3_0" },
    { a: "n0_1", b: "n1_1" },
    { a: "n1_1", b: "n2_1" },
    { a: "n2_1", b: "n3_1" },
    { a: "n0_2", b: "n1_2" },
    { a: "n1_2", b: "n2_2" },
    { a: "n2_2", b: "n3_2" },
    { a: "n0_0", b: "n0_1" },
    { a: "n1_0", b: "n1_1" },
    { a: "n2_0", b: "n2_1" },
    { a: "n3_0", b: "n3_1" },
    { a: "n0_1", b: "n0_2" },
    { a: "n1_1", b: "n1_2" },
    { a: "n2_1", b: "n2_2" },
    { a: "n3_1", b: "n3_2" },
  ],
  starts: ["n0_0"],
  goals: ["n3_2"],
  routes: [],
  target_sum: 24,
} as unknown as PathCountStimulus;
const forks: PathCountStimulus = {
  ...base,
  task: "compare",
  prompt: "Which way is shorter? Or are they the same?",
  starts: [],
  goals: [],
  nodes: [
    { id: "s", x: 0.1, y: 0.5 },
    { id: "u", x: 0.5, y: 0.2 },
    { id: "d", x: 0.5, y: 0.95 },
    { id: "g", x: 0.9, y: 0.5 },
  ],
  edges: [
    { a: "s", b: "u" },
    { a: "u", b: "g" },
    { a: "s", b: "d" },
    { a: "d", b: "g" },
  ],
  routes: [
    { id: "r1", path: ["s", "u", "g"] },
    { id: "r2", path: ["s", "d", "g"] },
  ],
};

/** Every way, none found yet. */
export const AllRoutes: Story = { render: () => <PathCountBoard stimulus={allRoutes} onSubmit={() => undefined} /> };
/** Two ways kept. */
export const AllRoutesFilled: Story = {
  render: () => (
    <PathCountBoard
      stimulus={allRoutes}
      value={{
        paths: [
          ["n0_0", "n1_0", "n2_0", "n2_1", "n2_2"],
          ["n0_0", "n0_1", "n0_2", "n1_2", "n2_2"],
        ],
        total: 2,
      }}
    />
  ),
};
/** A sum route on the largest grid, on a phone. */
export const SumRoute: Story = { tags: ["visual-phone"], render: () => <PathCountBoard stimulus={sumRoute} /> };
/** Two drawn routes, marked right. */
export const Compare: Story = {
  render: () => (
    <PathCountBoard
      stimulus={forks}
      value={{ choice: ["r1"] }}
      verdict={{ correct: true, score: 1, feedback: "Yes, way 1 is shorter." }}
    />
  ),
};
/** Marked wrong. */
export const Wrong: Story = {
  render: () => (
    <PathCountBoard
      stimulus={forks}
      value={{ choice: ["r2"] }}
      verdict={{ correct: false, score: 0, feedback: "Look again." }}
    />
  ),
};
/** Read-only. */
export const Disabled: Story = { render: () => <PathCountBoard stimulus={forks} disabled /> };
