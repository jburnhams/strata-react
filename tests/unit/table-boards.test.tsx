import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { CombinationsBoard, type CombinationsStimulus } from "../../src/components/combinations";
import { GrowingPatternBoard, type GrowingPatternStimulus } from "../../src/components/growing-pattern";
import { RuleRewriteBoard, type RuleRewriteStimulus } from "../../src/components/rule-rewrite";
import { renderWithStrata } from "../../src/testing";

const tap = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const type = (name: string, text: string) =>
  fireEvent.change(screen.getByRole("textbox", { name }), { target: { value: text } });
const last = (fn: ReturnType<typeof vi.fn>) => fn.mock.calls.at(-1)![0] as unknown;

const groups = [
  { id: "A", label: "Ann" },
  { id: "B", label: "Bob" },
];
const share: CombinationsStimulus = {
  kind: "combinations",
  way: "share",
  prompt: "Share the things.",
  items: [
    { id: "r", colour: "red", art: "ball" },
    { id: "g", colour: "green", art: "ball" },
  ],
  groups,
  given: [{ A: ["r"], B: ["g"] }],
};
const chain: CombinationsStimulus = {
  kind: "combinations",
  way: "chain",
  prompt: "Take away 2 as many times as you can.",
  direction: "down",
  rows: [{ start: 5, sign: "\u2212" }],
};

describe("CombinationsBoard", () => {
  it("keeps a way from taps and refuses the printed one and a repeat", () => {
    const onChange = vi.fn();
    renderWithStrata(<CombinationsBoard stimulus={share} onChange={onChange} />);
    const put = (thing: string, who: string) => {
      tap(thing);
      tap(`Put it in ${who}`);
    };
    expect(screen.getByRole("button", { name: "Keep this way" })).toBeDisabled();
    put("red ball", "Ann");
    put("green ball", "Bob");
    tap("Keep this way");
    expect(screen.getByRole("status")).toHaveTextContent("You have that way already.");
    expect(onChange).not.toHaveBeenCalled();
    put("green ball", "Ann");
    tap("Keep this way");
    expect(last(onChange)).toEqual({ ways: [{ A: ["r", "g"], B: [] }], impossible: false });
    put("red ball", "Ann");
    put("green ball", "Ann");
    tap("Keep this way");
    expect(screen.getByRole("status")).toHaveTextContent("You have that way already.");
    expect(onChange).toHaveBeenCalledTimes(1);
    tap("Remove way 1");
    expect(last(onChange)).toEqual({ ways: [], impossible: false });
  });

  it("counts a split the same with its groups swapped, and can say it cannot be done", () => {
    const onChange = vi.fn();
    renderWithStrata(
      <CombinationsBoard
        stimulus={{ ...share, way: "split", given: [{ A: ["r"], B: ["g"] }], allow_impossible: true }}
        onChange={onChange}
      />,
    );
    tap("green ball");
    tap("Put it in Ann");
    tap("red ball");
    tap("Put it in Bob");
    tap("Keep this way");
    expect(onChange).not.toHaveBeenCalled();
    tap("Cannot be done");
    expect(last(onChange)).toEqual({ ways: [], impossible: true });
  });

  it("takes coins from a supply and counts them in any order", () => {
    const onChange = vi.fn();
    renderWithStrata(
      <CombinationsBoard
        stimulus={{ kind: "combinations", way: "coins", prompt: "Pay 3p.", coins: [1, 2] }}
        onChange={onChange}
      />,
    );
    const coin = (c: string) => {
      tap(`${c} coin`);
      tap("Put it in Purse");
    };
    coin("1p");
    coin("2p");
    tap("Keep this way");
    coin("2p");
    coin("1p");
    tap("Keep this way");
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(last(onChange)).toEqual({ ways: [[1, 2]], impossible: false });
  });

  it("builds a chain a step at a time", () => {
    const onSubmit = vi.fn();
    renderWithStrata(<CombinationsBoard stimulus={chain} onSubmit={onSubmit} />);
    type("Step 1 from 5", "2");
    tap("Another step from 5");
    tap("Tile 2");
    fireEvent.click(screen.getByRole("textbox", { name: "Step 2 from 5" }).closest("[data-tile-target]")!);
    type("Left over from 5", "1");
    tap("Check");
    expect(last(onSubmit)).toEqual({ chains: [["5", "\u2212", "2", "\u2212", "2", "=", "1"]] });
  });

  it("walks a wrong chain with the learner's own numbers", () => {
    renderWithStrata(
      <CombinationsBoard
        stimulus={chain}
        value={{ chains: [["5", "\u2212", "2", "=", "1"]] }}
        verdict={{ correct: false, score: 0 }}
      />,
    );
    expect(screen.getByRole("list", { name: "Your steps from 5" })).toHaveTextContent("5 take away 2 is 3");
  });
});

const differences: GrowingPatternStimulus = {
  kind: "growing_pattern",
  mode: "differences",
  prompt: "Carry on.",
  rows: [{ shown: ["1", "2"], ask: 1 }],
  ask_diffs: true,
};

