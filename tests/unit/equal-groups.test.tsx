import { describe, expect, it } from "vite-plus/test";
import { screen } from "@testing-library/react";
import { EqualGroups, equalGroupsWords } from "../../src";
import { renderWithStrata } from "../../src/testing";

// Equal groups: one outline per group, the same number of dots in each, so "groups of" is the picture.

describe("EqualGroups", () => {
  it("draws one outline per group and the same dots in each", () => {
    const { container } = renderWithStrata(<EqualGroups groups={3} perGroup={4} />);
    expect(container.querySelectorAll("rect")).toHaveLength(3);
    expect(container.querySelectorAll("circle")).toHaveLength(12);
  });

  it("splits more than five groups into two even rows", () => {
    const rowsOf = (groups: number) => {
      const { container } = renderWithStrata(<EqualGroups groups={groups} perGroup={2} />);
      const tops = [...container.querySelectorAll("rect")].map((box) => box.getAttribute("y"));
      return [...new Set(tops)].map((top) => tops.filter((t) => t === top).length);
    };
    expect(rowsOf(4)).toEqual([4]);
    expect(rowsOf(5)).toEqual([5]);
    expect(rowsOf(6)).toEqual([3, 3]);
    expect(rowsOf(9)).toEqual([5, 4]);
  });

  it("names the groups and the total in words", () => {
    expect(equalGroupsWords(3, 4)).toBe("Three groups of four, twelve in all");
    expect(equalGroupsWords(1, 5)).toBe("One group of five, five in all");
    expect(equalGroupsWords(0, 4)).toBe("No dots in any group");
    renderWithStrata(<EqualGroups groups={3} perGroup={4} />);
    expect(screen.getByRole("img", { name: "Three groups of four, twelve in all" })).toBeInTheDocument();
    renderWithStrata(<EqualGroups groups={3} perGroup={4} label="How many altogether?" />);
    expect(screen.getByRole("img", { name: "How many altogether?" })).toBeInTheDocument();
  });

  it("keeps a picture of no groups as wide as it is tall", () => {
    const { container } = renderWithStrata(<EqualGroups groups={0} perGroup={4} />);
    const [, , w, h] = (container.querySelector("svg")?.getAttribute("viewBox") ?? "").split(" ").map(Number);
    expect(w).toBeGreaterThanOrEqual(h);
  });

  it("refuses a count above ten in either direction", () => {
    expect(() => renderWithStrata(<EqualGroups groups={11} perGroup={2} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<EqualGroups groups={2} perGroup={11} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<EqualGroups groups={2} perGroup={-1} />)).toThrow(RangeError);
  });
});
