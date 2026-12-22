import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vite-plus/test";
import { PenCanvas, type PenCanvasStimulus } from "../../src/components/pen-canvas";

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
