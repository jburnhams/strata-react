import { act, fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import {
  PathCountBoard,
  pathJoined,
  snapTrace,
  traceStep,
  type PathCountStimulus,
} from "../../src/components/path-count";
import { roadPath } from "../../src/components/road-map";
import { isShowing } from "../../src/lib/showing";
import { renderWithStrata } from "../../src/testing";

const nodes = [
  { id: "a", x: 0, y: 1, value: 2 },
  { id: "b", x: 0.5, y: 1, value: 5 },
  { id: "c", x: 1, y: 1, value: 6 },
  { id: "d", x: 0, y: 0.5, value: 4 },
  { id: "e", x: 1, y: 0.5, value: 1 },
];
const edges = [
  { a: "a", b: "b" },
  { a: "b", b: "c" },
  { a: "a", b: "d" },
  { a: "c", b: "e" },
  { a: "d", b: "e" },
];
const stimulus: PathCountStimulus = {
  kind: "path_count",
  task: "sum-route",
  prompt: "Add up to 14.",
  monotone: false,
  trace: false,
  nodes,
  edges,
  starts: ["a"],
  goals: ["e"],
  routes: [],
  target_sum: 14,
};
const map = { nodes, edges, monotone: false };

describe("tracing", () => {
  it("joins only neighbours, goes back, and ignores the rest", () => {
    expect(traceStep(map, ["a"], "b")).toEqual(["a", "b"]);
    expect(traceStep(map, ["a", "b"], "a")).toEqual(["a"]);
    expect(traceStep(map, ["a", "b"], "e")).toEqual(["a", "b"]);
    expect(traceStep(map, ["a", "b", "c"], "a")).toEqual(["a", "b", "c"]);
    expect(pathJoined({ ...map, monotone: true }, "b", "a")).toBe(false);
    expect(pathJoined({ ...map, edges: [{ a: "a", b: "b", directed: true }] }, "b", "a")).toBe(false);
  });

  it("gives only the road's junctions for a wobbly finger", () => {
    const wobble: [number, number][] = [];
    for (let x = 0; x <= 300; x += 10) wobble.push([x, 300 + (x % 20 ? 15 : -15)]);
    expect(snapTrace(map, wobble, 300, 300)).toEqual(["a", "b", "c"]);
  });
});

describe("PathCountBoard", () => {
  it("traces by tapping, adds up, and reports the route", () => {
    const onChange = vi.fn();
    const onSubmit = vi.fn();
    renderWithStrata(<PathCountBoard stimulus={stimulus} onChange={onChange} onSubmit={onSubmit} />);
    const map = screen.getByRole("group", { name: "Map" });
    const tap = (i: number) =>
      fireEvent.click(within(map).getByRole("button", { name: new RegExp(`^junction ${i},`) }));
    tap(2);
    expect(screen.getByText("Begin at the start.")).toBeTruthy();
    tap(1);
    tap(2);
    tap(3);
    expect(screen.getByText("Total so far: 13")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Check" })).toBeDisabled();
    tap(5);
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    expect(onSubmit).toHaveBeenCalledWith({ paths: [["a", "b", "c", "e"]] });
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(onChange).toHaveBeenLastCalledWith({ paths: [["a", "b", "c"]] });
  });

  it("keeps every way once, with a total", () => {
    const onChange = vi.fn();
    renderWithStrata(<PathCountBoard stimulus={{ ...stimulus, task: "all-routes" }} onChange={onChange} />);
    const map = screen.getByRole("group", { name: "Map" });
    const tap = (i: number) =>
      fireEvent.click(within(map).getByRole("button", { name: new RegExp(`^junction ${i},`) }));
    for (const i of [1, 4, 5]) tap(i);
    expect(onChange).toHaveBeenLastCalledWith({ paths: [["a", "d", "e"]] });
    for (const i of [1, 4, 5]) tap(i);
    expect(screen.getByText("You drew that one already.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "One more Total ways" }));
    expect(onChange).toHaveBeenLastCalledWith({ paths: [["a", "d", "e"]], total: 1 });
    fireEvent.click(screen.getByRole("button", { name: "Remove way 1" }));
    expect(onChange).toHaveBeenLastCalledWith({ paths: [], total: 1 });
  });

  it("starts a new way after a miss, and not from the way being shown", () => {
    const onChange = vi.fn();
    renderWithStrata(
      <PathCountBoard
        stimulus={{ ...stimulus, task: "all-routes" }}
        value={{ paths: [["a", "d", "e"]], total: 1 }}
        verdict={{ correct: false, score: 0 }}
        onChange={onChange}
      />,
    );
    const map = screen.getByRole("group", { name: "Map" });
    const tap = (i: number) =>
      fireEvent.click(within(map).getByRole("button", { name: new RegExp(`^junction ${i},`) }));
    expect(map.querySelector("[data-walk]")).not.toBeNull();
    tap(1);
    expect(map.querySelector("[data-walk]")).toBeNull();
    for (const i of [2, 3, 5]) tap(i);
    const ways = [
      ["a", "d", "e"],
      ["a", "b", "c", "e"],
    ];
    expect(onChange).toHaveBeenLastCalledWith({ paths: ways, total: 1 });
  });

  it("chooses a route by pressing its line, or says they are the same", () => {
    const onChange = vi.fn();
    const routes = [
      { id: "r1", path: ["a", "b", "c"] },
      { id: "r2", path: ["a", "d", "e"] },
    ];
    renderWithStrata(<PathCountBoard stimulus={{ ...stimulus, task: "compare", routes }} onChange={onChange} />);
    const red = screen.getByRole("button", { name: "red way" });
    fireEvent.click(red);
    expect(onChange).toHaveBeenLastCalledWith({ choice: ["r2"] });
    expect(red).toHaveAttribute("aria-pressed", "true");
    fireEvent.keyDown(screen.getByRole("button", { name: "blue way" }), { key: "Enter" });
    expect(onChange).toHaveBeenLastCalledWith({ choice: ["r1"] });
    fireEvent.click(screen.getByRole("button", { name: "They are the same" }));
    expect(onChange).toHaveBeenLastCalledWith({ choice: ["r1", "r2"] });
  });

  it("numbers each start of a reach question on the map and in its row", () => {
    renderWithStrata(<PathCountBoard stimulus={{ ...stimulus, task: "reach", starts: ["b", "a"] }} />);
    for (const n of ["1", "2"]) {
      expect(screen.getByRole("group", { name: n })).toBeInTheDocument();
      expect(screen.getByRole("img", { name: new RegExp(`^${n},.*start`) })).toBeInTheDocument();
    }
  });

  it("answers reach and crossings, and locks after a verdict", () => {
    const onChange = vi.fn();
    const { unmount } = renderWithStrata(
      <PathCountBoard stimulus={{ ...stimulus, task: "reach" }} onChange={onChange} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Cannot" }));
    expect(onChange).toHaveBeenLastCalledWith({ reach: { a: false } });
    unmount();
    const two = renderWithStrata(<PathCountBoard stimulus={{ ...stimulus, task: "crossings" }} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "One more Crossings" }));
    expect(onChange).toHaveBeenLastCalledWith({ count: 1 });
    two.unmount();
    renderWithStrata(<PathCountBoard stimulus={{ ...stimulus, task: "rank" }} verdict={{ correct: true, score: 1 }} />);
    expect(screen.getByRole("button", { name: /^junction 5, .*flag/ })).toBeDisabled();
  });
});

describe("a map of places with pictures", () => {
  const dog = { id: "a", x: 0.1, y: 0.2, label: "dog", picture: "noto:dog" };
  const bone = { id: "b", x: 0.9, y: 0.2, label: "bone", picture: "noto:bone" };
  const roads: PathCountStimulus = {
    ...stimulus,
    task: "extreme",
    prompt: "Which is the shortest way?",
    nodes: [dog, bone, { id: "c", x: 0.5, y: 0.9 }],
    edges: [
      { a: "a", b: "b" },
      { a: "a", b: "c" },
      { a: "c", b: "b" },
    ],
    starts: ["a"],
    goals: ["b"],
    routes: [
      { id: "r1", path: ["a", "b"] },
      { id: "r2", path: ["a", "c", "b"] },
    ],
  };

  it("answers with a road as it is pressed, with no Check, and draws no bend, number or colour's name", () => {
    const onSubmit = vi.fn();
    const { container } = renderWithStrata(<PathCountBoard stimulus={roads} onSubmit={onSubmit} />);
    expect(screen.getByRole("img", { name: "dog" })).toBeInTheDocument();
    expect(container.querySelectorAll("[data-place]")).toHaveLength(2);
    expect(screen.queryByText(/road|way \d|\d/i)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Road 2" }));
    expect(screen.getByRole("button", { name: "Road 2" })).toHaveAttribute("aria-pressed", "true");
    expect(onSubmit).toHaveBeenLastCalledWith({ choice: ["r2"] });
    fireEvent.keyDown(screen.getByRole("button", { name: "Road 1" }), { key: "Enter" });
    fireEvent.keyUp(screen.getByRole("button", { name: "Road 1" }), { key: "Enter" });
    expect(onSubmit).toHaveBeenLastCalledWith({ choice: ["r1"] });
    expect(screen.queryByRole("button", { name: "Check" })).toBeNull();
  });

  it("answers a comparison at once too, with a road or that they are the same, and logs each as checked", () => {
    const onSubmit = vi.fn();
    const onEvent = vi.fn();
    renderWithStrata(<PathCountBoard stimulus={{ ...roads, task: "compare" }} onSubmit={onSubmit} onEvent={onEvent} />);
    fireEvent.click(screen.getByRole("button", { name: "Road 1" }));
    expect(onSubmit).toHaveBeenLastCalledWith({ choice: ["r1"] });
    fireEvent.click(screen.getByRole("button", { name: "They are the same" }));
    expect(onSubmit).toHaveBeenLastCalledWith({ choice: ["r1", "r2"] });
    expect(onEvent.mock.calls.map(([e]) => e.action)).toEqual(["select", "check", "select", "check"]);
    expect(screen.queryByRole("button", { name: "Check" })).toBeNull();
  });

  it("has the start's picture walk the right road, and holds what waits for it meanwhile", () => {
    vi.useFakeTimers();
    try {
      const { container } = renderWithStrata(
        <PathCountBoard stimulus={roads} value={{ choice: ["r1"] }} verdict={{ correct: true, score: 1 }} />,
      );
      expect(container.querySelector("[data-walker]")).not.toBeNull();
      expect(screen.queryByRole("img", { name: "dog" })).toBeNull(); // it has set off
      expect(isShowing()).toBe(true);
      act(() => void vi.advanceTimersByTime(3000));
      expect(isShowing()).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("asks who can get there by pressing who, and nobody is an answer", () => {
    const onSubmit = vi.fn();
    const reach: PathCountStimulus = { ...roads, task: "reach", routes: [], starts: ["a"] };
    renderWithStrata(<PathCountBoard stimulus={reach} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    expect(onSubmit).toHaveBeenLastCalledWith({ reach: { a: false } });
    fireEvent.click(screen.getByRole("button", { name: "dog" }));
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    expect(onSubmit).toHaveBeenLastCalledWith({ reach: { a: true } });
  });

  it("names a start by its picture, keeps it to press while the way is shown, and needs every start pictured", () => {
    const unnamed = { id: "a", x: 0.1, y: 0.2, picture: "noto:dog" };
    const reach: PathCountStimulus = {
      ...roads,
      task: "reach",
      routes: [],
      nodes: [unnamed, bone, roads.nodes[2]!],
      starts: ["a"],
    };
    const wrong = { correct: false, score: 0, demo: { path: ["a", "b"] } };
    const { container, unmount } = renderWithStrata(
      <PathCountBoard stimulus={reach} value={{ reach: { a: false } }} verdict={wrong} />,
    );
    expect(container.querySelector("[data-walker]")).not.toBeNull();
    expect(screen.getByRole("button", { name: "dog" })).toBeEnabled();
    unmount();
    const plain = { ...reach, nodes: [{ id: "a", x: 0.1, y: 0.2, label: "1" }, bone, roads.nodes[2]!] };
    renderWithStrata(<PathCountBoard stimulus={plain} />);
    expect(screen.getByRole("button", { name: "Can" })).toBeEnabled();
  });

  it("shows the keyboard's place on a chosen road, and keeps the roads to read once marked", () => {
    const { container, unmount } = renderWithStrata(<PathCountBoard stimulus={roads} value={{ choice: ["r1"] }} />);
    act(() => screen.getByRole("button", { name: "Road 1" }).focus());
    expect(container.querySelector("[data-focus]")).toHaveAttribute("data-focus", "r1");
    unmount();
    renderWithStrata(
      <PathCountBoard stimulus={roads} value={{ choice: ["r1"] }} verdict={{ correct: true, score: 1 }} />,
    );
    const road = screen.getByRole("button", { name: "Road 1" });
    expect(road).toHaveAttribute("aria-disabled", "true");
    expect(road).toHaveAttribute("aria-pressed", "true");
  });

  it("cuts a road's bends and keeps its ends", () => {
    expect(
      roadPath([
        [0, 0],
        [0.5, 0],
        [0.5, 0.5],
      ]),
    ).toBe("M0 0L45 0Q50 0 50 5L50 50");
    expect(roadPath([])).toBe("");
  });
});
