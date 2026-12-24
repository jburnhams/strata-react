import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vite-plus/test";
import { Ruler, rulerWords } from "../../src";

const ticks = (el: Element) => Array.from(el.querySelectorAll("line"), (l) => Number(l.getAttribute("x1")));

describe("Ruler", () => {
  test("a centimetre ruler marks every millimetre and numbers each centimetre", () => {
    render(<Ruler length={5} />);
    const ruler = screen.getByRole("img", { name: "A 5 centimetre ruler" });
    expect(ticks(ruler)).toEqual(Array.from({ length: 51 }, (_, i) => 30 + i * 10));
    expect(Array.from(ruler.querySelectorAll("text"), (t) => t.textContent)).toEqual([
      "0",
      "1",
      "2",
      "3",
      "4",
      "5",
      "cm",
    ]);
  });

  test("an inch ruler marks sixteenths where an inch puts them", () => {
    render(<Ruler length={2} unit="in" divisions={16} />);
    const at = ticks(screen.getByRole("img", { name: "A 2 inch ruler" }));
    expect(at).toHaveLength(33);
    expect(at[16]).toBe(30 + 254);
  });

  test("an app can name it without giving the length away", () => {
    render(<Ruler length={8} unit="in" label="A ruler" />);
    expect(screen.getByRole("img", { name: "A ruler" })).toBeTruthy();
    expect(rulerWords(8, "in")).toBe("An 8 inch ruler");
  });

  test.each([
    { length: 0 },
    { length: 2.5 },
    { length: 31 },
    { length: 13, unit: "in" as const },
    { length: 5, divisions: 4 },
    { length: 5, unit: "in" as const, divisions: 10 },
  ])("refuses a ruler that does not exist: %o", (props) => {
    expect(() => render(<Ruler {...props} />)).toThrow(RangeError);
  });
});
