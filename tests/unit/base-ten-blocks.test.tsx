import { describe, expect, it } from "vite-plus/test";
import { screen } from "@testing-library/react";
import { BaseTenBlocks, baseTenWords } from "../../src";
import { renderWithStrata } from "../../src/testing";

// Base-ten blocks: a tens rod for each ten, a unit square for each one, rods first.

describe("BaseTenBlocks", () => {
  it("draws one rod per ten and one square per one", () => {
    const { container } = renderWithStrata(<BaseTenBlocks tens={3} ones={4} />);
    const primaryRods = [...container.querySelectorAll("rect")].filter((r) =>
      r.getAttribute("class")?.includes("fill-primary"),
    );
    const squares = [...container.querySelectorAll("rect")].filter((r) =>
      r.getAttribute("class")?.includes("fill-card"),
    );
    expect(primaryRods).toHaveLength(3);
    expect(squares).toHaveLength(4);
  });

  it("puts the rods first, left to right, then the ones", () => {
    const { container } = renderWithStrata(<BaseTenBlocks tens={2} ones={1} />);
    const rects = [...container.querySelectorAll("rect")];
    const rodX = Number(rects[0].getAttribute("x"));
    const oneX = Number(rects[rects.length - 1].getAttribute("x"));
    expect(rodX).toBeLessThan(oneX);
  });

  it("names the number in words, and a label replaces it", () => {
    expect(baseTenWords(3, 4)).toBe("Three tens and four ones");
    expect(baseTenWords(1, 1)).toBe("One ten and one one");
    expect(baseTenWords(0, 0)).toBe("Zero");
    renderWithStrata(<BaseTenBlocks tens={3} ones={4} />);
    expect(screen.getByRole("img", { name: "Three tens and four ones" })).toBeInTheDocument();
    renderWithStrata(<BaseTenBlocks tens={3} ones={4} label="Which number?" />);
    expect(screen.getByRole("img", { name: "Which number?" })).toBeInTheDocument();
  });

  it("draws ones alone without the height of a rod", () => {
    const { container } = renderWithStrata(<BaseTenBlocks tens={0} ones={9} />);
    const viewBox = container.querySelector("svg")?.getAttribute("viewBox") ?? "";
    const height = Number(viewBox.split(" ")[3]);
    expect(height).toBeLessThan(80);
  });

  it("refuses a digit above nine, the range place value is taught in", () => {
    expect(() => renderWithStrata(<BaseTenBlocks tens={10} ones={0} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<BaseTenBlocks tens={1} ones={-1} />)).toThrow(RangeError);
  });

  it("draws every picture of a set to one scale when each is given the same room", () => {
    const view = (tens: number, ones: number, room?: { tens: number; ones: number }) =>
      renderWithStrata(<BaseTenBlocks tens={tens} ones={ones} room={room} />)
        .container.querySelector("svg")!
        .getAttribute("viewBox");
    // fitted to their own blocks, twenty and fifty-six are not the same size
    expect(view(2, 0)).not.toBe(view(5, 6));
    // with the same room they are, and a room smaller than the blocks never clips them
    const room = { tens: 9, ones: 9 };
    expect(view(2, 0, room)).toBe(view(5, 6, room));
    expect(view(5, 6, { tens: 1, ones: 1 })).toBe(view(5, 6));
    // a room beyond nine, or below none, is held to what the blocks can show
    expect(view(0, 3, { tens: -4, ones: 50 })).toBe(view(0, 9));
    // a room that is not a number counts as no room, never as a NaN viewBox
    expect(view(2, 8, { tens: Number.NaN, ones: 9 })).toBe(view(2, 9));
    expect(view(2, 8, { tens: Number.NaN, ones: 9 })).not.toContain("NaN");
  });
});
