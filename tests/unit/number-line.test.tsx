import { describe, expect, it } from "vite-plus/test";
import { screen } from "@testing-library/react";
import { NumberLine } from "../../src";
import { renderWithStrata } from "../../src/testing";

// A number line (the magnitude picture): a tick for each whole number, numbered under every tick up to ten intervals and
// every tenth above that, and marks where a child is to see a number.

/** The x of each tick: the short upright lines, which are the only lines drawn at stroke width 2. */
function ticks(container: HTMLElement): number[] {
  return [...container.querySelectorAll('line[stroke-width="2"]')].map((l) => Number(l.getAttribute("x1")));
}

describe("NumberLine", () => {
  it("draws a tick for each whole number and numbers every one up to ten intervals", () => {
    const { container } = renderWithStrata(<NumberLine min={0} max={10} />);
    const numbers = [...container.querySelectorAll("text")].map((t) => t.textContent);
    expect(numbers).toEqual(["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10"]);
    expect(ticks(container)).toHaveLength(11);
  });

  it("numbers every tenth tick above ten intervals, so a line to a hundred stays readable", () => {
    const { container } = renderWithStrata(<NumberLine min={0} max={100} />);
    const numbers = [...container.querySelectorAll("text")].map((t) => t.textContent);
    expect(numbers).toEqual(["0", "10", "20", "30", "40", "50", "60", "70", "80", "90", "100"]);
  });

  it("spaces the ticks evenly from min to max, so the distance is the magnitude", () => {
    const { container } = renderWithStrata(<NumberLine min={5} max={10} />);
    const xs = ticks(container);
    const gaps = xs.slice(1).map((x, i) => Number((x - xs[i]).toFixed(6)));
    expect(new Set(gaps).size).toBe(1);
  });

  it("puts a mark on its number: its centre is the tick for that number", () => {
    const { container } = renderWithStrata(<NumberLine min={0} max={10} marks={[{ value: 7, label: "Seven" }]} />);
    const dot = container.querySelector("circle");
    expect(dot).not.toBeNull();
    expect(Number(dot?.getAttribute("cx"))).toBeCloseTo(ticks(container)[7], 5);
    expect(screen.getByText("Seven")).toBeInTheDocument();
  });

  it("refuses a label step that is not a positive whole number", () => {
    expect(() => renderWithStrata(<NumberLine min={0} max={10} labelEvery={0} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<NumberLine min={0} max={10} labelEvery={-2} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<NumberLine min={0} max={10} labelEvery={1.5} />)).toThrow(RangeError);
  });

  it("names its range in words by default, and a label replaces it", () => {
    renderWithStrata(<NumberLine min={0} max={10} />);
    expect(screen.getByRole("img", { name: "A number line from zero to ten" })).toBeInTheDocument();
    renderWithStrata(<NumberLine min={0} max={10} label="Where is the frog?" />);
    expect(screen.getByRole("img", { name: "Where is the frog?" })).toBeInTheDocument();
  });

  it("refuses a range it cannot draw, and a mark off the line", () => {
    expect(() => renderWithStrata(<NumberLine min={5} max={5} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<NumberLine min={0} max={101} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<NumberLine min={0} max={10} marks={[{ value: 11 }]} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<NumberLine min={0.5} max={10} />)).toThrow(RangeError);
  });

  it("draws a jump from one number to another, pointing where it lands", () => {
    const { container } = renderWithStrata(
      <NumberLine
        min={0}
        max={10}
        jumps={[
          { from: 2, to: 5, label: "+3" },
          { from: 9, to: 8 },
        ]}
      />,
    );
    const [on, back] = [...container.querySelectorAll("[data-jump]")];
    const xs = ticks(container);
    const ends = (jump: Element) => {
      const d =
        jump
          .querySelector("path")
          ?.getAttribute("d")
          ?.match(/[\d.-]+/g)
          ?.map(Number) ?? [];
      return [d[0], d[6]];
    };
    expect(ends(on)).toEqual([xs[2], xs[5]]);
    expect(ends(back)).toEqual([xs[9], xs[8]]);
    expect(screen.getByText("+3")).toBeInTheDocument();
  });

  it("refuses a jump off the line, or to where it started", () => {
    expect(() => renderWithStrata(<NumberLine min={0} max={10} jumps={[{ from: 8, to: 11 }]} />)).toThrow(/a jump/);
    expect(() => renderWithStrata(<NumberLine min={0} max={10} jumps={[{ from: 3, to: 3 }]} />)).toThrow(/a jump/);
  });

  it("refuses two jumps over the same numbers, which would be drawn as one", () => {
    const there = { from: 2, to: 5 };
    const back = { from: 5, to: 2 };
    expect(() => renderWithStrata(<NumberLine min={0} max={10} jumps={[there, back]} />)).toThrow(/each other/);
    const [wide, inside] = [
      { from: 1, to: 9, label: "+8" },
      { from: 2, to: 8, label: "+6" },
    ];
    expect(() => renderWithStrata(<NumberLine min={0} max={10} jumps={[wide, inside]} />)).toThrow(/labels/);
    const bare = { from: 2, to: 8 };
    expect(() => renderWithStrata(<NumberLine min={0} max={10} jumps={[wide, bare]} />)).not.toThrow();
    const empty = { ...bare, label: "" };
    expect(() => renderWithStrata(<NumberLine min={0} max={10} jumps={[wide, empty]} />)).not.toThrow();
    const steps = (label: string) => [0, 1, 2].map((n) => ({ from: n, to: n + 1, label }));
    expect(() => renderWithStrata(<NumberLine min={0} max={20} jumps={steps("Jump one")} />)).toThrow(/labels/);
    expect(() => renderWithStrata(<NumberLine min={0} max={20} jumps={steps("+1")} />)).not.toThrow();
  });
});
