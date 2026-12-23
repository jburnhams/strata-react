import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vite-plus/test";
import { ExerciseBoard } from "../../src/components/exercise-board";
import { PenCanvas, type PenCanvasStimulus } from "../../src/components/pen-canvas";
import { speak } from "../../src/lib/speech";
import { installFakeSpeech } from "../../src/testing/speech";

const stimulus: PenCanvasStimulus = {
  kind: "pen_canvas",
  scene: {
    size: [1000, 700],
    objects: [
      {
        id: "a",
        kind: "square",
        shape: [
          [100, 100],
          [300, 100],
          [300, 300],
          [100, 300],
        ],
        label: "7 + 5",
        labelFrom: "box",
      },
    ],
    regions: [],
  },
  tools: ["fill"],
  inks: ["red"],
  instruction: "",
  tasks: [{ id: "t", type: "colour" }],
  allow_blank: true,
};

test("prints a label, or what was typed in its box, and names the button with it", () => {
  const { container, rerender } = render(<PenCanvas stimulus={stimulus} />);
  expect(container.querySelector("[data-label='a']")?.textContent).toBe("7 + 5");
  expect(screen.getByRole("button", { name: "Colour square 1 (7 + 5) red" })).toBeTruthy();
  rerender(<PenCanvas stimulus={stimulus} values={{ box: "12" }} />);
  expect(container.querySelector("[data-label='a']")?.textContent).toBe("12");
});

test("a blank sheet is asked about once before Done hands it in", async () => {
  const user = userEvent.setup();
  const onSubmit = vi.fn();
  render(<PenCanvas stimulus={stimulus} onSubmit={onSubmit} />);
  await user.click(screen.getByRole("button", { name: "Done" }));
  expect(onSubmit).not.toHaveBeenCalled();
  expect(screen.getByText(/Nothing to colour\?/)).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Done" }));
  expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ events: [] }));
});

test.each([
  { tap_crosses: true, to: 0, points: 5 },
  { tap_crosses: true, to: 200, points: 2 },
  { tap_crosses: false, to: 0, points: 1 },
])("a tap crosses out only where the sheet asks: %o", ({ tap_crosses, to, points }) => {
  const onChange = vi.fn();
  render(<PenCanvas stimulus={{ ...stimulus, tools: ["pen"], tap_crosses }} onChange={onChange} />);
  const sheet = screen.getByRole("img", { name: /^Worksheet/ });
  const pointer = (type: string, x: number) =>
    act(() => {
      sheet.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          pointerId: 1,
          pointerType: "mouse",
          button: type === "pointermove" ? -1 : 0,
          buttons: type === "pointerup" ? 0 : 1,
          clientX: x,
          clientY: 50,
        }),
      );
    });
  pointer("pointerdown", 50);
  if (to) pointer("pointermove", 50 + to);
  pointer("pointerup", 50 + to);
  expect(onChange.mock.calls.at(-1)?.[0].events[0].points).toHaveLength(points);
});

test("the keyboard pencil put down and lifted in place crosses out too", () => {
  const onChange = vi.fn();
  render(<PenCanvas stimulus={{ ...stimulus, tools: ["pen"], tap_crosses: true }} onChange={onChange} />);
  const pencil = screen.getByRole("application");
  fireEvent.keyDown(pencil, { key: " " });
  fireEvent.keyDown(pencil, { key: " " });
  expect(onChange.mock.calls.at(-1)?.[0].events[0].points).toHaveLength(5);
});

test("ExerciseBoard hands the typed boxes on to the sheet's labels", () => {
  const { container } = render(<ExerciseBoard stimulus={stimulus} values={{ box: "12" }} />);
  expect(container.querySelector("[data-label='a']")?.textContent).toBe("12");
});

test("the blank-sheet question stops when the canvas goes (#591)", async () => {
  const speech = installFakeSpeech();
  try {
    const user = userEvent.setup();
    const { unmount } = render(<PenCanvas stimulus={stimulus} onSubmit={() => {}} />);
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(speech.said.at(-1)).toMatchObject({ text: "Nothing to colour?", cancelled: false });
    unmount();
    expect(speech.said.at(-1)?.cancelled).toBe(true);
  } finally {
    speech.uninstall();
  }
});

test("a canvas that goes leaves another component's words alone (#591)", async () => {
  const speech = installFakeSpeech();
  try {
    const user = userEvent.setup();
    const { unmount } = render(<PenCanvas stimulus={stimulus} onSubmit={() => {}} />);
    await user.click(screen.getByRole("button", { name: "Done" }));
    speak("Well done.");
    unmount();
    expect(speech.said.at(-1)).toMatchObject({ text: "Well done.", cancelled: false });
  } finally {
    speech.uninstall();
  }
});
