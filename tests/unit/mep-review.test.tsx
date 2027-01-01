import * as React from "react";
// Regressions for the review of the MEP boards: locks, ranges, stale drafts and small naming and drawing faults.
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { ArrowDiagramBoard } from "../../src/components/arrow-diagram";
import { ComparisonCountBoard, type ComparisonCountStimulus } from "../../src/components/comparison-count";
import { EquationRows } from "../../src/components/equation-rows";
import { InequalitySetBoard, inequalityText } from "../../src/components/inequality-set";
import { ManipulativesBoard } from "../../src/components/manipulatives";
import { MeasureCompareBoard } from "../../src/components/measure-compare";
import { OpenAnswerBoard } from "../../src/components/open-answer";
import { PatternContinueBoard, type PatternContinueStimulus } from "../../src/components/pattern-continue";
import { PenCanvas } from "../../src/components/pen-canvas";
import { PictureScene } from "../../src/components/picture-scene";
import { PositionOrdinalBoard } from "../../src/components/position-ordinal";
import { RuleRewriteBoard } from "../../src/components/rule-rewrite";
import { SequenceRuleBoard } from "../../src/components/sequence-rule";
import { ShapeAttributesBoard } from "../../src/components/shape-attributes";
import { WordProblemStoryBoard } from "../../src/components/word-problem-story";
import { ExerciseBoard } from "../../src/components/exercise-board";
import { CANVAS_LIMITS, canvasFull, type CanvasEvent, type CanvasPoint } from "../../src/lib/canvas-events";
import { renderWithStrata } from "../../src/testing";
import { position } from "../../stories/fixtures/picture-questions";

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
const allDisabled = () => {
  for (const b of screen.queryAllByRole("button"))
    if (b.getAttribute("aria-label") !== "Hear it again") expect(b).toBeDisabled();
  for (const box of screen.queryAllByRole("textbox")) expect(box).toBeDisabled();
};
const wrong = { correct: false, score: 0 };

const right = { correct: true, score: 1 };

describe("a right verdict locks the board, a wrong one leaves it open for another try", () => {
  it.each([
    [
      "arrow diagram",
      <ArrowDiagramBoard
        key="a"
        stimulus={{ kind: "arrow_diagram", numbers: [1, null], arrows: [[0, 1, "+", null]], ops: ["+"] }}
        verdict={right}
        onSubmit={vi.fn()}
      />,
    ],
    [
      "inequality set",
      <InequalitySetBoard
        key="i"
        stimulus={{
          kind: "inequality_set",
          mode: "any",
          vars: [{ name: "a", input: "type", min: 0, max: 9 }],
          constraints: [{ left: "a", op: "<", right: 4 }],
        }}
        verdict={right}
        onSubmit={vi.fn()}
      />,
    ],
    [
      "rule rewrite",
      <RuleRewriteBoard
        key="r"
        stimulus={
          {
            kind: "rule_rewrite",
            table: [[1, null]],
            vars: ["a"],
            own_column: false,
            forms: 1,
            given: null,
            tiles: { variables: ["a"], numbers: ["1"], operators: ["+"] },
          } as never
        }
        verdict={right}
        onSubmit={vi.fn()}
      />,
    ],
    [
      "sequence rule",
      <SequenceRuleBoard
        key="s"
        stimulus={{ kind: "sequence_rule", mode: "terms", shown: [1, 2], ask: 2, display: "chain" } as never}
        verdict={right}
        onSubmit={vi.fn()}
      />,
    ],
    [
      "pattern",
      <PatternContinueBoard
        key="p"
        stimulus={{
          kind: "pattern_continue",
          mode: "tokens",
          input: "choose",
          instruction: "Go on.",
          rows: [{ shown: [], ask: 2 }],
          bank: [{ token: "1" }],
        }}
        verdict={right}
        onSubmit={vi.fn()}
      />,
    ],
  ])("%s", (_, board) => {
    const view = renderWithStrata(board);
    allDisabled();
    view.unmount();
    // A miss with tries left: something on the board must take a press, or the learner is stuck.
    renderWithStrata(React.cloneElement(board as React.ReactElement<{ verdict: unknown }>, { verdict: wrong }));
    const open = [...screen.queryAllByRole("button"), ...screen.queryAllByRole("textbox")];
    expect(open.some((el) => el.getAttribute("aria-label") !== "Hear it again" && !el.hasAttribute("disabled"))).toBe(
      true,
    );
  });

  it("locks a right or unjudged pen sheet and leaves a wrong one open", () => {
    const stimulus = {
      kind: "pen_canvas",
      scene: { size: [1000, 700], objects: [], regions: [] },
      tools: ["pen"],
      inks: ["red"],
      instruction: "",
      tasks: [],
    } as never;
    for (const [verdict, locked] of [
      [{ correct: true, score: 1 }, true],
      [{ ...wrong, reason: "review" }, true],
      [wrong, false],
    ] as const) {
      const view = renderWithStrata(<PenCanvas stimulus={stimulus} verdict={verdict} />);
      expect(!!screen.queryByTestId("pen-canvas-locked")).toBe(locked);
      view.unmount();
    }
  });

  it("locks the scene of a marked picture round", () => {
    const stimulus = {
      kind: "picture_scene",
      instruction: "Turn it.",
      scene: {
        size: [100, 100],
        nodes: [{ id: "a", type: "shape", at: [50, 50], props: { form: "square" }, interactive: "tap" }],
      },
    } as never;
    for (const [verdict, buttons] of [
      [undefined, 1],
      [wrong, 1],
      [right, 0],
    ] as const) {
      const view = renderWithStrata(<ExerciseBoard stimulus={stimulus} verdict={verdict} onSubmit={vi.fn()} />);
      expect(document.querySelectorAll('[data-node-button="a"]')).toHaveLength(buttons);
      view.unmount();
    }
  });

  it("will not take a stick away from a locked board", () => {
    const stimulus = {
      kind: "manipulatives",
      items: [{ kind: "stick", supply: 2 }],
      zones: [],
      sticks: { slots: [{ id: "s", x1: 0, y1: 0, x2: 40, y2: 0 }], preset: ["s"] },
    } as never;
    const onChange = vi.fn();
    const view = renderWithStrata(<ManipulativesBoard stimulus={stimulus} onChange={onChange} />);
    click(/Stick place 1/);
    view.rerender(<ManipulativesBoard stimulus={stimulus} onChange={onChange} disabled />);
    expect(button("Take the stick away")).toBeDisabled();
  });
});

