import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { ComparisonSigns, comparisonSignsWords } from "../../src";
import { renderWithStrata } from "../../src/testing";

describe("ComparisonSigns", () => {
  it("renders read-only comparison chains with accessible words and feedback states", () => {
    const { container } = renderWithStrata(
      <ComparisonSigns values={[-4, 2, 2]} signs={["<", ">"]} statuses={["correct", "wrong"]} />,
    );
    expect(screen.getByRole("img")).toHaveAttribute(
      "aria-label",
      "Comparison: -4, less than, correct, two, greater than, wrong, two",
    );
    expect(container.querySelector('[data-gap="0"]')).toHaveAttribute("data-state", "correct");
    expect(container.querySelector('[data-gap="1"]')).toHaveAttribute("data-state", "wrong");
    expect(comparisonSignsWords([5, 5], [null])).toBe("Comparison: five, blank, five");
  });

  it("lets learners select and clear signs via React Aria ToggleButtonGroups", () => {
    const onChange = vi.fn();
    renderWithStrata(<ComparisonSigns values={[3, 7, 7]} signs={["<", null]} activeGap={1} onChange={onChange} />);
    const firstGroup = screen.getByRole("radiogroup", { name: "Sign between 3 and 7" });
    expect(within(firstGroup).getByRole("radio", { name: "less than" })).toHaveAttribute("aria-checked", "true");

    const secondGroup = screen.getByRole("radiogroup", { name: "Sign between 7 and 7" });
    fireEvent.click(within(secondGroup).getByRole("radio", { name: "equal to" }));
    expect(onChange).toHaveBeenCalledWith(["<", "="]);

    // Clicking the already selected sign toggles it back to null.
    fireEvent.click(within(firstGroup).getByRole("radio", { name: "less than" }));
    expect(onChange).toHaveBeenCalledWith([null, null]);
  });

  it("disables all buttons when disabled", () => {
    renderWithStrata(<ComparisonSigns values={[1, 9]} signs={[null]} disabled onChange={() => {}} />);
    for (const btn of screen.getAllByRole("radio")) {
      expect(btn).toBeDisabled();
    }
  });

  it("rejects out-of-range counts, non-integers, and mismatched sign/status lengths", () => {
    expect(() => renderWithStrata(<ComparisonSigns values={[1]} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<ComparisonSigns values={[1, 2, 3, 4, 5, 6]} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<ComparisonSigns values={[1.5, 2]} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<ComparisonSigns values={[1, 2, 3]} signs={["<"]} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<ComparisonSigns values={[1, 2, 3]} statuses={["correct"]} />)).toThrow(RangeError);
  });
});
