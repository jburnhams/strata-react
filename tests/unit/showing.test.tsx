import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { beginShowing, ExerciseBoard, isShowing, useShowing, type ExerciseStimulus } from "../../src";
import { DragGhost } from "../../src/components/drag-ghost";
import { useWalk } from "../../src/components/use-walk";
import { useCountAlong } from "../../src/lib/count-along";

function Says() {
  return <p>{useShowing() ? "showing" : "still"}</p>;
}

describe("showing", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("is on until everything that began has ended, each ending once", () => {
    render(<Says />);
    let one = () => {};
    let two = () => {};
    act(() => {
      one = beginShowing();
      two = beginShowing();
    });
    expect(screen.getByText("showing")).toBeVisible();
    act(() => {
      one();
      one();
    });
    expect(isShowing()).toBe(true);
    act(() => two());
    expect(screen.getByText("still")).toBeVisible();
  });

  it("holds through a walk, the gaps between its words and the last word's time", () => {
    const Walk = ({ on }: { on: boolean }) => <p>at {useWalk(on, ["Monday", "Tuesday"], 700)}</p>;
    const view = render(<Walk on />);
    expect(isShowing()).toBe(true);
    act(() => void vi.advanceTimersByTime(700));
    expect(screen.getByText("at 2")).toBeVisible();
    expect(isShowing()).toBe(true);
    act(() => void vi.advanceTimersByTime(700));
    expect(isShowing()).toBe(false);
    view.rerender(<Walk on={false} />);
    view.rerender(<Walk on />);
    expect(isShowing()).toBe(true);
    view.unmount();
    expect(isShowing()).toBe(false);
  });

  it("holds through a silent count, its last step included", () => {
    const Count = () => <p>at {useCountAlong(2, "run", 500)}</p>;
    render(<Count />);
    act(() => void vi.advanceTimersByTime(500));
    expect(screen.getByText("at 2")).toBeVisible();
    expect(isShowing()).toBe(true);
    act(() => void vi.advanceTimersByTime(500));
    expect(isShowing()).toBe(false);
  });
});

describe("a board under the app's own heading", () => {
  const stimulus = {
    kind: "pattern_continue",
    mode: "repeat",
    input: "bank",
    instruction: "What comes next?",
    rows: [{ shown: [{ token: "A" }, { token: "B" }], ask: 1 }],
    bank: [{ token: "A" }, { token: "B" }],
  } as unknown as ExerciseStimulus;

  it("leaves out its prompt when the app shows the same words, and keeps other words", () => {
    const view = render(<ExerciseBoard stimulus={stimulus} />);
    expect(screen.getByText("What comes next?")).toBeVisible();
    view.rerender(<ExerciseBoard stimulus={stimulus} headed=" what comes  next?" />);
    expect(screen.queryByText("What comes next?")).toBeNull();
    view.rerender(<ExerciseBoard stimulus={stimulus} headed="Finish the pattern." />);
    expect(screen.getByText("What comes next?")).toBeVisible();
  });
});

it("draws a dragged copy on the page's body, where a scaled board cannot move it", () => {
  render(
    <div data-testid="scaled" style={{ transform: "scale(2)" }}>
      <DragGhost drag={{ id: "cup", x: 10, y: 10, w: 40, h: 20, scale: 2, over: null }}>
        {(id) => <b>{id}</b>}
      </DragGhost>
    </div>,
  );
  expect(screen.getByText("cup").closest("[data-drag-ghost]")?.parentElement).toBe(document.body);
  expect(screen.getByTestId("scaled")).toBeEmptyDOMElement();
  // It is drawn at the scale it left behind: laid out at half the box and doubled.
  expect(screen.getByText("cup").parentElement).toHaveStyle({ width: "20px", height: "10px", scale: "2" });
});

it("draws the copy inside a full-screen board, which is all the browser then shows", () => {
  const full = document.body.appendChild(document.createElement("div"));
  Object.defineProperty(document, "fullscreenElement", { configurable: true, value: full });
  render(
    <DragGhost drag={{ id: "cup", x: 1, y: 1, w: 4, h: 4, scale: 1, over: null }}>{(id) => <b>{id}</b>}</DragGhost>,
  );
  expect(full).toHaveTextContent("cup");
  Reflect.deleteProperty(document, "fullscreenElement");
  full.remove();
});
