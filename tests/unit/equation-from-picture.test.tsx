import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { EquationFromPictureBoard, type EquationFromPictureStimulus } from "../../src/components/equation-from-picture";
import { renderWithStrata } from "../../src/testing";

const stimulus: EquationFromPictureStimulus = {
  kind: "equation_from_picture",
  mode: "family",
  alt: "A group of red ball items, then a group of blue ball items",
  instruction: "Write the number family for the picture.",
  scene: { viewBox: [1000, 300], nodes: [{ id: "r-1", type: "object", at: [68, 68], props: { kind: "ball" } }] },
  slots: [{ template: ["_", "_", "_", "_", "_"] }, { template: ["7", "−", "_", "=", "_"] }],
  tiles: ["2", "3", "4", "+", "−", "="],
};

const tile = (name: string) => screen.getByRole("button", { name: `Tile ${name}` });

describe("EquationFromPictureBoard", () => {
  it("builds a free sentence tile by tile, and removes the last", () => {
    const onChange = vi.fn();
    renderWithStrata(<EquationFromPictureBoard stimulus={stimulus} onChange={onChange} />);
    for (const t of ["2", "plus", "3"]) fireEvent.click(tile(t));
    expect(onChange).toHaveBeenLastCalledWith({ sentences: [["2", "+", "3"], []] });
    fireEvent.click(screen.getByRole("button", { name: "Remove last tile" }));
    expect(onChange).toHaveBeenLastCalledWith({ sentences: [["2", "+"], []] });
  });

  it("keeps printed tiles, marks unfilled blanks and stops when full", () => {
    const onChange = vi.fn();
    renderWithStrata(<EquationFromPictureBoard stimulus={stimulus} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: /^Sentence 2: 7 take away blank equals blank/ }));
    fireEvent.click(tile("3"));
    expect(onChange).toHaveBeenLastCalledWith({ sentences: [[], ["7", "−", "3", "=", "_"]] });
    fireEvent.click(tile("4"));
    expect(tile("2")).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Remove last tile" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove last tile" }));
    expect(onChange).toHaveBeenLastCalledWith({ sentences: [[], []] });
  });

  it("submits, and shows the verdict per row and stays open", () => {
    const onSubmit = vi.fn();
    const { rerender } = renderWithStrata(<EquationFromPictureBoard stimulus={stimulus} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    expect(onSubmit).toHaveBeenCalledWith({ sentences: [[], []] });
    rerender(
      <EquationFromPictureBoard
        stimulus={stimulus}
        verdict={{
          correct: false,
          score: 0,
          item_statuses: ["wrong"],
          item_messages: ["Count both sides again"],
        }}
      />,
    );
    const list = screen.getByRole("list", { name: "Number sentences" });
    expect(within(list).getByRole("button", { name: /Sentence 1.*wrong/ })).toBeEnabled();
    expect(screen.getByText("Count both sides again")).toBeInTheDocument();
    expect(tile("2")).toBeEnabled();
  });

  it("has a picture named without any count", () => {
    renderWithStrata(<EquationFromPictureBoard stimulus={stimulus} />);
    expect(screen.getByRole("img", { name: stimulus.alt })).toBeInTheDocument();
  });
});
