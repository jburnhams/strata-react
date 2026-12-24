import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vite-plus/test";
import { Flag, FLAG_CODES, FlatShape, FLAT_SHAPES, Solid } from "../../src";

const points = (el: Element) =>
  el
    .querySelector("polygon")!
    .getAttribute("points")!
    .split(" ")
    .map((p) => p.split(",").map(Number) as [number, number]);
const sideLengths = (ps: [number, number][]) =>
  ps.map(([x, y], i) => Math.hypot(ps[(i + 1) % ps.length][0] - x, ps[(i + 1) % ps.length][1] - y));

describe("Flag", () => {
  test.each(FLAG_CODES)("%s is named and keeps its proportions", (code) => {
    render(<Flag code={code} />);
    const [, , w, h] = screen
      .getByRole("img", { name: /^The flag of / })
      .getAttribute("viewBox")!
      .split(" ")
      .map(Number);
    expect(w).toBeGreaterThanOrEqual(h);
  });

  test("the Swiss flag is square", () => {
    render(<Flag code="ch" />);
    expect(screen.getByRole("img", { name: "The flag of Switzerland" }).getAttribute("viewBox")).toBe("0 0 32 32");
  });
});

describe("FlatShape", () => {
  test.each(FLAT_SHAPES)("%s draws", (shape) => {
    const { container } = render(<FlatShape shape={shape} />);
    expect(container.querySelector("ellipse, path, polygon")).toBeTruthy();
  });

  test.each([3, 5, 6, 8, 12])("a regular %i-gon has equal sides and rests on one", (sides) => {
    const { container } = render(<FlatShape shape="regular" sides={sides} />);
    const ps = points(container);
    const lengths = sideLengths(ps);
    expect(Math.max(...lengths) - Math.min(...lengths)).toBeLessThan(0.05);
    const lowest = Math.max(...ps.map((p) => p[1]));
    expect(ps.filter((p) => Math.abs(p[1] - lowest) < 0.05)).toHaveLength(2);
  });

  test("says an eight-pointed star", () => {
    render(<FlatShape shape="star" sides={8} />);
    expect(screen.getByRole("img", { name: "An 8-pointed star" })).toBeTruthy();
  });

  test("takes a colour and a name", () => {
    const { container } = render(<FlatShape shape="regular" sides={6} fill="#ff0000" label="A shape" />);
    expect(screen.getByRole("img", { name: "A shape" })).toBeTruthy();
    expect(container.querySelector("g")!.getAttribute("fill")).toBe("#ff0000");
  });

  test.each([{ sides: 2 }, { sides: 13 }, { ratio: 9 }])("refuses %o", (props) => {
    expect(() => render(<FlatShape shape="regular" {...props} />)).toThrow(RangeError);
  });
});

describe("Solid with parameters", () => {
  // A convex solid's hidden edges: those where no face meeting them is seen.
  test.each([
    ["pyramid", 4, "A square-based pyramid", 3],
    ["prism", 3, "A triangular prism", 3],
    ["prism", 4, "A square prism", 3],
    ["pyramid", 6, "A hexagonal pyramid", 3],
  ] as const)("a %s with %i sides dashes its hidden edges", (shape, sides, name, hidden) => {
    render(<Solid shape={shape} sides={sides} />);
    expect(screen.getByRole("img", { name }).querySelectorAll("[stroke-dasharray]")).toHaveLength(hidden);
  });

  test.each(["cuboid", "cylinder", "cone"] as const)("a %s takes proportions", (shape) => {
    const a = render(<Solid shape={shape} size={{ width: 0.4 }} />).container.innerHTML;
    const b = render(<Solid shape={shape} size={{ width: 1 }} />).container.innerHTML;
    expect(a).not.toBe(b);
  });

  test.each([{ size: { width: 2 } }, { sides: 9 }, { sides: 0 }])("refuses %o", (props) => {
    expect(() => render(<Solid shape="prism" {...props} />)).toThrow(RangeError);
  });
});
