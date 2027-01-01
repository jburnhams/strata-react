import { fireEvent, screen } from "@testing-library/react";
import * as React from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import {
  NumberLineMarkingBoard,
  applyNumberLineEvent,
  emptyNumberLineResponse,
  numberLineLayout,
  replayNumberLineEvents,
  snapToTick,
  type NumberLineEvent,
  type NumberLineMarkingResponse,
  type NumberLineMarkingStimulus,
  type NumberLineSpec,
} from "../../src/components/number-line-marking";
import { renderWithStrata } from "../../src/testing";

const line = (over: Partial<NumberLineSpec> = {}): NumberLineSpec => ({
  id: "L1",
  start: 0,
  end: 10,
  step: 1,
  shape: "straight",
  labels: [0, 10],
  dots: [],
  ...over,
});
const stim = (over: Partial<NumberLineMarkingStimulus>): NumberLineMarkingStimulus => ({
  kind: "number_line_marking",
  task: "mark",
  instruction: "Do it",
  lines: [line()],
  ...over,
});
const surface = (n = 1) => screen.getByRole("group", { name: new RegExp(`^Line ${n}, `) });
const number = (name: string, l = 1) => screen.getByRole("button", { name: `Line ${l}, number ${name}` });

function rect(el: Element, width: number, height: number) {
  vi.spyOn(el, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, width, height));
}
const tap = (el: Element, x: number, y: number, pointerType = "touch") => {
  fireEvent.pointerDown(el, { clientX: x, clientY: y, pointerType });
  fireEvent.pointerUp(el, { clientX: x, clientY: y, pointerType });
};

