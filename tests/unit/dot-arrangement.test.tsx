import { describe, expect, it } from "vite-plus/test";
import { screen } from "@testing-library/react";
import { DotArrangement } from "../../src";
import { renderWithStrata } from "../../src/testing";
import { DOT_LAYOUTS } from "../../stories/fixtures/dot-layouts";

// Dots drawn where the server gave them: one circle per dot, in order, named with their count unless the app says more.

describe("DotArrangement", () => {
  it("draws one dot per point, where the point is", () => {
    const { container } = renderWithStrata(<DotArrangement dots={DOT_LAYOUTS.array} />);
    const circles = [...container.querySelectorAll("circle")];
    expect(circles).toHaveLength(7);
    // The top-left dot of the array sits near the top-left corner, inside the picture.
    expect(Number(circles[0].getAttribute("cx"))).toBeCloseTo(4.5 + 0.08 * 91, 1);
    expect(Number(circles[0].getAttribute("cy"))).toBeCloseTo(4.5 + 0.08 * 91, 1);
  });

  it("names its count in words, and a label replaces it so a question does not give the answer away", () => {
    renderWithStrata(<DotArrangement dots={DOT_LAYOUTS.line} />);
    expect(screen.getByRole("img", { name: "7 dots" })).toBeInTheDocument();
    renderWithStrata(<DotArrangement dots={DOT_LAYOUTS.line} label="A row of dots" />);
    expect(screen.getByRole("img", { name: "A row of dots" })).toBeInTheDocument();
  });

  it("draws no dots as an empty picture", () => {
    const { container } = renderWithStrata(<DotArrangement dots={[]} />);
    expect(container.querySelectorAll("circle")).toHaveLength(0);
    expect(screen.getByRole("img", { name: "No dots" })).toBeInTheDocument();
  });

  it("refuses a dot outside the picture, or too many dots", () => {
    expect(() => renderWithStrata(<DotArrangement dots={[[1.2, 0.5]]} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<DotArrangement dots={[[0.5, -0.1]]} />)).toThrow(RangeError);
    expect(() =>
      renderWithStrata(<DotArrangement dots={Array.from({ length: 101 }, () => [0.5, 0.5] as const)} />),
    ).toThrow(RangeError);
  });
});
