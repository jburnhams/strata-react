import { act, render, screen } from "@testing-library/react";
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

const judged = { correct: false, score: 0, item_statuses: ["correct", "wrong", "correct"] as const };

test("a verdict marks the taps, rings the one offered and counts only the right ones", () => {
  vi.useFakeTimers();
  const { container } = render(
    <ComparisonCountBoard
      stimulus={stimulus}
      value={{ marks: ["o1", "o2", "o3"], n: 3 }}
      verdict={{ ...judged, demo: { node: "o3" } }}
    />,
  );
  for (let i = 0; i < 4; i++) act(() => void vi.advanceTimersByTime(6000));
  const number = (id: string) => container.querySelector(`[data-mark="${id}"] [data-number]`)?.textContent;
  expect([number("o1"), number("o2"), number("o3")]).toEqual(["1", undefined, "2"]);
  expect(container.querySelector('[data-mark="o2"] [data-status="wrong"]')).not.toBeNull();
  expect(container.querySelector('[data-mark="o2"] [data-highlight]')).toBeNull();
  expect(container.querySelector('[data-mark="o3"] [data-highlight]')).not.toBeNull();
  vi.useRealTimers();
});

test("marks stay with the things they were sent for when one is changed before the verdict", async () => {
  const user = userEvent.setup();
  const board = (verdict?: typeof judged) => (
    <ComparisonCountBoard stimulus={stimulus} verdict={verdict} onSubmit={() => undefined} />
  );
  const { container, rerender } = render(board());
  const things = screen.getAllByRole("button", { name: /duck|tree/ });
  await user.click(things[0]!);
  await user.click(things[1]!);
  await user.click(screen.getByRole("button", { name: "How many 2" }));
  await user.click(screen.getByRole("button", { name: "Check" }));
  // Taken back while the answer is being marked.
  await user.click(things[0]!);
  rerender(board({ ...judged, item_statuses: ["correct", "wrong"] as never }));
  expect(container.querySelector('[data-mark="o1"] [data-status="correct"]')).not.toBeNull();
  expect(container.querySelector('[data-mark="o2"] [data-status="wrong"]')).not.toBeNull();
});

test("a person is named and drawn by what they are doing, and a named picture is asked for by its name", () => {
  const art = vi.fn(() => undefined);
  const { container } = render(
    <ComparisonCountBoard
      stimulus={{
        ...stimulus,
        picture: {
          viewBox: [1000, 700],
          nodes: [
            { ...thing("o1", "person", 200), props: { kind: "person", doing: "drinking" } },
            { ...thing("o2", "dog", 600), props: { kind: "dog", art: "golden-retriever" } },
          ],
        },
      }}
      art={art}
    />,
  );
  expect(screen.getByRole("button", { name: "person drinking" })).toBeDefined();
  expect(container.querySelector('[data-doing="drinking"]')).not.toBeNull();
  expect(art).toHaveBeenCalledWith("golden-retriever");
});

test.each(["more", "fewer"] as const)("the difference is asked as how many %s", async (direction) => {
  const user = userEvent.setup();
  render(<ComparisonCountBoard stimulus={{ ...stimulus, op: "compare", ids: [["duck"], ["tree"]], direction }} />);
  await user.click(screen.getAllByRole("button", { name: "Same" })[0]!);
  expect(screen.queryByRole("button", { name: `How many ${direction} 1` })).toBeNull();
  await user.click(screen.getByRole("button", { name: "duck" }));
  expect(screen.getByRole("button", { name: `How many ${direction} 1` })).toBeTruthy();
});

test("the keys go past a target that is more than the picture holds", () => {
  render(<ComparisonCountBoard stimulus={{ ...stimulus, op: "total", target: 10 }} />);
  expect(screen.getByRole("button", { name: "How many 7" })).toBeInTheDocument();
});
