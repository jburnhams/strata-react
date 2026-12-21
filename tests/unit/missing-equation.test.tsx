import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { MissingEquation, missingEquationWords } from "../../src";
import { renderWithStrata } from "../../src/testing";

describe("MissingEquation", () => {
  it("renders typographic operators and accessible words for any missing slot", () => {
    const { container, rerender } = renderWithStrata(<MissingEquation left={null} op="*" right={6} result={42} />);
    expect(screen.getByRole("img")).toHaveAttribute("aria-label", "Equation: blank times six equals 42");
    expect(container.querySelector("[data-operator]")).toHaveTextContent("×");
    expect(container.querySelector('[data-slot="left"]')).toHaveAttribute("data-state", "hidden");

    rerender(<MissingEquation left={24} op="/" right={null} result={6} value={4} status="correct" />);
    expect(container.querySelector("[data-operator]")).toHaveTextContent("÷");
    expect(container.querySelector('[data-slot="right"]')).toHaveAttribute("data-state", "correct");
    expect(missingEquationWords(12, "-", 5, null, 8, "wrong")).toBe("Equation: twelve minus five equals eight, wrong");
    expect(missingEquationWords(3, "+", null, 9)).toBe("Equation: three plus blank equals nine");
  });

  it("handles interactive selection and disabled state", () => {
    const onSelect = vi.fn();
    const { rerender } = renderWithStrata(
      <MissingEquation left={15} op="-" right={null} result={9} active onSelectMissing={onSelect} />,
    );
    const btn = screen.getByRole("button", { name: "Missing right, blank" });
    expect(btn).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(btn);
    expect(onSelect).toHaveBeenCalledTimes(1);

    rerender(
      <MissingEquation left={15} op="-" right={null} result={9} value={6} disabled onSelectMissing={onSelect} />,
    );
    expect(screen.getByRole("button", { name: "Missing right, six" })).toBeDisabled();
  });

  it("rejects zero or multiple missing slots, unsupported ops, and non-integers", () => {
    expect(() => renderWithStrata(<MissingEquation left={2} op="+" right={3} result={5} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<MissingEquation left={null} op="+" right={null} result={5} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<MissingEquation left={2} op={"%" as "+"} right={null} result={5} />)).toThrow(
      RangeError,
    );
    expect(() => renderWithStrata(<MissingEquation left={2.5} op="+" right={null} result={5} />)).toThrow(RangeError);
  });
});
