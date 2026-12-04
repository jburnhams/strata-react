import { describe, expect, it } from "vite-plus/test";
import { screen } from "@testing-library/react";
import { TenFrame, tenFrameWords } from "../../src";
import { renderWithStrata } from "../../src/testing";

// A ten frame (the early-number picture): dots fill the top row left to right, then the bottom row, and the count is
// named in words so a screen reader hears the number of dots.

/** The filled cells of a ten frame, as their (x, y) centres in the view, in the order they are drawn. */
function filled(container: HTMLElement): [number, number][] {
  return [...container.querySelectorAll("circle[data-filled]")].map((c) => [
    Number(c.getAttribute("cx")),
    Number(c.getAttribute("cy")),
  ]);
}

describe("TenFrame", () => {
  it("fills the top row first, then the bottom row, so five is a full top row", () => {
    const { container } = renderWithStrata(<TenFrame count={5} />);
    const dots = filled(container);
    expect(dots).toHaveLength(5);
    expect(new Set(dots.map(([, y]) => y))).toEqual(new Set([dots[0][1]])); // all in the top row
    expect(container.querySelectorAll("circle")).toHaveLength(10);
  });

  it("puts the seventh dot in the bottom row, under the first cell", () => {
    const { container } = renderWithStrata(<TenFrame count={7} />);
    const dots = filled(container);
    expect(dots).toHaveLength(7);
    const [topY, bottomY] = [dots[0][1], dots[5][1]];
    expect(bottomY).toBeGreaterThan(topY);
    expect(dots[5][0]).toBe(dots[0][0]); // the sixth dot is under the first
    expect(dots[6][0]).toBeGreaterThan(dots[5][0]);
  });

  it("names the number of dots in words, and a label replaces it", () => {
    renderWithStrata(<TenFrame count={7} />);
    expect(screen.getByRole("img", { name: "Seven dots on a ten frame" })).toBeInTheDocument();
    renderWithStrata(<TenFrame count={7} label="A ten frame with some dots" />);
    expect(screen.getByRole("img", { name: "A ten frame with some dots" })).toBeInTheDocument();
  });

  it("shows up to twenty dots on two frames, the second starting once the first is full", () => {
    const { container } = renderWithStrata(<TenFrame count={13} />);
    expect(container.querySelectorAll("rect")).toHaveLength(2);
    expect(container.querySelectorAll("circle")).toHaveLength(20);
    expect(filled(container)).toHaveLength(13);
    expect(screen.getByRole("img", { name: "Thirteen dots on two ten frames" })).toBeInTheDocument();
  });

  it("draws an empty frame for no dots", () => {
    const { container } = renderWithStrata(<TenFrame count={0} />);
    expect(filled(container)).toHaveLength(0);
    expect(screen.getByRole("img", { name: "No dots" })).toBeInTheDocument();
  });

  it("refuses a count it cannot draw on the frames it has", () => {
    expect(() => renderWithStrata(<TenFrame count={11} frames={1} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<TenFrame count={21} frames={2} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<TenFrame count={-1} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<TenFrame count={2.5} />)).toThrow(RangeError);
  });
});

describe("tenFrameWords", () => {
  it("says a count as a learner would hear it", () => {
    expect(tenFrameWords(0)).toBe("No dots");
    expect(tenFrameWords(1)).toBe("One dot on a ten frame");
    expect(tenFrameWords(7)).toBe("Seven dots on a ten frame");
    expect(tenFrameWords(10)).toBe("Ten dots on a ten frame");
    expect(tenFrameWords(13)).toBe("Thirteen dots on two ten frames");
  });
});
