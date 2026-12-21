import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { FactFamily, factFamilyWords } from "../../src";
import { renderWithStrata } from "../../src/testing";

describe("FactFamily", () => {
  it("renders read-only fact families and derives 2 rows for doubles", () => {
    const { container } = renderWithStrata(
      <FactFamily
        numbers={[5, 5, 10]}
        equations={[
          { left: 5, op: "+", right: 5, result: 10 },
          { left: 10, op: "-", right: 5, result: 5 },
        ]}
        statuses={["correct", "correct"]}
      />,
    );
    expect(container.querySelectorAll("[data-row]")).toHaveLength(2);
    expect(screen.getByRole("img")).toHaveAttribute(
      "aria-label",
      "Fact family for five, five, ten, 2 facts: fact 1: five plus five equals ten, correct; fact 2: ten minus five equals five, correct",
    );
    expect(factFamilyWords([3, 4, 7])).toContain("4 facts");
    expect(factFamilyWords([0, 5, 5])).toContain("4 facts");
    renderWithStrata(
      <FactFamily
        numbers={[0, 5, 5]}
        equations={[
          { left: 0, op: "+", right: 5, result: 5 },
          { left: 5, op: "+", right: 0, result: 5 },
          { left: 5, op: "-", right: 0, result: 5 },
          { left: 5, op: "-", right: 5, result: 0 },
        ]}
        statuses={[undefined, "wrong", undefined, undefined]}
        messages={[undefined, "Duplicate fact", undefined, undefined]}
      />,
    );
    expect(screen.getAllByRole("img")[1]).toHaveAttribute("aria-label", expect.stringContaining("Duplicate fact"));
  });

  it("supports clickable family chips, slot selection, inline operator toggle, and row messages", () => {
    const onSelectSlot = vi.fn();
    const onOpChange = vi.fn();
    const onPickNumber = vi.fn();
    renderWithStrata(
      <FactFamily
        numbers={[3, 4, 7]}
        equations={[{ left: 3, op: "+", right: 4, result: 7 }]}
        statuses={[undefined, "wrong"]}
        messages={[undefined, "Duplicate fact"]}
        active={[1, "left"]}
        onSelectSlot={onSelectSlot}
        onOpChange={onOpChange}
        onPickNumber={onPickNumber}
      />,
    );
    expect(screen.getByText("Duplicate fact")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Use seven" }));
    expect(onPickNumber).toHaveBeenCalledWith(7);

    const slot = screen.getByRole("button", { name: "Fact 2, left, blank" });
    expect(slot).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(slot);
    expect(onSelectSlot).toHaveBeenCalledWith(1, "left");

    const opGroup = screen.getByRole("radiogroup", { name: "Fact 2, operator" });
    fireEvent.click(within(opGroup).getByRole("radio", { name: "minus" }));
    expect(onOpChange).toHaveBeenCalledWith(1, "-");
  });

  it("supports slot-based operator selection and disabled state", () => {
    const onSelectSlot = vi.fn();
    const { rerender } = renderWithStrata(<FactFamily numbers={[2, 5, 7]} onSelectSlot={onSelectSlot} />);
    fireEvent.click(screen.getByRole("button", { name: "Fact 1, operator blank" }));
    expect(onSelectSlot).toHaveBeenCalledWith(0, "op");

    rerender(<FactFamily numbers={[2, 5, 7]} disabled onSelectSlot={onSelectSlot} onPickNumber={() => {}} />);
    expect(screen.getByRole("button", { name: "Use two" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Fact 1, left, blank" })).toBeDisabled();
  });

  it("rejects invalid numbers, expectedCount, and excess equations", () => {
    expect(() => renderWithStrata(<FactFamily numbers={[1.5, 2, 3]} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<FactFamily numbers={[1, 2, 3]} expectedCount={5} />)).toThrow(RangeError);
    expect(() =>
      renderWithStrata(
        <FactFamily
          numbers={[2, 2, 4]}
          expectedCount={2}
          equations={[
            { left: 2, op: "+", right: 2, result: 4 },
            { left: 4, op: "-", right: 2, result: 2 },
            { left: 2, op: "+", right: 2, result: 4 },
          ]}
        />,
      ),
    ).toThrow(RangeError);
  });
});
