import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vite-plus/test";
import { ComparisonCountBoard, type ComparisonCountStimulus } from "../../src/components/comparison-count";

const thing = (id: string, kind: string, x: number) => ({
  id,
  type: "object" as const,
  at: [x, 300] as const,
  size: 100,
  props: { kind },
  interactive: "tap" as const,
});

const stimulus: ComparisonCountStimulus = {
  kind: "comparison_count",
  op: "count",
  scene: [],
  ids: [],
  prompt: "How many ducks?",
  instruction: "",
  dimension: "count",
  difference: true,
  signs: [],
  mark: true,
  picture: {
    viewBox: [1000, 700],
    nodes: [thing("o1", "duck", 200), thing("o2", "tree", 500), thing("o3", "duck", 800)],
  },
};

test("things are marked and taken back, and the marks go with the answer", async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(<ComparisonCountBoard stimulus={stimulus} onChange={onChange} />);
  const [first] = screen.getAllByRole("button", { name: /duck/ });
  await user.click(first!);
  expect(onChange).toHaveBeenLastCalledWith({ marks: ["o1"] });
  expect(screen.getAllByRole("button", { pressed: true }).length).toBe(1);
  await user.click(screen.getByRole("button", { name: "Clear the marks" }));
  expect(onChange).toHaveBeenLastCalledWith({ marks: [] });
  expect(screen.queryAllByRole("button", { pressed: true }).length).toBe(0);
  await user.click(screen.getByRole("button", { name: "How many 2" }));
  expect(onChange).toHaveBeenLastCalledWith({ marks: [], n: 2 });
});

test("comparing names the groups asked about, and a picture of the app's own is drawn", async () => {
  const user = userEvent.setup();
  const onSubmit = vi.fn();
  const { container } = render(
    <ComparisonCountBoard
      stimulus={{
        ...stimulus,
        op: "compare",
        mark: false,
        ids: [["duck"], ["tree"]],
        groups: [
          { id: "duck", label: "ducks" },
          { id: "tree", label: "trees" },
        ],
      }}
      art={(kind) => (kind === "tree" ? "/art/tree.png" : undefined)}
      onSubmit={onSubmit}
    />,
  );
  expect(container.querySelector("image")?.getAttribute("href")).toBe("/art/tree.png");
  expect(screen.queryByRole("button", { name: "duck" })).toBeNull();
  await user.click(screen.getByRole("button", { name: "ducks" }));
  await user.click(screen.getByRole("button", { name: "How many more or fewer 1" }));
  await user.click(screen.getByRole("button", { name: "Check" }));
  expect(onSubmit).toHaveBeenCalledWith({ side: "a", difference: 1 });
});
