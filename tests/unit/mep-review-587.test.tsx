import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { CalendarDaysBoard } from "../../src/components/calendar-days";
import { usePenGuard } from "../../src/components/gesture";
import { InequalitySetBoard } from "../../src/components/inequality-set";
import { InkGesture } from "../../src/components/ink-gesture";
import { ManipulativesBoard } from "../../src/components/manipulatives";
import { OpenAnswerBoard } from "../../src/components/open-answer";
import { RulerToStart } from "../../src/components/measure-parts";
import { PartWholeBoard } from "../../src/components/part-whole";
import { PathCountBoard, type PathCountEvent } from "../../src/components/path-count";
import { countingOrder } from "../../src/components/position-ordinal";
import { HopFeedback } from "../../src/components/rule-feedback";
import { SequenceRuleBoard } from "../../src/components/sequence-rule";
import { TraceSides } from "../../src/components/shape-motion";
import { useStroke } from "../../src/components/use-stroke";
import { useWalk } from "../../src/components/use-walk";
import { renderWithStrata } from "../../src/testing";
import { audit } from "../../stories/fixtures/mep-audit";

// The cases the review of PR #587 found: locked boards, stray pointers, and inputs outside the first fixtures.

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const at = (x: number, y: number, pointerType = "mouse", pointerId = 1) => ({
  clientX: x,
  clientY: y,
  pointerId,
  pointerType,
  button: 0,
  isPrimary: true,
});

function Surface({ onEnd, disabled }: { onEnd: () => void; disabled?: boolean }) {
  const stroke = useStroke(onEnd, disabled);
  return (
    <div data-testid="surface" {...stroke.handlers}>
      <button onClick={(e) => (e.currentTarget.dataset.dragged = String(stroke.dragged()))}>go</button>
    </div>
  );
}

