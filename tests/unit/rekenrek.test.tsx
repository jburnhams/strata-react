import { describe, expect, it } from "vite-plus/test";
import { screen } from "@testing-library/react";
import { Rekenrek, rekenrekWords } from "../../src";
import { renderWithStrata } from "../../src/testing";

// A rekenrek (the early-number picture): beads slide along the top rod from the left, then the bottom rod, and the
// count is named in words so a screen reader hears the number of beads.

/** The slid beads' centres, in the order they are drawn. */
function slid(container: HTMLElement): [number, number][] {
  return [...container.querySelectorAll("circle[data-filled]")].map((c) => [
    Number(c.getAttribute("cx")),
    Number(c.getAttribute("cy")),
  ]);
}

describe("Rekenrek", () => {
  it("slides the top rod first, so five beads are the first five of the top rod", () => {
    const { container } = renderWithStrata(<Rekenrek count={5} />);
    const beads = slid(container);
    expect(beads).toHaveLength(5);
    const ys = new Set(beads.map(([, y]) => y));
    expect(ys.size).toBe(1);
  });

  it("moves to the bottom rod after ten, so twelve is a full top rod and two below", () => {
    const { container } = renderWithStrata(<Rekenrek count={12} />);
    const beads = slid(container);
    const top = beads.filter(([, y]) => y === Math.min(...beads.map(([, yy]) => yy)));
    const bottom = beads.filter(([, y]) => y !== Math.min(...beads.map(([, yy]) => yy)));
    expect(top).toHaveLength(10);
    expect(bottom).toHaveLength(2);
  });

  it("leaves a gap after the fifth bead of each rod, so a group of five reads at a glance", () => {
    const { container } = renderWithStrata(<Rekenrek count={10} />);
    const xs = [...new Set(slid(container).map(([x]) => x))].sort((a, b) => a - b);
    expect(xs).toHaveLength(10);
    const steps = xs.slice(1).map((x, i) => x - xs[i]);
    const gapAfterFive = steps[4];
    const within = steps.filter((_, i) => i !== 4);
    expect(new Set(within.map((s) => Number(s.toFixed(6)))).size).toBe(1);
    expect(gapAfterFive).toBeGreaterThan(Math.max(...within));
  });

  it("names its count in words, and a label replaces it so a question does not give the answer away", () => {
    renderWithStrata(<Rekenrek count={7} />);
    expect(screen.getByRole("img", { name: "Seven beads on a rekenrek" })).toBeInTheDocument();
    renderWithStrata(<Rekenrek count={7} label="Some beads" />);
    expect(screen.getByRole("img", { name: "Some beads" })).toBeInTheDocument();
  });

  it("names none, one and the numeral above twenty correctly", () => {
    expect(rekenrekWords(0)).toBe("No beads on a rekenrek");
    expect(rekenrekWords(1)).toBe("One bead on a rekenrek");
    expect(rekenrekWords(20)).toBe("Twenty beads on a rekenrek");
  });

  it("refuses a count the rod does not hold", () => {
    expect(() => renderWithStrata(<Rekenrek count={21} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<Rekenrek count={-1} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<Rekenrek count={2.5} />)).toThrow(RangeError);
  });
});
