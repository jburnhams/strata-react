import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vite-plus/test";
import type { EquationComposerStimulus } from "../../src/components/equation-composer";
import { EquationFromPictureBoard } from "../../src/components/equation-from-picture";

const stimulus: EquationComposerStimulus = {
  kind: "equation_from_picture",
  mode: "compose",
  panels: [{ scene: null, alt: "", choose: { name: "?", values: [2, 5] } }],
  slots: [{ template: [] }, { template: [] }],
  tiles: ["1", "5", "+", "<"],
  fixed_side: ["=", "12"],
  lines: 1,
  annotate: 1,
  words: true,
  instruction: "Write something true.",
};

test("tiles fill a line, another is added, a number is chosen, groups compared and the line said", async () => {
  const user = userEvent.setup();
  const onSubmit = vi.fn();
  render(<EquationFromPictureBoard stimulus={stimulus} onSubmit={onSubmit} />);
  await user.click(screen.getByRole("button", { name: "? is 5" }));
  await user.click(screen.getByRole("button", { name: "Tile 1" }));
  await user.click(screen.getByRole("button", { name: "Tile is less than" }));
  await user.click(screen.getByRole("button", { name: "Tile 5" }));
  expect(screen.queryByRole("button", { name: /^Sentence 2/ })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Add another line" }));
  expect(screen.getByRole("button", { name: /^Sentence 2/ })).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Groups 1 and 2 <" }));
  await user.click(screen.getByRole("button", { name: "How many between 1 and 2 3" }));
  await user.type(screen.getByLabelText("Line 1 in words"), "one is less than five");
  await user.click(screen.getByRole("button", { name: "Check" }));
  expect(onSubmit).toHaveBeenCalledWith({
    sentences: [["1", "<", "5"], []],
    choices: [5],
    links: [["<", "3"]],
    words: ["one is less than five", ""],
  });
});

test("a tile is dragged onto a line and dragged off again", () => {
  const onChange = vi.fn();
  render(<EquationFromPictureBoard stimulus={{ ...stimulus, words: false, annotate: 0 }} onChange={onChange} />);
  // The test layout draws every box in the same place, 640 by 280.
  const drag = (from: Element, to: number) => {
    const event = (type: string, x: number) =>
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        pointerId: 1,
        isPrimary: true,
        clientX: x,
        clientY: 10,
      });
    act(() => void from.dispatchEvent(event("pointerdown", 10)));
    act(() => void window.dispatchEvent(event("pointermove", to)));
    act(() => void window.dispatchEvent(event("pointerup", to)));
  };
  drag(screen.getByRole("button", { name: "Tile 5" }), 100);
  expect(onChange.mock.calls.at(-1)?.[0].sentences[0]).toEqual(["5"]);
  drag(screen.getByRole("button", { name: /^Sentence 1/ }).querySelector("span")!, 5000);
  expect(onChange.mock.calls.at(-1)?.[0].sentences[0]).toEqual([]);
});

test("a saved answer with only some fields is filled out, and a line of words alone stays open", async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(
    <EquationFromPictureBoard
      stimulus={stimulus}
      value={{ sentences: [[], []], words: ["", "two more"] }}
      onChange={onChange}
    />,
  );
  expect(screen.getByLabelText("Line 2 in words")).toHaveProperty("value", "two more");
  expect(screen.getByRole("button", { name: /^Sentence 1: blank equals 12/ })).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "? is 5" }));
  expect(onChange.mock.calls.at(-1)?.[0]).toMatchObject({ choices: [5], links: [["", ""]] });
});