describe("ranges reach what a question can need", () => {
  it("offers totals past 20 without ending on the answer", () => {
    const item = (id: string, items: number) => ({ id, label: id, items, magnitude: null, attributes: {} });
    const stimulus: ComparisonCountStimulus = {
      kind: "comparison_count",
      op: "total",
      scene: [item("a", 3), item("b", 10), item("c", 8)],
      prompt: "How many?",
      instruction: "How many?",
      dimension: "count",
      ids: ["a", "b", "c"],
      difference: false,
      signs: [],
    };
    const onSubmit = vi.fn();
    renderWithStrata(<ComparisonCountBoard stimulus={stimulus} onSubmit={onSubmit} />);
    click("How many 21");
    click("Check");
    expect(onSubmit).toHaveBeenCalledWith({ n: 21 });
    expect(button("How many 30")).toBeInTheDocument();
  });

  it("keeps the first counter inside the range", () => {
    renderWithStrata(
      <InequalitySetBoard
        stimulus={{
          kind: "inequality_set",
          mode: "any",
          vars: [{ name: "a", input: "count", min: 0, max: 0 }],
          constraints: [],
        }}
      />,
    );
    expect(button("Add one to a")).toBeDisabled();
    expect(button("None for a")).toBeEnabled();
  });
});

describe("what is drawn and said", () => {
  it("brackets a composite right side of a subtraction", () => {
    expect(inequalityText({ sub: [10, { add: ["a", 2] }] }, (n) => n)).toBe("10 − (a + 2)");
    expect(inequalityText({ sub: [{ sub: [10, "a"] }, 2] }, (n) => n)).toBe("10 − a − 2");
  });

  it("keeps blank tile positions", () => {
    const onChange = vi.fn();
    const template = ["_", "+", "_", "=", "_"];
    renderWithStrata(
      <EquationRows templates={[template]} values={[["_", "+", "5", "=", "6"]]} tiles={["1"]} onChange={onChange} />,
    );
    expect(button("Sentence 1: blank plus 5 equals 6")).toBeInTheDocument();
    click("Tile 1");
    expect(onChange).toHaveBeenLastCalledWith([["1", "+", "5", "=", "6"]]);
    click("Remove last tile");
    expect(onChange).toHaveBeenLastCalledWith([["_", "+", "5", "=", "_"]]);
  });

  it("names a coloured token with its colour and locks pen slots", () => {
    const stimulus: PatternContinueStimulus = {
      kind: "pattern_continue",
      mode: "tokens",
      input: "colour",
      instruction: "Go on.",
      rows: [{ shown: [{ token: "a", colour: "red" }], ask: 1 }],
      bank: [{ token: "a", colour: "red" }],
    };
    const view = renderWithStrata(<PatternContinueBoard stimulus={stimulus} />);
    click("red");
    expect(button("Row 1, space 1, red")).toBeInTheDocument();
    view.unmount();
    const onChange = vi.fn();
    renderWithStrata(
      <PatternContinueBoard
        stimulus={{ ...stimulus, input: "pen" }}
        onChange={onChange}
        disabled
        renderPenSlot={({ onValue }) => <button onClick={() => onValue("?")}>Draw</button>}
      />,
    );
    click("Draw");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("outlines an unfilled shape in its colour", () => {
    render(
      <PictureScene
        scene={{
          nodes: [
            { id: "a", type: "shape", at: [50, 50], props: { form: "semicircle", fill: false, colour: "green" } },
          ],
        }}
        alt="Shape"
      />,
    );
    expect(document.querySelector(".stroke-tag-3")).not.toBeNull();
  });

  it("sizes the table between the seats without an arbitrary utility", () => {
    renderWithStrata(<PositionOrdinalBoard stimulus={position.seats!} />);
    expect(screen.getByRole("group", { name: "Seats round a table" }).firstElementChild).toHaveStyle({ inset: "30%" });
  });
});

describe("answers and drafts", () => {
  it("reports an answer being rubbed out", () => {
    const onChange = vi.fn();
    renderWithStrata(
      <OpenAnswerBoard
        stimulus={{ kind: "rubric", instruction: "Say.", input: "number" }}
        onChange={onChange}
        onSubmit={vi.fn()}
      />,
    );
    const box = screen.getByRole("textbox");
    fireEvent.change(box, { target: { value: "14" } });
    fireEvent.change(box, { target: { value: "" } });
    expect(onChange).toHaveBeenLastCalledWith({ input: "number", text: "" });
    expect(button("Check")).toBeDisabled();
  });

  it("starts afresh when the question changes", () => {
    const stimulus: PatternContinueStimulus = {
      kind: "pattern_continue",
      mode: "tokens",
      input: "type",
      instruction: "Go on.",
      rows: [{ shown: [], ask: 1 }],
      bank: [],
    };
    const onChange = vi.fn();
    const view = renderWithStrata(<PatternContinueBoard stimulus={stimulus} onChange={onChange} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "7" } });
    view.rerender(
      <PatternContinueBoard
        stimulus={{ ...stimulus, rows: [...stimulus.rows, ...stimulus.rows] }}
        onChange={onChange}
      />,
    );
    expect(screen.getByRole("textbox", { name: "Row 1, space 1" })).toHaveValue("");
    fireEvent.change(screen.getByRole("textbox", { name: "Row 2, space 1" }), { target: { value: "8" } });
    expect(onChange).toHaveBeenLastCalledWith({ rows: [[null], ["8"]] });
  });

  it("takes squares supplied without areas", () => {
    const onSubmit = vi.fn();
    const stimulus = {
      kind: "shape_attributes",
      task: "construct",
      constraint: "squares",
      shapes: [],
      names: [],
      colours: [],
      grid: [4, 4],
      prompt: "Draw.",
      outlines: {},
      pairs: [],
      options: [],
    } as never;
    renderWithStrata(
      <ShapeAttributesBoard
        stimulus={stimulus}
        value={{
          squares: [
            [
              [0, 0],
              [1, 0],
              [1, 1],
              [0, 1],
            ],
          ],
        }}
        onSubmit={onSubmit}
      />,
    );
    expect(button("Check")).toBeDisabled();
  });

  it("marks the column that was sent, not the empty one before it", () => {
    const stimulus = {
      kind: "word_problem_story",
      scene: [],
      quantities: {},
      text: ["Share."],
      split: { columns: 2, total: 3, fields: ["a", "b"] },
    } as never;
    const view = renderWithStrata(<WordProblemStoryBoard stimulus={stimulus} />);
    fireEvent.change(screen.getByRole("textbox", { name: "Way 2, a" }), { target: { value: "1" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Way 2, b" }), { target: { value: "2" } });
    view.rerender(
      <WordProblemStoryBoard stimulus={stimulus} verdict={{ correct: true, score: 1, item_statuses: ["correct"] }} />,
    );
    const rows = [...screen.getByRole("list", { name: "Ways to share" }).children];
    const [first, second] = rows;
    expect(first!.className).not.toContain("border-success");
    expect(second!.className).toContain("border-success");
  });
});

describe("the pen sheet's byte limit", () => {
  it("counts the bytes that would be sent", () => {
    const points: CanvasPoint[] = Array.from({ length: 40_000 }, (_, i) => [999.9, 699.9, i * 30, 0.5]);
    const next = { type: "stroke", pointer: "mouse", ink: "black", points } as const;
    expect(JSON.stringify(next).length).toBeGreaterThan(CANVAS_LIMITS.bytes);
    expect(canvasFull([], next)).toBe(true);
    const big: CanvasEvent = { seq: 1, t: 0, type: "fill", object: "x".repeat(CANVAS_LIMITS.bytes), ink: "red" };
    expect(canvasFull([big], { type: "clear" })).toBe(true);
  });
});

describe("routes, cuts, areas and groups a question can need", () => {
  it("offers a cut count past 20", () => {
    const stimulus = {
      kind: "measure_compare",
      task: "cuts",
      prompt: "Cut.",
      ruler_cm: 30,
      items: [],
      colours: [],
      segments: [],
      tools: [],
      scene: null,
    } as never;
    renderWithStrata(<MeasureCompareBoard stimulus={stimulus} />);
    expect(button("How many cuts 29")).toBeInTheDocument();
  });
});
