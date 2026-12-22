import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { ArrowDiagramBoard } from "../../src/components/arrow-diagram";
import { GameBoard, moveFrames, type GameView } from "../../src/components/game-board";
import { OpenAnswerBoard } from "../../src/components/open-answer";
import { RuleRewriteBoard } from "../../src/components/rule-rewrite";
import { SequenceRuleBoard } from "../../src/components/sequence-rule";
import { WordProblemStoryBoard } from "../../src/components/word-problem-story";
import { renderWithStrata } from "../../src/testing";
import { gameViews } from "../../stories/fixtures/game-views";
import { rewrite, sequence, story, recountView } from "../../stories/fixtures/mep-gestures";

const box = (el: Element, x: number, y: number) =>
  (el.getBoundingClientRect = () =>
    ({ left: x, top: y, right: x + 40, bottom: y + 40, width: 40, height: 40 }) as DOMRect);
const drag = (from: Element, x: number, y: number, pointerType = "mouse") => {
  fireEvent.pointerDown(from, { pointerId: 1, isPrimary: true, button: 0, clientX: 500, clientY: 500, pointerType });
  fireEvent.pointerMove(window, { pointerId: 1, clientX: 450, clientY: 450 });
  fireEvent.pointerMove(window, { pointerId: 1, clientX: x, clientY: y });
  fireEvent.pointerUp(window, { pointerId: 1, clientX: x, clientY: y });
};
const motion = () =>
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const track: GameView = { ...gameViews.turtles, over: false, phase: "move", drawn: [3], turn: "p1" };

