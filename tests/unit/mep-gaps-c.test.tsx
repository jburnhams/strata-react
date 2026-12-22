import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { CoinModelBoard, type CoinModelStimulus } from "../../src/components/coin-model";
import { idsInside, insidePath } from "../../src/components/ink-gesture";
import {
  ManipulativesBoard,
  type ManipulativesResponse,
  type ManipulativesStimulus,
} from "../../src/components/manipulatives";
import { PartWholeBoard } from "../../src/components/part-whole";
import { PatternContinueBoard, type PatternContinueStimulus } from "../../src/components/pattern-continue";
import { cellMark } from "../../src/lib/stroke-shapes";
import { renderWithStrata } from "../../src/testing";

// Behaviour of the MEP spec clauses the first build missed: drags that show and finish, pen gestures, and feedback.

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const last = <T,>(spy: ReturnType<typeof vi.fn>) => spy.mock.calls.at(-1)![0] as T;
const at = (x: number, y: number, type = "mouse") => ({
  clientX: x,
  clientY: y,
  pointerId: 1,
  pointerType: type,
  button: 0,
  isPrimary: true,
});

/** jsdom has no layout: give every element the box its selector names, else nothing. */
function layout(boxes: Record<string, [number, number, number, number]>) {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const found = Object.entries(boxes).find(([selector]) => this.matches(selector));
    const [x, y, w, h] = found?.[1] ?? [0, 0, 0, 0];
    return { x, y, left: x, top: y, width: w, height: h, right: x + w, bottom: y + h, toJSON: () => ({}) } as DOMRect;
  });
}

describe("cellMark", () => {
  const line = (from: [number, number], to: [number, number]) =>
    Array.from(
      { length: 11 },
      (_, i) => [from[0] + ((to[0] - from[0]) * i) / 10, from[1] + ((to[1] - from[1]) * i) / 10] as const,
    );
  it("tells the pattern's marks apart and says ? when unsure", () => {
    expect(cellMark([line([28, 4], [28, 50])], 56)).toBe("line");
    expect(cellMark([line([5, 5], [50, 50]), line([50, 5], [5, 50])], 56)).toBe("cross");
    expect(
      cellMark(
        [
          [
            [28, 28],
            [29, 29],
          ],
        ],
        56,
      ),
    ).toBe("dot");
    const hoop = Array.from(
      { length: 25 },
      (_, i) => [28 + 20 * Math.cos((i / 24) * 6.28), 28 + 20 * Math.sin((i / 24) * 6.28)] as const,
    );
    expect(cellMark([hoop], 56)).toBe("hoop");
    const wave = Array.from({ length: 41 }, (_, i) => [4 + i * 1.2, 28 + 10 * Math.sin((i / 40) * 12.5)] as const);
    expect(cellMark([wave], 56)).toBe("wave");
    expect(cellMark([line([5, 5], [20, 5]), line([5, 40], [20, 40])], 56)).toBe("?");
    expect(cellMark([], 56)).toBe("?");
  });
});

describe("InkGesture geometry", () => {
  it("finds what a ring goes round", () => {
    const ring = [
      [0, 0],
      [100, 0],
      [100, 100],
      [0, 100],
    ] as const;
    expect(insidePath([50, 50], ring)).toBe(true);
    expect(insidePath([150, 50], ring)).toBe(false);
    document.body.innerHTML = '<div id="r"><i data-ink-id="a"></i><i data-ink-id="b"></i></div>';
    layout({ '[data-ink-id="a"]': [10, 10, 10, 10], '[data-ink-id="b"]': [200, 10, 10, 10] });
    expect(idsInside(document.getElementById("r")!, ring)).toEqual(["a"]);
  });
});

const coins: CoinModelStimulus = {
  kind: "coin_model",
  task: "group",
  instruction: "Make groups of 7p.",
  min_groups: 1,
  coins: [
    { id: "a", p: 5 },
    { id: "b", p: 2 },
    { id: "c", p: 1 },
  ],
};

