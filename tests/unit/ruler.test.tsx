import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vite-plus/test";
import { RulerMarks } from "../../src/components/ruler-marks";
import { Ruler, rulerWords } from "../../src";

const ticks = (el: Element) => Array.from(el.querySelectorAll("line"), (l) => Number(l.getAttribute("x1")));

describe("Ruler", () => {
  test("something laid along it starts and ends on the marks it says", () => {
    const { container, rerender } = render(<Ruler length={10} divisions={1} thing={{ length: 6 }} />);
    const ribbon = container.querySelector("rect[data-thing]");
    expect([ribbon?.getAttribute("x"), ribbon?.getAttribute("width")]).toEqual(["30", "600"]);
    rerender(<Ruler length={10} thing={{ length: 7, start: 2, look: "pencil" }} />);
    const point = container.querySelectorAll("[data-thing] path")[1].getAttribute("d");
    expect(point).toContain("L930 "); // 2 + 7 centimetres from nought, which is at 30
  });

  test("the lead of a very short pencil stays inside it", () => {
    const { container } = render(<Ruler length={10} thing={{ length: 0.1, look: "pencil" }} />);
    const lead = container.querySelectorAll("[data-thing] path")[2].getAttribute("d");
    expect(Number(lead?.match(/M([\d.]+)/)?.[1])).toBeGreaterThan(30);
  });

  test("a thing that does not fit on it is refused", () => {
    expect(() => render(<Ruler length={5} thing={{ length: 4, start: 2 }} />)).toThrow(/fits on it/);
    expect(() => render(<Ruler length={5} thing={{ length: 0 }} />)).toThrow(/fits on it/);
  });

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

describe("RulerMarks", () => {
  const marks = (props: Partial<Parameters<typeof RulerMarks>[0]>) => {
    const { container } = render(
      <svg>
        <RulerMarks length={2} per={100} tall={46} major={{ className: "major" }} {...props} />
      </svg>,
    );
    return container;
  };

  test("half ticks are the same share of a whole one however finely the ruler is marked", () => {
    for (const parts of [2, 4, 8, 10, 16]) {
      const lines = marks({ parts }).querySelectorAll("line");
      expect(lines[0].getAttribute("y2")).toBe("46");
      expect(lines[parts / 2].getAttribute("y2")).toBe("34");
    }
  });

  test("unnumbered units have no number, and finer ticks take the major paint unless given their own", () => {
    const el = marks({ parts: 2, text: {}, labelled: (n) => n !== 1 });
    expect(Array.from(el.querySelectorAll("text"), (t) => t.textContent)).toEqual(["0", "2"]);
    expect(el.querySelectorAll("line.major")).toHaveLength(5);
    expect(marks({ parts: 2, minor: { className: "minor" } }).querySelectorAll("line.minor")).toHaveLength(2);
  });
});
