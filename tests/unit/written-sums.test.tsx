import { describe, expect, it, vi } from "vite-plus/test";
import { fireEvent, screen } from "@testing-library/react";
import { BarModel, ColumnSum, barModelWords, columnSumTermsWords, columnSumWords } from "../../src";
import { renderWithStrata } from "../../src/testing";

// A written sum in columns, and a bar model for a missing part (the written-algorithm and bar-model skills).

describe("ColumnSum", () => {
  it("lines digits up in place-value columns under H, T and O, and names the sum in words", () => {
    const { container } = renderWithStrata(<ColumnSum top={47} bottom={25} />);
    expect(screen.getByRole("img", { name: "47 plus 25" })).toBeInTheDocument();
    expect(container.textContent).toContain("TO");
    expect(container.textContent).not.toContain("H");
    expect(container.textContent).toContain("+");
  });

  it("draws three columns for a hundreds sum, and a minus for a take-away", () => {
    const { container } = renderWithStrata(<ColumnSum top={452} bottom={138} op="-" />);
    expect(container.textContent).toContain("HTO");
    expect(container.textContent).toContain("−");
    expect(columnSumWords(452, 138, "-")).toBe("452 minus 138");
  });

  it("gives the answer row one cell per column, blanks dashed, and rings the active cell", () => {
    const { container } = renderWithStrata(<ColumnSum top={47} bottom={25} answer={[null, 2]} active={1} />);
    expect(container.querySelectorAll("[data-answer]")).toHaveLength(2);
    expect(container.querySelector('[data-answer="0"]')?.className).toContain("border-dashed");
    expect(container.querySelector('[data-answer="1"]')?.className).toContain("ring-4");
    expect(screen.getByRole("img", { name: "47 plus 25, answer a missing digit 2" })).toBeInTheDocument();
  });

  it("adds a column when the sum is longer than both numbers", () => {
    const { container } = renderWithStrata(<ColumnSum top={78} bottom={45} answer={[1, 2, 3]} />);
    expect(container.querySelectorAll("[data-answer]")).toHaveLength(3);
  });

  it("draws carried tens and a crossed borrow", () => {
    const { container } = renderWithStrata(<ColumnSum top={47} bottom={25} carries={[1, null]} />);
    expect(container.querySelectorAll("[data-carry]")).toHaveLength(2);
    expect(container.querySelector("[data-carry]")?.textContent).toBe("1");
    const taken = renderWithStrata(<ColumnSum top={52} bottom={27} op="-" borrows={[{ crossed: 5, now: 4 }, null]} />);
    expect(taken.container.querySelector("[data-crossed]")?.textContent).toBe("5");
    expect(taken.container.querySelector("[data-borrowed]")?.textContent).toBe("4");
  });

  it("hides headings when asked", () => {
    const { container } = renderWithStrata(<ColumnSum top={47} bottom={25} headings={false} />);
    expect(container.textContent).not.toContain("T");
  });

  it("refuses what it cannot draw", () => {
    expect(() => renderWithStrata(<ColumnSum top={1000} bottom={1} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<ColumnSum top={5} bottom={9} op="-" />)).toThrow(RangeError);
    expect(() => renderWithStrata(<ColumnSum top={47} bottom={25} answer={[1]} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<ColumnSum top={47} bottom={25} active={5} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<ColumnSum top={47} bottom={25} carries={[1]} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<ColumnSum top={47} bottom={25} borrows={[null]} />)).toThrow(RangeError);
  });

  it("takes its own label", () => {
    renderWithStrata(<ColumnSum top={47} bottom={25} label="Work out the sum" />);
    expect(screen.getByRole("img", { name: "Work out the sum" })).toBeInTheDocument();
  });
});

describe("BarModel", () => {
  it("draws parts in proportion, the missing one the rest of the bar", () => {
    const { container } = renderWithStrata(<BarModel whole={10} parts={[7, null]} />);
    const bar = container.querySelector("[data-whole]")!;
    const widths = [...bar.children].map((c) => (c as HTMLElement).style.width);
    expect(widths).toEqual(["70%", "30%"]);
    expect(bar.querySelector("[data-hidden]")?.textContent).toBe("?");
    expect(container.querySelector("[data-equation]")?.textContent).toBe("7+?=10");
    expect(screen.getByRole("img", { name: "Ten, made of seven and a missing number" })).toBeInTheDocument();
  });

  it("can hide the whole instead, and then the equation asks for it", () => {
    const { container } = renderWithStrata(<BarModel whole={null} parts={[3, 4]} equation />);
    expect(container.querySelector("[data-equation]")?.textContent).toBe("3+4=?");
    expect(barModelWords(null, [3, 4])).toBe("A missing number, made of three and four");
    expect(container.querySelectorAll("[data-hidden]")).toHaveLength(1);
  });

  it("can leave out the equation and take its own label", () => {
    const { container } = renderWithStrata(
      <BarModel whole={9} parts={[2, 3, null]} equation={false} label="Find the missing part" />,
    );
    expect(container.querySelector("[data-equation]")).toBeNull();
    expect(screen.getByRole("img", { name: "Find the missing part" })).toBeInTheDocument();
  });

  it("shares a bar of zero equally", () => {
    const { container } = renderWithStrata(<BarModel whole={0} parts={[0, 0]} />);
    expect([...container.querySelector("[data-whole]")!.children].map((c) => (c as HTMLElement).style.width)).toEqual([
      "50%",
      "50%",
    ]);
  });

  it("refuses a bar with two unknowns, parts that do not fit, or too few parts", () => {
    expect(() => renderWithStrata(<BarModel whole={10} parts={[null, null]} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<BarModel whole={null} parts={[3, null]} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<BarModel whole={10} parts={[7, 7]} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<BarModel whole={10} parts={[8, 5, null]} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<BarModel whole={10} parts={[10]} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<BarModel whole={101} parts={[1, 2]} />)).toThrow(RangeError);
  });
});