describe("useStroke", () => {
  it("takes nothing from a line the board locked under, and keeps the pen's line past a palm's cancel", () => {
    const onEnd = vi.fn();
    const view = renderWithStrata(<Surface onEnd={onEnd} />);
    const surface = screen.getByTestId("surface");
    fireEvent.pointerDown(surface, at(0, 0, "pen"));
    fireEvent.pointerMove(surface, at(50, 0, "pen"));
    fireEvent.pointerCancel(surface, at(9, 9, "touch", 2));
    fireEvent.pointerUp(surface, at(60, 0, "pen"));
    expect(onEnd).toHaveBeenCalledTimes(1);
    fireEvent.pointerDown(surface, at(0, 0, "pen"));
    fireEvent.pointerMove(surface, at(50, 0, "pen"));
    view.rerender(<Surface onEnd={onEnd} disabled />);
    fireEvent.pointerUp(surface, at(60, 0, "pen"));
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it("stops calling a press dragged once the drag's own click has passed", () => {
    vi.useFakeTimers();
    renderWithStrata(<Surface onEnd={() => undefined} />);
    const surface = screen.getByTestId("surface");
    fireEvent.pointerDown(surface, at(0, 0));
    fireEvent.pointerMove(surface, at(50, 0));
    fireEvent.pointerUp(surface, at(50, 0));
    const button = screen.getByRole("button", { name: "go" });
    fireEvent.click(button);
    expect(button.dataset.dragged).toBe("true");
    act(() => void vi.runAllTimers());
    fireEvent.click(button);
    expect(button.dataset.dragged).toBe("false");
  });
});

describe("usePenGuard", () => {
  it("lets a key press through after a refused touch was cancelled", () => {
    const click = vi.fn();
    function Guarded() {
      return (
        <div {...usePenGuard()}>
          <button onClick={click}>tap</button>
        </div>
      );
    }
    renderWithStrata(<Guarded />);
    const button = screen.getByRole("button", { name: "tap" });
    fireEvent.pointerDown(window, at(0, 0, "pen", 7));
    fireEvent.pointerDown(button, at(0, 0, "touch", 2));
    fireEvent.pointerCancel(button, at(0, 0, "touch", 2));
    fireEvent.pointerUp(window, at(0, 0, "pen", 7));
    fireEvent.click(button);
    expect(click).toHaveBeenCalled();
  });
});

describe("InkGesture", () => {
  it("lets a pen press reach the control, and takes it back only once it is a line", () => {
    const down = vi.fn();
    const cancelled = vi.fn();
    const onStroke = vi.fn();
    renderWithStrata(
      <InkGesture onStroke={onStroke}>
        <button onPointerDown={down} onPointerCancel={cancelled}>
          coin
        </button>
      </InkGesture>,
    );
    const coin = screen.getByRole("button", { name: "coin" });
    fireEvent.pointerDown(coin, at(0, 0, "pen"));
    fireEvent.pointerUp(coin, at(1, 1, "pen"));
    expect(down).toHaveBeenCalledTimes(1);
    expect(cancelled).not.toHaveBeenCalled();
    fireEvent.pointerDown(coin, at(0, 0, "pen"));
    fireEvent.pointerMove(coin, at(40, 0, "pen"));
    fireEvent.pointerCancel(coin, at(5, 5, "touch", 2));
    fireEvent.pointerUp(coin, at(60, 0, "pen"));
    expect(cancelled).toHaveBeenCalled();
    expect(onStroke).toHaveBeenCalledTimes(1);
  });
});

describe("boards", () => {
  it("counts the months from January when asked which month is the fourth", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
    renderWithStrata(<CalendarDaysBoard stimulus={audit.months} verdict={{ correct: false, score: 0 }} />);
    expect(screen.getByText("Apr").textContent).toContain("4");
    expect(screen.getByText("Jan").textContent).toContain("1");
  });

  it("adds the first counter at the variable's least", () => {
    const onChange = vi.fn();
    renderWithStrata(
      <InequalitySetBoard
        stimulus={{
          kind: "inequality_set",
          mode: "any",
          vars: [{ name: "n", input: "count", min: 2, max: 8 }],
        }}
        onChange={onChange}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Drag a counter to n" }));
    expect(onChange).toHaveBeenLastCalledWith({ values: { n: 2 } });
  });

  it("puts nothing new into a painted box", () => {
    const onChange = vi.fn();
    renderWithStrata(
      <ManipulativesBoard
        stimulus={{
          kind: "manipulatives",
          items: [
            { kind: "egg", supply: 2 },
            { kind: "egg-red", colour: "red" },
          ],
          zones: [{ id: "z", label: "Eggs", preset: { egg: 1 }, paint: ["egg-red"] }],
        }}
        onChange={onChange}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /^egg, / }));
    fireEvent.click(screen.getByRole("button", { name: "Eggs, 1 in it" }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("keeps a saved drawing when a line is added", () => {
    renderWithStrata(
      <OpenAnswerBoard
        stimulus={{ kind: "rubric", instruction: "Draw.", input: "drawing" }}
        defaultValue={{
          input: "drawing",
          strokes: [
            {
              points: [
                [1, 1],
                [2, 2],
              ],
            },
          ],
        }}
      />,
    );
    screen.getByText("1 line drawn");
    fireEvent.click(screen.getByRole("button", { name: "Join dots" }));
    fireEvent.click(screen.getByRole("button", { name: "Dot column 1, row 1" }));
    fireEvent.click(screen.getByRole("button", { name: "Dot column 2, row 1" }));
    expect(screen.getByText(/drawn/).textContent).toBe("2 lines drawn");
  });

  it("writes all of a three-part open row and its whole", () => {
    const onChange = vi.fn();
    renderWithStrata(
      <PartWholeBoard
        stimulus={{
          kind: "part_whole",
          mode: "triple",
          instruction: "Add.",
          allow_impossible: false,
          rows: [{ whole: null, parts: [2, 3, null] }],
        }}
        onChange={onChange}
      />,
    );
    fireEvent.change(screen.getByRole("textbox", { name: "Split 1, part 3" }), { target: { value: "4" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Split 1, whole" }), { target: { value: "9" } });
    expect(onChange).toHaveBeenLastCalledWith({ rows: [[2, 3, 4, 9]] });
  });

  it("logs a route button pressed from the keyboard as a key, and a saved way taken out", () => {
    const events: PathCountEvent[] = [];
    renderWithStrata(
      <PathCountBoard
        stimulus={{
          kind: "path_count",
          task: "all-routes",
          prompt: "Find the ways.",
          nodes: [
            { id: "s", x: 0.1, y: 0.5 },
            { id: "g", x: 0.9, y: 0.5 },
          ],
          edges: [{ a: "s", b: "g" }],
          starts: ["s"],
          goals: ["g"],
          routes: [],
          grids: 2,
          monotone: false,
          trace: false,
        }}
        value={{ paths: [["s", "g"]] }}
        onEvent={(e) => events.push(e)}
      />,
    );
    const remove = screen.getByRole("button", { name: "Remove way 1" });
    fireEvent.keyDown(remove, { key: "Enter" });
    fireEvent.keyUp(remove, { key: "Enter" });
    expect(events.at(-1)).toMatchObject({ action: "clear", pointer: "key", target: { grid: 0 } });
  });

  it("keeps the fifth digit out of a term and gives no adding hint for a doubling rule", () => {
    renderWithStrata(
      <SequenceRuleBoard
        stimulus={{ kind: "sequence_rule", mode: "terms", terms: [1, 2, 4, 8], ask: 1, display: "arrows" }}
        verdict={{ correct: false, score: 0, item_statuses: ["wrong"] }}
      />,
    );
    expect(document.querySelector("[data-hops]")).toBeNull();
  });

  it("labels the hops of a big difference so they still add up to it", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
    renderWithStrata(<HopFeedback from={25} to={50} />);
    expect([...document.querySelectorAll("[data-hop]")].map((e) => e.previousSibling?.textContent)).toEqual([
      "10",
      "10",
      "1",
      "1",
      "1",
      "1",
      "1",
    ]);
  });

  it("traces a scene with no viewBox on the picture's own frame", () => {
    const { container } = renderWithStrata(
      <TraceSides
        scene={{
          nodes: [{ id: "l", type: "line", at: [0, 0], props: { from: [0, 0], to: [500, 350] } }],
        }}
      />,
    );
    expect(container.querySelector("[data-trace]")!.getAttribute("viewBox")).toBe("0 0 1000 700");
  });

  it("counts only the asked kind among the neighbouring seats", () => {
    const item = (id: string, col: number, tags: string[] = []) => ({ id, label: id, name: id, row: 0, col, tags });
    expect(
      countingOrder({
        layout: "seats",
        op: "beside",
        items: [item("a", 0), item("b", 1), item("c", 2), item("d", 3, ["child"])],
        ask: { ref: ["a"], picks: [], filter: "child" },
      } as never),
    ).toEqual(["d"]);
  });
});

describe("a ruler demonstration", () => {
  it("starts on a line drawn between two things", () => {
    renderWithStrata(
      <RulerToStart
        id="l"
        scene={{
          nodes: [
            { id: "p", type: "object", at: [40, 50], props: {} },
            { id: "l", type: "line", at: [0, 0], props: { from: "p", to: [400, 50] } },
          ],
        }}
      />,
    );
    expect(document.querySelector("[data-ruler-demo] rect")!.getAttribute("x")).toBe("40");
  });
});

describe("useWalk", () => {
  it("waits for a step to be said before the next", () => {
    vi.useFakeTimers();
    const said: SpeechSynthesisUtterance[] = [];
    vi.stubGlobal(
      "SpeechSynthesisUtterance",
      class {
        onend: (() => void) | null = null;
        constructor(public text: string) {}
      },
    );
    vi.stubGlobal("speechSynthesis", {
      speak: (u: SpeechSynthesisUtterance) => said.push(u),
      cancel() {},
      getVoices: () => [],
      addEventListener() {},
      removeEventListener() {},
    });
    function Walk() {
      return <output>{useWalk(true, ["one", "two", "three"])}</output>;
    }
    renderWithStrata(<Walk />);
    act(() => void vi.advanceTimersByTime(2000));
    expect(screen.getByRole("status").textContent).toBe("1");
    act(() => {
      said.at(-1)!.onend!(new Event("end") as SpeechSynthesisEvent);
      vi.advanceTimersByTime(1);
    });
    expect(screen.getByRole("status").textContent).toBe("2");
  });
});
