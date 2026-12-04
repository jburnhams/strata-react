import { describe, expect, it } from "vite-plus/test";
import { screen } from "@testing-library/react";
import { TallyMarks, tallyWords } from "../../src";
import { renderWithStrata } from "../../src/testing";

// Tally marks: four uprights and a fifth across them per gate, so five is one gate, and the picture is counted in fives.

describe("TallyMarks", () => {
  it("draws four uprights and a crossing stroke per full gate of five", () => {
    const { container } = renderWithStrata(<TallyMarks count={5} />);
    const lines = [...container.querySelectorAll("line")];
    expect(lines).toHaveLength(5);
    expect(lines.filter((l) => l.getAttribute("class")?.includes("stroke-primary"))).toHaveLength(1);
  });

  it("draws a part gate with only its uprights, so seven is one full gate and two strokes", () => {
    const { container } = renderWithStrata(<TallyMarks count={7} />);
    const lines = [...container.querySelectorAll("line")];
    expect(lines).toHaveLength(7);
    expect(lines.filter((l) => l.getAttribute("class")?.includes("stroke-primary"))).toHaveLength(1);
  });

  it("wraps after five gates, so twenty-six strokes make a second row", () => {
    const { container } = renderWithStrata(<TallyMarks count={26} />);
    const uprights = [...container.querySelectorAll("line.stroke-foreground")];
    const rows = new Set(uprights.map((l) => Number(l.getAttribute("y1"))));
    expect(rows.size).toBe(2);
    expect(uprights).toHaveLength(21);
  });

  it("names the count in words, and a label replaces it", () => {
    expect(tallyWords(0)).toBe("No tally marks");
    expect(tallyWords(7)).toBe("Seven, in tally marks");
    renderWithStrata(<TallyMarks count={7} />);
    expect(screen.getByRole("img", { name: "Seven, in tally marks" })).toBeInTheDocument();
    renderWithStrata(<TallyMarks count={7} label="How many?" />);
    expect(screen.getByRole("img", { name: "How many?" })).toBeInTheDocument();
  });

  it("refuses a count outside 0 to 50", () => {
    expect(() => renderWithStrata(<TallyMarks count={51} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<TallyMarks count={1.5} />)).toThrow(RangeError);
  });
});