describe("CoinModelBoard", () => {
  it("rings coins into a group with a pen", () => {
    const onChange = vi.fn();
    layout({
      '[data-ink-id="a"]': [10, 10, 20, 20],
      '[data-ink-id="b"]': [40, 10, 20, 20],
      '[data-ink-id="c"]': [300, 10, 20, 20],
    });
    renderWithStrata(<CoinModelBoard stimulus={coins} onChange={onChange} />);
    const coin = screen.getByRole("button", { name: "5p coin 1" });
    fireEvent.pointerDown(coin, at(0, 0, "pen"));
    for (const [x, y] of [
      [80, 0],
      [80, 50],
      [0, 50],
      [0, 2],
    ])
      fireEvent.pointerMove(coin, at(x!, y!, "pen"));
    fireEvent.pointerUp(coin, at(0, 1, "pen"));
    expect(last<{ groups: string[][] }>(onChange).groups).toEqual([["a", "b"], []]);
  });

  it("counts a wrong group on from the biggest coin", () => {
    renderWithStrata(
      <CoinModelBoard
        stimulus={coins}
        value={{ groups: [["b", "a", "c"]] }}
        verdict={{
          correct: false,
          score: 0,
          item_statuses: ["wrong"],
          item_messages: ["This group makes 8p, we need 7p"],
        }}
      />,
    );
    screen.getByRole("group", { name: "Count on: Group 1" });
    expect(screen.getByText("This group makes 8p, we need 7p")).toBeInTheDocument();
    const totals = [...document.querySelectorAll('[aria-label="Count on: Group 1"] li .type-title')].map(
      (e) => e.textContent,
    );
    expect(totals).toEqual(["5p", "7p", "8p"]);
  });

  it("shows nothing to count before a check", () => {
    renderWithStrata(<CoinModelBoard stimulus={coins} />);
    expect(screen.queryByRole("group", { name: /Count on/ })).toBeNull();
  });
});

const eggs: ManipulativesStimulus = {
  kind: "manipulatives",
  items: [
    { kind: "egg", supply: 0 },
    { kind: "egg-red", colour: "red" },
  ],
  zones: [{ id: "z", label: "Eggs", preset: { egg: 2 }, paint: ["egg-red"], dot_strip: true }],
};

describe("ManipulativesBoard", () => {
  it("colours things with a tapped paint and keeps their number", () => {
    const onChange = vi.fn();
    renderWithStrata(<ManipulativesBoard stimulus={eggs} onChange={onChange} />);
    expect(screen.queryByRole("button", { name: /^egg, / })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "egg red" }));
    fireEvent.click(screen.getByRole("button", { name: "egg 1 in Eggs" }));
    const response = last<ManipulativesResponse>(onChange);
    expect(response.zones.z).toEqual({ egg: 1, "egg-red": 1 });
    expect(response.events.at(-1)).toMatchObject({ action: "colour", replaces: "egg", target: { zone: "z" } });
    screen.getByRole("img", { name: "Dot strip for Eggs: 2" });
  });

  it("takes back an added thing dragged out of every box", () => {
    const onChange = vi.fn();
    layout({ "[data-zone]": [0, 100, 200, 100], "[data-tray]": [0, 0, 200, 50] });
    renderWithStrata(
      <ManipulativesBoard
        stimulus={{ kind: "manipulatives", items: [{ kind: "apple" }], zones: [{ id: "z", label: "Box" }] }}
        onChange={onChange}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Add one to Box/ }));
    const apple = screen.getByRole("button", { name: "apple 1 in Box" });
    fireEvent.pointerDown(apple, at(10, 110));
    act(() => void window.dispatchEvent(new PointerEvent("pointermove", at(400, 400))));
    expect(document.querySelector("[data-drag-ghost]")).not.toBeNull();
    act(() => void window.dispatchEvent(new PointerEvent("pointerup", at(400, 400))));
    expect(last<ManipulativesResponse>(onChange).zones.z).toEqual({});
  });

  it("points at the boxes a failing rule is about", () => {
    renderWithStrata(
      <ManipulativesBoard
        stimulus={eggs}
        verdict={{ correct: false, zones: { z: "wrong" }, rules: [{ passed: false, message: "Too few." }] }}
      />,
    );
    expect(document.querySelector('[data-zone="z"]')!.className).toContain("beckon");
    screen.getByText("Too few.");
  });
});

