import { act, fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { ManipulativesBoard, manipulativeName } from "../../src/components/manipulatives";
import type { ManipulativesResponse, ManipulativesStimulus } from "../../src/components/manipulatives";
import { renderWithStrata } from "../../src/testing";

const counters: ManipulativesStimulus = {
  kind: "manipulatives",
  items: [{ kind: "counter", supply: 30 }],
  zones: [
    { id: "a", label: "Box A" },
    { id: "b", label: "Box B" },
  ],
};

const last = (spy: ReturnType<typeof vi.fn>) => spy.mock.calls.at(-1)![0] as ManipulativesResponse;
const add = (box: string) => fireEvent.click(screen.getByRole("button", { name: new RegExp(`Add one to ${box}`) }));

describe("ManipulativesBoard", () => {
  it("adds with one tap, shows the count and emits the log the server replays", () => {
    const onChange = vi.fn();
    renderWithStrata(<ManipulativesBoard stimulus={counters} onChange={onChange} now={() => 0} />);
    add("Box A");
    add("Box A");
    expect(last(onChange).zones).toEqual({ a: { counter: 2 }, b: {} });
    expect(within(screen.getByRole("list", { name: "In Box A" })).getAllByRole("button")).toHaveLength(2);
    // pick one up and put it in the other box
    fireEvent.click(screen.getByRole("button", { name: "counter 1 in Box A" }));
    fireEvent.click(screen.getByRole("button", { name: "Put counter in Box B" }));
    expect(last(onChange).zones).toEqual({ a: { counter: 1 }, b: { counter: 1 } });
    expect(last(onChange).events.map((e) => [e.action, e.from, e.target?.zone])).toEqual([
      ["drop", "tray", "a"],
      ["drop", "tray", "a"],
      ["pick", "a", undefined],
      ["drop", "a", "b"],
    ]);
    expect(last(onChange).events.map((e) => e.seq)).toEqual([1, 2, 3, 4]);
  });

  it("takes things back through the tray and by Delete, with undo and start again", () => {
    const onChange = vi.fn();
    renderWithStrata(<ManipulativesBoard stimulus={counters} onChange={onChange} />);
    add("Box A");
    add("Box A");
    fireEvent.click(screen.getByRole("button", { name: "counter 2 in Box A" }));
    fireEvent.click(screen.getByRole("button", { name: "Put it back" }));
    expect(last(onChange).zones.a).toEqual({ counter: 1 });
    fireEvent.keyDown(screen.getByRole("button", { name: "counter 1 in Box A" }), { key: "Delete" });
    expect(last(onChange).zones.a).toEqual({});
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(last(onChange).zones.a).toEqual({ counter: 1 });
    fireEvent.click(screen.getByRole("button", { name: "Start again" }));
    expect(last(onChange).zones.a).toEqual({});
    expect(last(onChange).events.at(-1)!.action).toBe("reset");
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(last(onChange).zones.a).toEqual({ counter: 1 });
  });

  it("keeps preset things fixed and locked zones closed", () => {
    renderWithStrata(
      <ManipulativesBoard
        stimulus={{
          ...counters,
          zones: [
            { id: "a", preset: { counter: 2 }, label: "Box A" },
            { id: "b", locked: true, label: "Box B" },
          ],
        }}
      />,
    );
    expect(screen.getAllByRole("img", { name: /already there/ })).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "counter 1 in Box A" })).toBeNull();
    expect(screen.getByRole("button", { name: /Add one to Box B/ })).toBeDisabled();
  });

  it("respects supply and capacity", () => {
    const onChange = vi.fn();
    renderWithStrata(
      <ManipulativesBoard
        stimulus={{
          ...counters,
          items: [{ kind: "counter", supply: 2 }],
          zones: [
            { id: "a", capacity: 1, label: "Box A" },
            { id: "b", label: "Box B" },
          ],
        }}
        onChange={onChange}
      />,
    );
    add("Box A");
    add("Box A");
    expect(last(onChange).zones.a).toEqual({ counter: 1 });
    add("Box B");
    add("Box B");
    expect(last(onChange).zones.b).toEqual({ counter: 1 });
    expect(screen.getByRole("button", { name: "counter, 0 left" })).toBeDisabled();
  });

  it("chooses a kind from the tray when there are several", () => {
    const onChange = vi.fn();
    renderWithStrata(
      <ManipulativesBoard
        stimulus={{
          ...counters,
          items: [
            { kind: "p10", value: 10 },
            { kind: "egg-red", colour: "red" },
          ],
        }}
        onChange={onChange}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Box A, 0 in it" }));
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "10p coin" }));
    fireEvent.click(screen.getByRole("button", { name: "Put 10p coin in Box A" }));
    fireEvent.click(screen.getByRole("button", { name: "egg red" }));
    fireEvent.click(screen.getByRole("button", { name: "Put egg red in Box A" }));
    expect(last(onChange).zones.a).toEqual({ p10: 1, "egg-red": 1 });
    expect(manipulativeName({ kind: "p200", value: 200 })).toBe("£2 coin");
  });

  it("ignores a touch while a pen is down and a second finger", () => {
    const onChange = vi.fn();
    renderWithStrata(<ManipulativesBoard stimulus={counters} onChange={onChange} />);
    const box = screen.getByRole("button", { name: /Add one to Box A/ });
    fireEvent.pointerDown(box, { pointerType: "pen", isPrimary: true });
    fireEvent.pointerDown(box, { pointerType: "touch", isPrimary: true });
    fireEvent.click(box);
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.pointerUp(box, { pointerType: "pen" });
    fireEvent.pointerDown(box, { pointerType: "touch", isPrimary: false });
    fireEvent.click(box);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("records number boxes and submits", () => {
    const onSubmit = vi.fn();
    renderWithStrata(<ManipulativesBoard stimulus={{ ...counters, inputs: ["total"] }} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText("total"), { target: { value: "7" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    expect(last(onSubmit).inputs).toEqual({ total: 7 });
    expect(last(onSubmit).events.map((e) => e.action)).toEqual(["input", "check"]);
    fireEvent.change(screen.getByLabelText("total"), { target: { value: "x" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    expect(last(onSubmit).inputs).toEqual({});
  });

  it("shows why it is not yet right and keeps the arrangement; a right answer locks", () => {
    const { rerender } = renderWithStrata(<ManipulativesBoard stimulus={counters} />);
    add("Box A");
    rerender(
      <ManipulativesBoard
        stimulus={counters}
        verdict={{ correct: false, rules: [{ passed: false, message: "Box A must have 2. It has 1." }] }}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Not yet");
    expect(screen.getByRole("status")).toHaveTextContent("It has 1.");
    expect(screen.getByRole("button", { name: "counter 1 in Box A" })).toBeEnabled();
    rerender(<ManipulativesBoard stimulus={counters} verdict={{ correct: true }} />);
    expect(screen.getByRole("button", { name: "counter 1 in Box A" })).toBeDisabled();
  });

  it("caps the event log at the last 500", () => {
    const onChange = vi.fn();
    renderWithStrata(<ManipulativesBoard stimulus={{ ...counters, inputs: ["n"] }} onChange={onChange} />);
    act(() => {
      for (let i = 0; i < 505; i++) fireEvent.change(screen.getByLabelText("n"), { target: { value: String(i) } });
    });
    expect(last(onChange).events).toHaveLength(500);
    expect(last(onChange).events[0]!.seq).toBe(6);
  });

  it("starts again for a new stimulus", () => {
    const { rerender } = renderWithStrata(<ManipulativesBoard stimulus={counters} />);
    add("Box A");
    rerender(<ManipulativesBoard stimulus={{ ...counters, zones: [{ id: "c", label: "Box C" }] }} />);
    expect(screen.getByRole("button", { name: "Add one to Box C, it has 0" })).toBeInTheDocument();
  });

  it("moves one matchstick by two taps or keys, and adds and removes spare ones", () => {
    const onChange = vi.fn();
    const sticks: ManipulativesStimulus = {
      kind: "manipulatives",
      items: [],
      zones: [],
      sticks: {
        slots: [
          { id: "s1", x1: 0, y1: 0, x2: 0, y2: 40 },
          { id: "s2", x1: 20, y1: 0, x2: 20, y2: 40 },
        ],
        preset: ["s1"],
      },
    };
    const { rerender } = renderWithStrata(<ManipulativesBoard stimulus={sticks} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Stick place 2, empty" }));
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Stick place 1, stick" }));
    fireEvent.keyDown(screen.getByRole("button", { name: "Stick place 2, empty" }), { key: "Enter" });
    expect(last(onChange).sticks).toEqual(["s2"]);
    expect(last(onChange).events.at(-1)).toMatchObject({ action: "drop", from: "s1", target: { stick: "s2" } });
    rerender(
      <ManipulativesBoard stimulus={{ ...sticks, items: [{ kind: "stick", supply: 1 }] }} onChange={onChange} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Sticks" }));
    fireEvent.click(screen.getByRole("button", { name: "Stick place 2, empty" }));
    expect(last(onChange).sticks).toEqual(["s1", "s2"]);
    fireEvent.click(screen.getByRole("button", { name: "Stick place 1, stick" }));
    expect(last(onChange).sticks).toEqual(["s2"]);
  });
});
