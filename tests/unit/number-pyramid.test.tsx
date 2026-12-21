import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { NumberPyramid, numberPyramidWords } from "../../src";
import { renderWithStrata } from "../../src/testing";

describe("NumberPyramid", () => {
  it("renders given and blank bricks with accessible words", () => {
    const { container } = renderWithStrata(<NumberPyramid rows={[[null], [5, null], [2, 3, 4]]} />);
    expect(screen.getByRole("img")).toHaveAttribute(
      "aria-label",
      "Number pyramid with 3 rows, row 1: blank; row 2: five, blank; row 3: two, three, four",
    );
    expect(container.querySelector('[data-cell="0,0"]')).toHaveAttribute("data-state", "hidden");
    expect(container.querySelector('[data-cell="1,0"]')).toHaveAttribute("data-state", "given");
    expect(container.querySelector('[data-cell="1,1"]')).toHaveTextContent("?");
  });

  it("displays filled values, active ring, and correct/wrong feedback states", () => {
    const { container } = renderWithStrata(
      <NumberPyramid
        rows={[[null], [null, null], [2, 3, 4]]}
        values={{ "0,0": 12, "1,0": 5, "1,1": 6 }}
        statuses={{ "1,0": "correct", "1,1": "wrong" }}
        active={[0, 0]}
      />,
    );
    expect(container.querySelector('[data-cell="0,0"]')).toHaveAttribute("data-state", "filled");
    expect(container.querySelector('[data-cell="1,0"]')).toHaveAttribute("data-state", "correct");
    expect(container.querySelector('[data-cell="1,1"]')).toHaveAttribute("data-state", "wrong");
    expect(screen.getByRole("img")).toHaveAttribute(
      "aria-label",
      "Number pyramid with 3 rows, row 1: twelve; row 2: five, correct, six, wrong; row 3: two, three, four",
    );
    expect(numberPyramidWords([[12], [5, 7]], { "0,0": 12 })).toContain("row 1: twelve");
  });

  it("lets the learner select hidden bricks via buttons and leaves givens inert", () => {
    const onSelect = vi.fn();
    renderWithStrata(
      <NumberPyramid
        rows={[[null], [5, null], [2, 3, 4]]}
        values={{ "0,0": 12 }}
        statuses={{ "0,0": "correct" }}
        active={[1, 1]}
        onSelectCell={onSelect}
      />,
    );
    expect(screen.getByRole("group")).toBeInTheDocument();
    const apex = screen.getByRole("button", { name: "Row 1, brick 1, twelve, correct" });
    expect(apex).toHaveAttribute("aria-pressed", "false");
    const blank = screen.getByRole("button", { name: "Row 2, brick 2, blank" });
    expect(blank).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(apex);
    expect(onSelect).toHaveBeenCalledWith(0, 0);
  });

  it("rejects malformed rows, bad height, and non-integer bricks", () => {
    expect(() => renderWithStrata(<NumberPyramid rows={[[1]]} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<NumberPyramid rows={[[1], [1]]} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<NumberPyramid rows={[[1.5], [1, 2]]} />)).toThrow(RangeError);
  });
});