describe("NumberLineMarkingBoard", () => {
  it("marks and unmarks with the keyboard buttons and replays to the same response", () => {
    const events: NumberLineEvent[] = [];
    const change = vi.fn();
    const stimulus = stim({});
    renderWithStrata(<NumberLineMarkingBoard stimulus={stimulus} onChange={change} onEvent={(e) => events.push(e)} />);
    fireEvent.click(number("eight"));
    fireEvent.click(number("three"));
    fireEvent.click(screen.getByRole("button", { name: "Line 1, number three, marked" }));
    expect(change).toHaveBeenLastCalledWith({ marks: [[8]] });
    expect(events.map((e) => e.action)).toEqual(["mark", "mark", "unmark"]);
    expect(events[0]).toMatchObject({ seq: 1, pointer: "key", target: { line: 0, value: 8 } });
    expect(replayNumberLineEvents(stimulus, events)).toEqual({ marks: [[8]] });
  });

  it("moves focus along the line with arrows, Home and End", () => {
    renderWithStrata(<NumberLineMarkingBoard stimulus={stim({})} />);
    number("zero").focus();
    fireEvent.keyDown(number("zero"), { key: "ArrowRight" });
    expect(number("one")).toHaveFocus();
    fireEvent.keyDown(number("one"), { key: "End" });
    expect(number("ten")).toHaveFocus();
    fireEvent.keyDown(number("ten"), { key: "Home" });
    expect(number("zero")).toHaveFocus();
    expect(number("zero")).toHaveAttribute("tabindex", "0");
    expect(number("ten")).toHaveAttribute("tabindex", "-1");
  });

  it("records the tick under a tap with 31 ticks at 360px", () => {
    const change = vi.fn();
    const many = stim({ lines: [line({ end: 30 })] });
    renderWithStrata(<NumberLineMarkingBoard stimulus={many} onChange={change} />);
    rect(surface(), 360, 100);
    const { points } = numberLineLayout(many.lines[0]!);
    const spacing = points[1]![0] - points[0]![0];
    tap(surface(), points[17]![0] + spacing * 0.45, 55);
    expect(change).toHaveBeenLastCalledWith({ marks: [[17]] });
  });

  it("shows a magnifier while pressing crowded ticks and commits on lift", () => {
    const change = vi.fn();
    renderWithStrata(<NumberLineMarkingBoard stimulus={stim({ lines: [line({ end: 30 })] })} onChange={change} />);
    rect(surface(), 360, 100);
    fireEvent.pointerDown(surface(), { clientX: 20, clientY: 55, pointerType: "touch" });
    expect(document.querySelector("[data-magnifier]")).toHaveTextContent("0");
    expect(change).not.toHaveBeenCalled();
    fireEvent.pointerCancel(surface());
    expect(document.querySelector("[data-magnifier]")).toBeNull();
  });

  it("ignores a palm while the pen is down, and taps far from the line", () => {
    const change = vi.fn();
    renderWithStrata(<NumberLineMarkingBoard stimulus={stim({})} onChange={change} />);
    rect(surface(), 360, 100);
    fireEvent.pointerDown(surface(), { clientX: 20, clientY: 55, pointerType: "pen" });
    tap(surface(), 340, 55, "touch");
    expect(change).not.toHaveBeenCalled();
    fireEvent.pointerUp(surface(), { clientX: 20, clientY: 55, pointerType: "pen" });
    expect(change).toHaveBeenLastCalledWith({ marks: [[0]] });
    change.mockClear();
    tap(surface(), 180, 400);
    expect(change).not.toHaveBeenCalled();
  });

  it("colours by tap and swipe, and erases", () => {
    const change = vi.fn();
    renderWithStrata(
      <NumberLineMarkingBoard stimulus={stim({ task: "colour", palette: ["green", "red"] })} onChange={change} />,
    );
    rect(surface(), 360, 100);
    fireEvent.pointerDown(surface(), { clientX: 20, clientY: 55, pointerType: "touch" });
    fireEvent.pointerMove(surface(), { clientX: 52, clientY: 55, pointerType: "touch" });
    fireEvent.pointerMove(surface(), { clientX: 84, clientY: 55, pointerType: "touch" });
    fireEvent.pointerUp(surface(), { clientX: 84, clientY: 55, pointerType: "touch" });
    expect(change).toHaveBeenLastCalledWith({ colours: [{ "0": "green", "1": "green", "2": "green" }] });
    expect(screen.getByRole("button", { name: "Line 1, number one, green" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "eraser" }));
    fireEvent.click(screen.getByRole("button", { name: "Line 1, number one, green" }));
    expect(change).toHaveBeenLastCalledWith({ colours: [{ "0": "green", "2": "green" }] });
  });

  it("types labels under ticks, including a spare box past the end", () => {
    const change = vi.fn();
    renderWithStrata(
      <NumberLineMarkingBoard
        stimulus={stim({ task: "label", lines: [line({ end: 3, labels: [0], spare: true })] })}
        onChange={change}
      />,
    );
    fireEvent.click(number("zero"));
    expect(screen.queryByRole("textbox")).toBeNull();
    fireEvent.click(number("two"));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "2x" } });
    expect(change).toHaveBeenLastCalledWith({ labels: [[null, null, 2, null, null]] });
    fireEvent.click(screen.getByRole("button", { name: "Extra box after 3" }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "4" } });
    expect(change).toHaveBeenLastCalledWith({ labels: [[null, null, 2, null, 4]] });
  });

  it("joins a card by tapping it then a point, replacing its earlier join", () => {
    const change = vi.fn();
    const stimulus = stim({ task: "join-point", cards: [{ id: "c1", label: "2 + 3" }] });
    renderWithStrata(<NumberLineMarkingBoard stimulus={stimulus} onChange={change} />);
    fireEvent.click(screen.getByRole("button", { name: "Card A, 2 + 3, not joined" }));
    fireEvent.click(number("five"));
    expect(change).toHaveBeenLastCalledWith({ joins: [{ card: "c1", value: 5 }] });
    fireEvent.click(screen.getByRole("button", { name: "Card A, 2 + 3, joined to 5" }));
    fireEvent.click(number("six"));
    expect(change).toHaveBeenLastCalledWith({ joins: [{ card: "c1", value: 6 }] });
  });

  it("joins a card by dragging it onto a line", () => {
    const change = vi.fn();
    const stimulus = stim({
      task: "join-line",
      lines: [line(), line({ id: "L2" })],
      cards: [{ id: "c1", label: "x" }],
    });
    renderWithStrata(<NumberLineMarkingBoard stimulus={stimulus} onChange={change} />);
    rect(surface(1), 360, 100);
    vi.spyOn(surface(2), "getBoundingClientRect").mockReturnValue(new DOMRect(0, 200, 360, 100));
    const card = screen.getByRole("button", { name: "Card A, x, not joined" });
    vi.spyOn(card, "getBoundingClientRect").mockReturnValue(new DOMRect(80, 400, 48, 48));
    const at = (clientX: number, clientY: number) => ({ clientX, clientY, pointerId: 1, pointerType: "touch" });
    fireEvent.pointerDown(card, at(100, 420));
    fireEvent.pointerMove(card, at(100, 330));
    fireEvent.pointerUp(card, at(100, 250));
    expect(change).toHaveBeenLastCalledWith({ joins: [{ card: "c1", line: "L2" }] });
  });

  it("takes a typed result for a pupil card", () => {
    const change = vi.fn();
    const stimulus = stim({ task: "join-point", cards: [{ id: "p", label: "mine", pupil: true }] });
    renderWithStrata(<NumberLineMarkingBoard stimulus={stimulus} onChange={change} />);
    fireEvent.change(screen.getByRole("textbox", { name: "Your result for mine" }), { target: { value: "4" } });
    expect(change).toHaveBeenLastCalledWith({ joins: [], results: { p: 4 } });
  });

  it("chains jumps from the start and undoes the last", () => {
    const change = vi.fn();
    renderWithStrata(<NumberLineMarkingBoard stimulus={stim({ task: "jumps", starts: [0] })} onChange={change} />);
    const undo = screen.getByRole("button", { name: "Undo jump on line 1" });
    expect(undo).toBeDisabled();
    fireEvent.click(number("zero"));
    expect(change).not.toHaveBeenCalled();
    fireEvent.click(number("three"));
    fireEvent.click(number("six"));
    expect(change).toHaveBeenLastCalledWith({
      jumps: [
        [
          [0, 3],
          [3, 6],
        ],
      ],
    });
    expect(screen.getByText("Jumps: 0 to 3, 3 to 6")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Undo jump on line 1" }));
    expect(change).toHaveBeenLastCalledWith({ jumps: [[[0, 3]]] });
  });

  it("only shows arcs for a show task, with nothing to press", () => {
    renderWithStrata(<NumberLineMarkingBoard stimulus={stim({ task: "show", arcs: [[[0, 5]]] })} onSubmit={vi.fn()} />);
    expect(document.querySelector('[data-arc="0-5"]')).not.toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows statuses, disables, and submits", () => {
    const submit = vi.fn();
    const { unmount } = renderWithStrata(
      <NumberLineMarkingBoard
        stimulus={stim({})}
        value={{ marks: [[2]] }}
        verdict={{ correct: false, score: 0, item_statuses: ["wrong"] }}
        onSubmit={submit}
      />,
    );
    expect(surface()).toHaveAccessibleName("Line 1, zero to ten, wrong");
    // A miss can be put right and sent again; `disabled` is what ends it.
    expect(screen.getByRole("button", { name: "Check" })).toBeEnabled();
    unmount();
    renderWithStrata(<NumberLineMarkingBoard stimulus={stim({})} disabled />);
    expect(number("one")).toBeDisabled();
  });
});

