import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import {
  PathCountBoard,
  pathJoined,
  snapTrace,
  traceStep,
  type PathCountStimulus,
} from "../../src/components/path-count";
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