describe("PartWholeBoard", () => {
  it("draws an open column the learner writes whole and all, with named parts", () => {
    const onChange = vi.fn();
    renderWithStrata(
      <PartWholeBoard
        stimulus={{
          kind: "part_whole",
          mode: "share",
          instruction: "Split.",
          allow_impossible: false,
          rows: [{ whole: null, parts: [null, null], names: ["Ann", "Ben"] }],
        }}
        onChange={onChange}
      />,
    );
    fireEvent.change(screen.getByRole("textbox", { name: "Split 1, Ann" }), { target: { value: "3" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Split 1, whole" }), { target: { value: "7" } });
    expect(last(onChange)).toEqual({ rows: [[3, null, 7]] });
  });

  it("draws strips joined under their whole", () => {
    renderWithStrata(
      <PartWholeBoard
        stimulus={{
          kind: "part_whole",
          mode: "equal-strips",
          instruction: "Cut.",
          allow_impossible: false,
          rows: [{ whole: 10, parts: [null, null] }],
        }}
      />,
    );
    expect(document.querySelector('[data-diagram="strip"]')).not.toBeNull();
  });
});

const strokes: PatternContinueStimulus = {
  kind: "pattern_continue",
  mode: "strokes",
  input: "pen",
  instruction: "Carry on the pattern.",
  rows: [{ shown: [{ token: "line" }, { token: "dot" }, { token: "line" }, { token: "dot" }], ask: 2 }],
  bank: [{ token: "line" }, { token: "dot" }],
};

describe("PatternContinueBoard", () => {
  it("reads a mark drawn in a slot, and the bank still answers without drawing", () => {
    const onChange = vi.fn();
    layout({ "[data-draw-slot]": [0, 0, 56, 56] });
    renderWithStrata(<PatternContinueBoard stimulus={strokes} onChange={onChange} />);
    const slot = screen.getByRole("button", { name: "Row 1, space 1, empty" });
    fireEvent.pointerDown(slot, at(28, 4, "pen"));
    for (const y of [20, 35, 50]) fireEvent.pointerMove(slot, at(28, y, "pen"));
    fireEvent.pointerUp(slot, at(28, 50, "pen"));
    expect(last(onChange)).toEqual({ rows: [["line", null]] });
    fireEvent.click(screen.getByRole("button", { name: "dot" }));
    expect(last(onChange)).toEqual({ rows: [["line", "dot"]] });
  });

  it("points at the first wrong slot and says the unit again, one item at a time", () => {
    vi.useFakeTimers();
    renderWithStrata(
      <PatternContinueBoard
        stimulus={{ ...strokes, input: "choose" }}
        verdict={{ correct: false, score: 0, item_statuses: [undefined, "wrong"] }}
      />,
    );
    screen.getByRole("button", { name: /space 2, empty, look here/ });
    screen.getByText("Say it with me: line, dot\u2026");
    const saying = () => [...document.querySelectorAll("[data-saying]")].map((e) => e.getAttribute("aria-label"));
    expect(saying()).toEqual(["line"]);
    act(() => void vi.advanceTimersByTime(800));
    expect(saying()).toEqual(["dot"]);
  });

  it("asks for the rule of an open row", () => {
    renderWithStrata(
      <PatternContinueBoard
        stimulus={{ ...strokes, mode: "open", input: "choose" }}
        verdict={{ correct: false, score: 0, reason: "review" }}
      />,
    );
    screen.getByText("What is your rule?");
  });

  it("draws counted items as that many", () => {
    renderWithStrata(
      <PatternContinueBoard
        stimulus={{ ...strokes, input: "choose", rows: [{ shown: [{ token: "dot", count: 3 }], ask: 1 }] }}
      />,
    );
    expect(document.querySelector('[data-count="3"]')!.children).toHaveLength(3);
  });
});
