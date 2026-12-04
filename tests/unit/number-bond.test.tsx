import { describe, expect, it } from "vite-plus/test";
import { screen } from "@testing-library/react";
import { NumberBond, numberBondWords } from "../../src";
import { renderWithStrata } from "../../src/testing";

// A number bond: the whole above, two parts below, and a `null` part is an empty box for the child to fill in.

describe("NumberBond", () => {
  it("draws the whole and each known part as numerals", () => {
    const { container } = renderWithStrata(<NumberBond whole={7} parts={[3, 4]} />);
    const texts = [...container.querySelectorAll("text")].map((t) => t.textContent);
    expect(texts).toEqual(["7", "3", "4"]);
  });

  it("leaves a missing part as an empty dashed box, not a number", () => {
    const { container } = renderWithStrata(<NumberBond whole={7} parts={[3, null]} />);
    const texts = [...container.querySelectorAll("text")].map((t) => t.textContent);
    expect(texts).toEqual(["7", "3"]);
    expect(container.querySelectorAll("rect")).toHaveLength(1);
  });

  it("says the bond in words, and says a missing part as one", () => {
    expect(numberBondWords(7, [3, 4])).toBe("Seven, made of three and four");
    expect(numberBondWords(7, [null, 4])).toBe("Seven, made of a missing part and four");
    renderWithStrata(<NumberBond whole={7} parts={[3, 4]} />);
    expect(screen.getByRole("img", { name: "Seven, made of three and four" })).toBeInTheDocument();
    renderWithStrata(<NumberBond whole={7} parts={[3, null]} label="What makes seven with three?" />);
    expect(screen.getByRole("img", { name: "What makes seven with three?" })).toBeInTheDocument();
  });

  it("refuses a whole or part the picture cannot hold", () => {
    expect(() => renderWithStrata(<NumberBond whole={101} parts={[1, 2]} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<NumberBond whole={7} parts={[8, null]} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<NumberBond whole={7} parts={[-1, null]} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<NumberBond whole={7} parts={[3, 5]} />)).toThrow(RangeError);
  });
});