describe("review fixes", () => {
  it("has a heading for every column up to the thousands and blanks leading zeros", () => {
    const { container } = renderWithStrata(<ColumnSum top={999} bottom={1} answer={[1, 0, 0, 0]} />);
    expect(container.textContent).toContain("Th");
    const { container: c2 } = renderWithStrata(<ColumnSum top={100} bottom={99} op="-" answer={[0, 0, 1]} />);
    expect(c2.querySelector('[data-answer="0"]')?.textContent).toBe("");
    expect(c2.querySelector('[data-answer="1"]')?.textContent).toBe("");
    expect(c2.querySelector('[data-answer="2"]')?.textContent).toBe("1");
  });

  it("supports multi-term ColumnSum with interactive carries, answer cells, and feedback states", () => {
    const onSelectAnswer = vi.fn();
    const onSelectCarry = vi.fn();
    const { container } = renderWithStrata(
      <ColumnSum
        terms={[4500, 6200, 125]}
        carries={[1, 0, null, null, null]}
        carryStatuses={["correct", "wrong", undefined, undefined, undefined]}
        answer={[1, 0, 8, 2, null]}
        answerStatuses={["correct", "correct", "wrong", "correct", undefined]}
        active={4}
        activeCarry={1}
        onSelectAnswer={onSelectAnswer}
        onSelectCarry={onSelectCarry}
      />,
    );
    expect(container.textContent).toContain("TTh");
    expect(columnSumTermsWords([34, 28, 19], [8, null])).toBe("34 plus 28 plus nineteen, answer 8 a missing digit");
    fireEvent.click(screen.getByRole("button", { name: "Carry Th, 0, wrong" }));
    expect(onSelectCarry).toHaveBeenCalledWith(1);
    fireEvent.click(screen.getByRole("button", { name: "Answer O, blank" }));
    expect(onSelectAnswer).toHaveBeenCalledWith(4);
    expect(() => renderWithStrata(<ColumnSum terms={[10]} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<ColumnSum terms={[10, 20]} borrows={[null, null]} />)).toThrow(RangeError);
  });

  it("supports interactive selection, filled values, feedback, and disabled states on BarModel", () => {
    const onSelect = vi.fn();
    const { rerender } = renderWithStrata(
      <BarModel whole={10} parts={[7, null]} value={3} status="correct" active onSelectMissing={onSelect} />,
    );
    expect(barModelWords(10, [7, null], 3, "correct")).toBe("Ten, made of seven and three, correct");
    const btn = screen.getByRole("button", { name: "Missing part, three, correct" });
    expect(btn).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(btn);
    expect(onSelect).toHaveBeenCalledTimes(1);

    rerender(<BarModel whole={null} parts={[3, 4]} value={8} status="wrong" disabled onSelectMissing={onSelect} />);
    expect(screen.getByRole("button", { name: "Missing whole, eight, wrong" })).toBeDisabled();
    expect(barModelWords(10, [7, null], undefined, "wrong")).toBe("Ten, made of seven and a missing number, wrong");

    rerender(
      <ColumnSum
        terms={[47, 38]}
        carries={[1, 0]}
        carryStatuses={["wrong", "correct"]}
        answer={[7, 5]}
        answerStatuses={["wrong", "correct"]}
      />,
    );
    expect(screen.getByRole("img")).toHaveAttribute(
      "aria-label",
      "47 plus 38, answer 7, wrong 5, correct, carries T 1 wrong, O 0 correct",
    );

    const { container: barRo } = renderWithStrata(<BarModel whole={10} parts={[7, null]} active />);
    expect(barRo.querySelector("[data-hidden]")?.className).toContain("ring-2");

    const { container: sumRo } = renderWithStrata(<ColumnSum top={47} bottom={25} activeCarry={0} />);
    expect(sumRo.querySelector("[data-carry]")?.className).toContain("ring-2");
  });
});