describe("game feedback", () => {
  it("counts a refused move out one space at a time", () => {
    vi.useFakeTimers();
    motion();
    const { container } = renderWithStrata(<GameBoard view={recountView} onAction={vi.fn()} />);
    const said = () => container.querySelector("[data-recount]")!.textContent;
    expect(said()).toBe("Not there. Count with me: ");
    act(() => vi.advanceTimersByTime(600));
    expect(said()).toContain("1");
    expect(container.querySelectorAll("[data-count]")).toHaveLength(1);
    act(() => vi.advanceTimersByTime(600));
    expect(container.querySelectorAll("[data-count]")).toHaveLength(2);
  });

  it("walks a counter space by space, within two seconds", () => {
    const frames = moveFrames(
      [{ id: "p2", player: "p2", at: "r0" }],
      { ...track, pieces: [{ id: "p2", player: "p2", at: "r3" }] },
      [{ type: "move", piece: "p2", from: "r0", to: "r3", player: "p2" }],
    );
    expect(frames.map((f) => f[0]!.at)).toEqual(["r1", "r2", "r3"]);
  });

  it("takes a drop half a space wide of the space, and marks a pen", () => {
    const onAction = vi.fn();
    const { container } = renderWithStrata(<GameBoard view={track} onAction={onAction} />);
    const board = container.querySelector("[data-space]")!.parentElement!;
    board.getBoundingClientRect = () => ({ width: 400 }) as DOMRect;
    for (const el of container.querySelectorAll("[data-space]")) box(el, -1000, -1000);
    box(container.querySelector('[data-space="r2"]')!, 100, 100);
    drag(screen.getByRole("button", { name: "Player 1 (red) counter" }), 148, 120, "pen");
    expect(onAction).toHaveBeenLastCalledWith(expect.objectContaining({ type: "move", to: "r2", input: "pen" }));
  });

  it("ignores a finger while a pen is down", () => {
    const onAction = vi.fn();
    renderWithStrata(<GameBoard view={track} onAction={onAction} />);
    fireEvent.pointerDown(window, { pointerId: 9, pointerType: "pen" });
    const cantGo = screen.getByRole("button", { name: "I can't go" });
    fireEvent.pointerDown(cantGo, { pointerId: 2, pointerType: "touch" });
    fireEvent.click(cantGo);
    expect(onAction).not.toHaveBeenCalled();
    fireEvent.pointerUp(window, { pointerId: 9, pointerType: "pen" });
  });

  it("offers a turtle to choose and a way to stop", () => {
    const onAction = vi.fn();
    renderWithStrata(<GameBoard view={{ ...track, phase: "draw", drawn: null, events: [] }} onAction={onAction} />);
    fireEvent.click(screen.getByRole("button", { name: "green" }));
    expect(screen.getByRole("button", { name: "green" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Stop the game" }));
    expect(onAction).toHaveBeenCalledWith(expect.objectContaining({ type: "quit" }));
  });
});

describe("number tiles and feedback", () => {
  it("drags a digit into a sequence box", () => {
    const onChange = vi.fn();
    const { container } = renderWithStrata(<SequenceRuleBoard stimulus={sequence} onChange={onChange} />);
    box(container.querySelector('[data-tile-target="term:1"]')!, 900, 900);
    box(container.querySelector('[data-tile-target="term:0"]')!, 0, 0);
    drag(screen.getByRole("button", { name: "Tile 7" }), 20, 20);
    expect(onChange).toHaveBeenLastCalledWith({ terms: [7, null] });
  });

  it("drags a digit into an alternating step's number", () => {
    const onChange = vi.fn();
    const { container } = renderWithStrata(
      <SequenceRuleBoard
        stimulus={{ kind: "sequence_rule", mode: "alternate", display: "list", terms: [10, 14, 13, 17] }}
        onChange={onChange}
      />,
    );
    box(container.querySelector('[data-tile-target="label:0"]')!, 900, 900);
    box(container.querySelector('[data-tile-target="label:1"]')!, 0, 0);
    drag(screen.getByRole("button", { name: "Tile 3" }), 20, 20);
    expect(onChange).toHaveBeenLastCalledWith({
      labels: [
        [null, null],
        [null, 3],
      ],
    });
  });

  it("counts the difference and points at the wrong place, only after a wrong answer", () => {
    const { rerender } = renderWithStrata(<SequenceRuleBoard stimulus={sequence} />);
    expect(screen.queryByText(/is how many/)).toBeNull();
    rerender(
      <SequenceRuleBoard
        stimulus={sequence}
        value={{ terms: [10, 13] }}
        verdict={{ correct: false, score: 0.5, item_statuses: ["correct", "wrong"] }}
      />,
    );
    expect(screen.getByText("From 6 to 8 is how many?")).toBeTruthy();
    expect(screen.getByText("Now take the same step from 10.")).toBeTruthy();
  });

  it("puts a table number into the wrong rule", () => {
    renderWithStrata(
      <RuleRewriteBoard
        stimulus={rewrite}
        value={{ values: [13], forms: [["a", "=", "b", "−", "17"]] }}
        verdict={{ correct: false, score: 0.5, item_statuses: ["correct", "wrong"] }}
      />,
    );
    expect(screen.getByText("Try a = 4: does it give b = 13?")).toBeTruthy();
  });

  it("drags a tile onto a rule row", () => {
    const onChange = vi.fn();
    const { container } = renderWithStrata(<RuleRewriteBoard stimulus={rewrite} onChange={onChange} />);
    box(container.querySelector('[data-row="0"]')!, 0, 0);
    drag(screen.getByRole("button", { name: "Tile a" }), 10, 10);
    expect(onChange).toHaveBeenLastCalledWith({ values: [null], forms: [["a"]] });
  });

  it("drags a sign onto an arrow and draws machines", () => {
    const onChange = vi.fn();
    const { container } = renderWithStrata(
      <ArrowDiagramBoard
        stimulus={{
          kind: "arrow_diagram",
          numbers: [1, 2],
          arrows: [[0, 1, null, null]],
          ops: ["+", "−"],
          machine: true,
        }}
        onChange={onChange}
      />,
    );
    expect(container.querySelector("[data-machine]")).toBeTruthy();
    box(container.querySelector('[data-tile-target="arrow:0"]')!, 0, 0);
    drag(screen.getByRole("button", { name: "Tile +" }), 10, 10);
    expect(onChange).toHaveBeenLastCalledWith({ values: [], labels: [["+", null]] });
  });
});

describe("story acting and counters", () => {
  const script = { unit: "ducks", acts: [{ sentence: 1, start: 8, add: 0, take: 3, total: 5 }], replay: 1 };

  it("takes the ducks away one at a time, then counts", () => {
    vi.useFakeTimers();
    motion();
    const { container } = renderWithStrata(
      <WordProblemStoryBoard stimulus={story} verdict={{ correct: false, score: 0, act_out: script }} />,
    );
    expect(screen.getByText("Listen again: Three ducks fly away.")).toBeTruthy();
    expect(container.querySelectorAll("[data-gone]")).toHaveLength(0);
    for (let i = 0; i < 4; i++) act(() => vi.advanceTimersByTime(500));
    expect(container.querySelectorAll("[data-gone]")).toHaveLength(3);
    expect(screen.getByText(/Count them: 5 ducks\./)).toBeTruthy();
  });

  it("drags a counter onto the mat and back", () => {
    const { container } = renderWithStrata(<WordProblemStoryBoard stimulus={story} />);
    box(container.querySelector("[data-counter-box]")!, 0, 0);
    box(container.querySelector("[data-counter-mat]")!, 100, 100);
    drag(container.querySelector("[data-counter-source]")!, 110, 110);
    expect(screen.getByText("1 counter")).toBeTruthy();
    drag(container.querySelector("[data-counter]")!, 10, 10);
    expect(screen.getByText("0 counters")).toBeTruthy();
  });
});

describe("open answers", () => {
  it("shows a picture with a choice", () => {
    const { container } = renderWithStrata(
      <OpenAnswerBoard
        stimulus={{
          kind: "rubric",
          instruction: "Which?",
          input: "choice",
          choices: ["apple", "ball"],
          choice_pictures: { apple: "apple" },
        }}
      />,
    );
    expect(container.querySelectorAll("[data-picture]")).toHaveLength(1);
  });

  it("makes a drawing by joining dots from the keyboard's controls", () => {
    const onSubmit = vi.fn();
    renderWithStrata(
      <OpenAnswerBoard
        stimulus={{ kind: "rubric", instruction: "Draw a triangle.", input: "drawing" }}
        onSubmit={onSubmit}
      />,
    );
    expect(screen.getByRole("button", { name: "Check" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Join dots" }));
    for (const name of ["column 1, row 1", "column 3, row 1", "column 2, row 3", "column 1, row 1"])
      fireEvent.click(screen.getByRole("button", { name: `Dot ${name}` }));
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    expect(onSubmit).toHaveBeenCalledWith({
      input: "drawing",
      strokes: [
        {
          points: [
            [50, 50],
            [250, 50],
            [150, 250],
            [50, 50],
          ],
        },
      ],
    });
    fireEvent.click(screen.getByRole("button", { name: "Start again" }));
    expect(screen.getByText("0 lines drawn")).toBeTruthy();
  });
});
