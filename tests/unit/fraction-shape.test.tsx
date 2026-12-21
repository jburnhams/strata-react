import { describe, expect, it, vi } from "vite-plus/test";
import { fireEvent, screen } from "@testing-library/react";
import { FRACTION_OUTLINES, FractionShape, fractionParts, fractionWords } from "../../src";
import { renderWithStrata } from "../../src/testing";

// A shape cut into parts with some shaded (Flashtap's fraction rounds): equal parts really equal, unequal ones not,
// named in words, and the shaded parts the ones asked for.

/** The area of a path made of straight lines (the shoelace formula), for the polygons `fractionParts` draws. */
function area(d: string): number {
  const points = [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[(i + 1) % points.length];
    sum += x0 * y1 - x1 * y0;
  }
  return Math.abs(sum) / 2;
}

describe("fractionParts", () => {
  it("cuts every straight-sided shape in parts of equal area, every way", () => {
    for (const shape of FRACTION_OUTLINES.filter((s) => s !== "circle"))
      for (const cut of ["strips", "rows", "grid", "diagonal"] as const)
        for (const parts of [2, 3, 4]) {
          const areas = fractionParts(shape, parts, cut).map(area);
          expect(areas).toHaveLength(parts);
          for (const a of areas) expect(a / areas[0]).toBeCloseTo(1, 3); // to rounding: the paths keep two decimals
        }
  });

  it("cuts unequal parts of different sizes", () => {
    for (const shape of ["square", "rectangle", "triangle"] as const) {
      const [a, b] = fractionParts(shape, 2, "unequal").map(area);
      expect(b / a).toBeCloseTo(2, 3);
    }
  });

  it("slices a circle, a large arc past half and a whole for one part", () => {
    expect(fractionParts("circle", 4)).toHaveLength(4);
    expect(fractionParts("circle", 2, "unequal")[1]).toContain(" 0 1 1 "); // two thirds of the circle: the long way round
    expect(fractionParts("circle", 1)).toHaveLength(1);
  });

  it("refuses a number of parts it cannot draw", () => {
    expect(() => fractionParts("square", 0)).toThrow(RangeError);
    expect(() => fractionParts("square", 9)).toThrow(RangeError);
    expect(() => fractionParts("square", 2.5)).toThrow(RangeError);
  });
});

describe("fractionWords", () => {
  it("says a fraction as it is spoken", () => {
    expect(fractionWords(1, 2)).toBe("one half");
    expect(fractionWords(2, 2)).toBe("two halves");
    expect(fractionWords(1, 4)).toBe("one quarter");
    expect(fractionWords(3, 4)).toBe("three quarters");
    expect(fractionWords(2, 3)).toBe("two thirds");
    expect(fractionWords(0, 4)).toBe("none");
    expect(fractionWords(1, 1)).toBe("one whole");
    expect(fractionWords(1, 9)).toBe("one part of 9");
    expect(fractionWords(10, 12)).toBe("10 parts of 12");
  });
});

describe("FractionShape", () => {
  it("is a picture named in words, or the app's own name", () => {
    const { rerender } = renderWithStrata(<FractionShape shape="circle" parts={4} shaded={1} />);
    expect(screen.getByRole("img", { name: "A circle cut into 4 equal parts, 1 shaded" })).toBeInTheDocument();
    rerender(<FractionShape shape="rectangle" parts={2} shaded={1} cut="unequal" />);
    expect(screen.getByRole("img", { name: "A rectangle cut into 2 unequal parts, 1 shaded" })).toBeInTheDocument();
    rerender(<FractionShape shape="square" parts={1} shaded={0} />);
    expect(screen.getByRole("img", { name: "A square cut into 1 equal part, 0 shaded" })).toBeInTheDocument();
    rerender(<FractionShape shape="triangle" parts={2} shaded={1} label="A picture" />);
    expect(screen.getByRole("img", { name: "A picture" })).toBeInTheDocument();
  });

  it("shades the first parts, or the ones chosen", () => {
    const { container, rerender } = renderWithStrata(<FractionShape shape="square" parts={4} shaded={3} cut="grid" />);
    const lit = () => [...container.querySelectorAll("path")].map((p) => p.hasAttribute("data-shaded"));
    expect(lit()).toEqual([true, true, true, false]);
    rerender(<FractionShape shape="circle" parts={4} shaded={[1, 3]} />);
    expect(lit()).toEqual([false, true, false, true]);
  });

  it("supports interactive toggling via click and keyboard, feedback status, and disabled", () => {
    const onToggle = vi.fn();
    const { rerender } = renderWithStrata(
      <FractionShape shape="circle" parts={4} shaded={[0]} status="correct" onTogglePart={onToggle} />,
    );
    expect(
      screen.getByRole("group", { name: "A circle cut into 4 equal parts, 1 shaded, correct" }),
    ).toBeInTheDocument();
    const part2 = screen.getByRole("button", { name: "Part 2 of 4, unshaded" });
    fireEvent.click(part2);
    fireEvent.keyDown(part2, { key: "Enter" });
    fireEvent.keyDown(part2, { key: "Enter", repeat: true });
    fireEvent.keyDown(part2, { key: " " });
    fireEvent.keyDown(part2, { key: " ", repeat: true });
    expect(onToggle).toHaveBeenCalledTimes(2);
    fireEvent.keyUp(part2, { key: " " });
    expect(onToggle).toHaveBeenCalledTimes(3);
    expect(onToggle).toHaveBeenCalledWith(1);

    rerender(
      <FractionShape shape="square" parts={4} shaded={[0, 1]} status="wrong" disabled onTogglePart={onToggle} />,
    );
    const disabledPart = screen.getByRole("button", { name: "Part 1 of 4, shaded" });
    expect(disabledPart).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(disabledPart);
    fireEvent.keyDown(disabledPart, { key: "Enter" });
    fireEvent.keyUp(disabledPart, { key: " " });
    expect(onToggle).toHaveBeenCalledTimes(3);
  });
});
