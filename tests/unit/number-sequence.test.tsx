import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { NumberSequence, numberSequenceWords } from "../../src";
import { renderWithStrata } from "../../src/testing";

describe("NumberSequence", () => {
  it("renders whole-number and tenths terms with accessible words", () => {
    const { container, rerender } = renderWithStrata(<NumberSequence terms={[2, 4, null, 8, null]} />);
    expect(screen.getByRole("img")).toHaveAttribute("aria-label", "Number sequence: two, four, blank, eight, blank");
    expect(container.querySelector('[data-term="0"]')).toHaveAttribute("data-state", "given");
    expect(container.querySelector('[data-term="2"]')).toHaveAttribute("data-state", "hidden");

    rerender(<NumberSequence terms={["1.2", "1.4", null, "1.8"]} values={{ 2: "1.6" }} useTenths />);
    expect(container.firstElementChild).toHaveAttribute("data-tenths");
    expect(container.querySelector('[data-term="2"]')).toHaveAttribute("data-state", "filled");
    expect(container.querySelector('[data-term="2"]')).toHaveTextContent("1.6");
    expect(numberSequenceWords(["1.2", null, "1.6"], { 1: "1.4" }, { 1: "correct" })).toBe(
      "Number sequence: 1.2, 1.4, correct, 1.6",
    );
  });

  it("treats zero as filled and supports feedback states", () => {
    const { container } = renderWithStrata(
      <NumberSequence
        terms={[4, 2, null, -2, null]}
        values={{ 2: 0, 4: -3 }}
        statuses={{ 2: "correct", 4: "wrong" }}
      />,
    );
    expect(container.querySelector('[data-term="2"]')).toHaveAttribute("data-state", "correct");
    expect(container.querySelector('[data-term="2"]')).toHaveTextContent("0");
    expect(container.querySelector('[data-term="4"]')).toHaveAttribute("data-state", "wrong");
  });

  it("selects missing terms via buttons and honours disabled", () => {
    const onSelect = vi.fn();
    const { rerender } = renderWithStrata(
      <NumberSequence
        terms={[10, null, 6, null]}
        values={{ 1: 8 }}
        statuses={{ 1: "correct" }}
        active={3}
        onSelectTerm={onSelect}
      />,
    );
    expect(screen.getByRole("group")).toBeInTheDocument();
    const second = screen.getByRole("button", { name: "Term 2, eight, correct" });
    expect(second).toHaveAttribute("aria-pressed", "false");
    const fourth = screen.getByRole("button", { name: "Term 4, blank" });
    expect(fourth).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(second);
    expect(onSelect).toHaveBeenCalledWith(1);

    rerender(<NumberSequence terms={[10, null, 6, null]} disabled onSelectTerm={onSelect} />);
    expect(screen.getByRole("button", { name: "Term 2, blank" })).toBeDisabled();
  });

  it("rejects sequences with fewer than 2 terms, fewer than 2 visible terms, or non-finite numbers", () => {
    expect(() => renderWithStrata(<NumberSequence terms={[1]} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<NumberSequence terms={[1, null, null]} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<NumberSequence terms={[1, Number.NaN, 3]} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<NumberSequence terms={["", "1.4", null]} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<NumberSequence terms={["   ", "1.4", null]} />)).toThrow(RangeError);
  });
});