describe("another go at a number line", () => {
  function Retry({ change }: { change: (r: unknown) => void }) {
    const [verdict, setVerdict] = React.useState<{ correct: boolean; score: number; item_statuses: ["wrong"] } | null>({
      correct: false,
      score: 0,
      item_statuses: ["wrong"],
    });
    const [value, setValue] = React.useState<NumberLineMarkingResponse>({ marks: [[2]] });
    return (
      <>
        <button type="button" onClick={() => setVerdict(null)}>
          clear
        </button>
        <NumberLineMarkingBoard
          stimulus={stim({})}
          value={value}
          verdict={verdict}
          onChange={(r) => {
            setVerdict(null);
            setValue(r);
            change(r);
          }}
        />
      </>
    );
  }

  it("keeps the mark that began it, and takes the wrong ones off when nothing has been changed", () => {
    const change = vi.fn();
    const { unmount } = renderWithStrata(<Retry change={change} />);
    fireEvent.click(number("three"));
    expect(change).toHaveBeenLastCalledWith({ marks: [[2, 3]] });
    unmount();
    renderWithStrata(<Retry change={change} />);
    fireEvent.click(screen.getByRole("button", { name: "clear" }));
    expect(change).toHaveBeenLastCalledWith({ marks: [[]] });
  });
});

describe("number line geometry and events", () => {
  it.each(["straight", "vertical", "zigzag", "spiral"] as const)("places %s ticks apart and snaps to each", (shape) => {
    for (const end of [1, 10, 30]) {
      const { height, points } = numberLineLayout(line({ end, shape }));
      expect(points).toHaveLength(end + 1);
      points.forEach(([x, y], i) => {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(360);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(height);
        expect(snapToTick(points, x, y)).toBe(i);
      });
    }
  });

  it("snaps nothing beyond the hit radius", () => {
    expect(snapToTick(numberLineLayout(line()).points, 180, 200)).toBeNull();
  });

  it("leaves the response alone for events that cannot apply", () => {
    const stimulus = stim({});
    const empty = emptyNumberLineResponse(stimulus);
    for (const action of ["mark", "colour", "label", "join", "hop", "undo", "check"] as const)
      expect(applyNumberLineEvent(stimulus, empty, { seq: 1, t_ms: 0, pointer: "key", action })).toBe(empty);
    expect(emptyNumberLineResponse(stim({ task: "show" }))).toEqual({});
  });
});
