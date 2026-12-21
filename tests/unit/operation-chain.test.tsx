import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { OperationChain, operationChainWords } from "../../src";
import { renderWithStrata } from "../../src/testing";

describe("OperationChain", () => {
  it("renders nodes and typographic operation arrows with accessible words", () => {
    const { container } = renderWithStrata(
      <OperationChain
        nodes={[8, null, 22]}
        operations={[
          ["+", 3],
          ["*", 2],
        ]}
      />,
    );
    expect(screen.getByRole("img")).toHaveAttribute(
      "aria-label",
      "Operation chain: eight, plus three, blank, times two, 22",
    );
    expect(container.querySelector('[data-node="0"]')).toHaveAttribute("data-state", "given");
    expect(container.querySelector('[data-node="1"]')).toHaveAttribute("data-state", "hidden");
    expect(container.querySelector('[data-operation="1"]')).toHaveTextContent("× 2");
    expect(operationChainWords([10, null], [["-", 4]])).toBe("Operation chain: ten, minus four, blank");
    expect(operationChainWords([12, 4], [["/", 3]])).toBe("Operation chain: twelve, divided by three, four");
  });

  it("displays filled values, active ring, and correct/wrong feedback states", () => {
    const { container } = renderWithStrata(
      <OperationChain
        nodes={[null, 15, null]}
        operations={[
          ["-", 3],
          ["/", 3],
        ]}
        values={{ 0: 18, 2: 6 }}
        statuses={{ 0: "correct", 2: "wrong" }}
        active={2}
      />,
    );
    expect(container.querySelector('[data-node="0"]')).toHaveAttribute("data-state", "correct");
    expect(container.querySelector('[data-node="2"]')).toHaveAttribute("data-state", "wrong");
    expect(screen.getByRole("img")).toHaveAttribute(
      "aria-label",
      "Operation chain: eighteen, correct, minus three, fifteen, divided by three, six, wrong",
    );
  });

  it("selects hidden nodes via buttons, leaves givens inert, and honours disabled", () => {
    const onSelect = vi.fn();
    const { rerender } = renderWithStrata(
      <OperationChain
        nodes={[6, null, null]}
        operations={[
          ["+", 4],
          ["*", 2],
        ]}
        values={{ 1: 10 }}
        statuses={{ 1: "correct" }}
        active={2}
        onSelectNode={onSelect}
      />,
    );
    expect(screen.getByRole("group")).toBeInTheDocument();
    const mid = screen.getByRole("button", { name: "Box 2, ten, correct" });
    expect(mid).toHaveAttribute("aria-pressed", "false");
    const end = screen.getByRole("button", { name: "Box 3, blank" });
    expect(end).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(mid);
    expect(onSelect).toHaveBeenCalledWith(1);

    rerender(
      <OperationChain
        nodes={[6, null, null]}
        operations={[
          ["+", 4],
          ["*", 2],
        ]}
        disabled
        onSelectNode={onSelect}
      />,
    );
    expect(screen.getByRole("button", { name: "Box 2, blank" })).toBeDisabled();
  });

  it("rejects malformed nodes, operation counts, and operands", () => {
    expect(() => renderWithStrata(<OperationChain nodes={[5]} operations={[]} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<OperationChain nodes={[5, null]} operations={[]} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<OperationChain nodes={[1.5, null]} operations={[["+", 1]]} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<OperationChain nodes={[5, null]} operations={[["+", 0]]} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<OperationChain nodes={[5, null]} operations={[["%" as "+", 2]]} />)).toThrow(
      RangeError,
    );
  });
});