describe("GrowingPatternBoard", () => {
  it("reports terms and the differences under the gaps", () => {
    const onSubmit = vi.fn();
    renderWithStrata(<GrowingPatternBoard stimulus={differences} onSubmit={onSubmit} />);
    type("Number 3", "4");
    type("Difference from number 1 to number 2", "1");
    type("Difference from number 2 to number 3", "2");
    tap("Check");
    expect(last(onSubmit)).toEqual({ rows: [["4"]], diffs: [["1", "2"]] });
  });

  it("sends a rule as steps and runs it after a wrong check", () => {
    const stimulus: GrowingPatternStimulus = {
      kind: "growing_pattern",
      mode: "rule",
      prompt: "Carry on.",
      rows: [{ shown: ["1", "2"], ask: 1 }],
      rule_entry: "steps",
    };
    const onSubmit = vi.fn();
    const { unmount } = renderWithStrata(<GrowingPatternBoard stimulus={stimulus} onSubmit={onSubmit} />);
    type("Row 1, space 1", "4");
    tap("Step: add");
    tap("1");
    tap("Step: times");
    tap("2");
    tap("Check");
    const response = {
      rows: [["4"]],
      rules: [
        [
          ["+", 1],
          ["\u00d7", 2],
        ],
      ],
    };
    expect(last(onSubmit)).toEqual(response);
    unmount();
    renderWithStrata(
      <GrowingPatternBoard
        stimulus={stimulus}
        value={{ rows: [["5"]], rules: [[["+", 1]]] }}
        verdict={{ correct: false, score: 0 }}
      />,
    );
    expect(screen.getByRole("list", { name: "Your rule, step by step" })).toHaveTextContent(
      "2 add 1 is 3, you wrote 5",
    );
  });

  it("starts a one-change row with the piece laid and points at the failing pair", () => {
    const stimulus: GrowingPatternStimulus = {
      kind: "growing_pattern",
      mode: "one_change",
      prompt: "Change one thing.",
      bank: [
        { id: "a", shape: "square", colour: "red", size: "big" },
        { id: "b", shape: "circle", colour: "blue", size: "big" },
      ],
      rows: [{ shown: ["a"], ask: 1 }],
      length: 2,
    };
    const onSubmit = vi.fn();
    const { unmount } = renderWithStrata(<GrowingPatternBoard stimulus={stimulus} onSubmit={onSubmit} />);
    tap("big blue circle");
    tap("Check");
    expect(last(onSubmit)).toEqual({ rows: [["a", "b"]] });
    unmount();
    renderWithStrata(
      <GrowingPatternBoard stimulus={stimulus} value={{ rows: [["a", "b"]] }} verdict={{ correct: false, score: 0 }} />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("These two change more than one thing.");
  });

  it("shades and clears shapes, and counts what was written", () => {
    const onChange = vi.fn();
    const { unmount } = renderWithStrata(
      <GrowingPatternBoard
        stimulus={{ kind: "growing_pattern", mode: "shade", prompt: "Shade.", cells: 4, shaded: [0] }}
        onChange={onChange}
      />,
    );
    tap("Shape 3, not shaded");
    expect(last(onChange)).toEqual({ shaded: [2] });
    tap("Shape 3, shaded");
    expect(last(onChange)).toEqual({ shaded: [] });
    expect(screen.getByRole("button", { name: "Shape 1, already shaded" })).toBeDisabled();
    unmount();
    renderWithStrata(
      <GrowingPatternBoard
        stimulus={{
          kind: "growing_pattern",
          mode: "free",
          prompt: "Your own.",
          rows: [{ shown: [], ask: 2 }],
          bank: ["5", "0"],
          count_of: "5",
        }}
        onChange={onChange}
      />,
    );
    tap("5");
    tap("0");
    fireEvent.change(screen.getByRole("textbox", { name: "How many 5s did you write?" }), { target: { value: "1" } });
    expect(last(onChange)).toEqual({ rows: [["5", "0"]], count: 1 });
  });
});

const rewrite: RuleRewriteStimulus = {
  kind: "rule_rewrite",
  vars: ["a", "b"],
  table: Array.from({ length: 13 }, (_, i) => (i < 2 ? [i, 20 - i] : [i, null])),
  own_column: true,
  own_columns: 2,
  ask_k: true,
  forms: 1,
  given: null,
  tiles: { variables: ["a", "b"], numbers: ["20"], operators: ["+", "\u2212", "="] },
};

describe("RuleRewriteBoard with a long table", () => {
  it("wraps into blocks and reports the asked number and several own columns", () => {
    const onSubmit = vi.fn();
    renderWithStrata(<RuleRewriteBoard stimulus={rewrite} onSubmit={onSubmit} />);
    expect(screen.getAllByRole("table")).toHaveLength(2);
    expect(screen.getByText("a + b =")).toBeInTheDocument();
    type("The number in the rule", "20");
    type("Your own a 2", "5");
    tap("Check");
    expect(last(onSubmit)).toMatchObject({
      k: 20,
      own: [
        [null, null],
        [5, null],
      ],
    });
  });
});
