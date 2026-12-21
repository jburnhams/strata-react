import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { FractionShading, fractionShadingGrid, fractionShadingWords } from "../../src";
import { renderWithStrata } from "../../src/testing";

describe("fractionShadingGrid", () => {
  it("picks balanced row x col pairs for composite counts and a strip for primes", () => {
    expect(fractionShadingGrid(4)).toEqual([2, 2]);
    expect(fractionShadingGrid(6)).toEqual([2, 3]);
    expect(fractionShadingGrid(9)).toEqual([3, 3]);
    expect(fractionShadingGrid(12)).toEqual([3, 4]);
    expect(fractionShadingGrid(36)).toEqual([6, 6]);
    expect(fractionShadingGrid(5)).toEqual([1, 5]);
    expect(() => fractionShadingGrid(1)).toThrow(RangeError);
    expect(() => fractionShadingGrid(37)).toThrow(RangeError);
  });
});

describe("FractionShading", () => {
  it("renders read-only subdivided grids with accessible words and feedback messages", () => {
    const { container } = renderWithStrata(
      <FractionShading
        cells={6}
        numerator={1}
        denominator={2}
        arrangements={2}
        selections={[
          [0, 1, 2],
          [0, 1, 2],
        ]}
        statuses={["correct", "wrong"]}
        messages={[undefined, "Duplicate arrangement"]}
      />,
    );
    expect(screen.getByRole("img")).toHaveAttribute(
      "aria-label",
      "Shade 1/2 in 2 different ways: way 1: 3 of 6 shaded, correct; way 2: 3 of 6 shaded, wrong",
    );
    expect(screen.getByText("Duplicate arrangement")).toBeInTheDocument();
    expect(screen.getByRole("img")).toHaveAccessibleDescription("Duplicate arrangement");
    expect(container.querySelector('[data-arrangement="0"]')).toHaveAttribute("data-state", "correct");
    expect(container.querySelector('[data-arrangement="1"]')).toHaveAttribute("data-state", "wrong");
    expect(fractionShadingWords(8, 3, 4, 1, [[0, 1, 2, 3, 4, 5]])).toBe("Shade 3/4: 6 of 8 shaded");
  });

  it("toggles cells in sorted order and supports disabled state", () => {
    const onChange = vi.fn();
    const { rerender } = renderWithStrata(
      <FractionShading
        cells={4}
        numerator={1}
        denominator={2}
        arrangements={2}
        selections={[[2], []]}
        onChange={onChange}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Way 1, part 1 of 4, unshaded" }));
    expect(onChange).toHaveBeenCalledWith([[0, 2], []]);
    fireEvent.click(screen.getByRole("button", { name: "Way 1, part 3 of 4, shaded" }));
    expect(onChange).toHaveBeenCalledWith([[], []]);

    rerender(
      <FractionShading cells={4} numerator={1} denominator={2} selections={[[0]]} disabled onChange={onChange} />,
    );
    expect(screen.getByRole("button", { name: "part 1 of 4, shaded" })).toBeDisabled();
  });

  it("rejects invalid denominators, numerators, cell counts, and arrangement counts", () => {
    expect(() => renderWithStrata(<FractionShading cells={4} numerator={1} denominator={1} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<FractionShading cells={4} numerator={5} denominator={4} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<FractionShading cells={5} numerator={1} denominator={4} />)).toThrow(RangeError);
    expect(() =>
      renderWithStrata(<FractionShading cells={4} numerator={1} denominator={2} arrangements={4} />),
    ).toThrow(RangeError);
    expect(() =>
      renderWithStrata(
        <FractionShading cells={4} numerator={1} denominator={2} arrangements={1} selections={[[0], [1]]} />,
      ),
    ).toThrow(RangeError);
  });
});
