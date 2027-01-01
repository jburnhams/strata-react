import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { PartWholeBoard, type PartWholeStimulus } from "../../src/components/part-whole";
import { renderWithStrata } from "../../src/testing";

const base = { kind: "part_whole", instruction: "Split it.", allow_impossible: false } as const;
const facts: PartWholeStimulus = { ...base, mode: "facts", whole: 5, parts: [2, 3], required_facts: 4 };
const share: PartWholeStimulus = { ...base, mode: "share", rows: [{ whole: 14, parts: [null, null] }] };
const type = (label: string, text: string) =>
  fireEvent.change(screen.getByRole("textbox", { name: label }), { target: { value: text } });

describe("PartWholeBoard", () => {
  it("writes facts from the family's three numbers", () => {
    const onChange = vi.fn();
    renderWithStrata(<PartWholeBoard stimulus={facts} onChange={onChange} />);
    for (const name of ["2", "plus", "3", "equals", "5"])
      fireEvent.click(screen.getByRole("button", { name: `Tile ${name}` }));
    expect(onChange).toHaveBeenLastCalledWith({ facts: [["2", "+", "3", "=", "5"], [], [], []] });
    expect(screen.getByRole("button", { name: "Tile 2" })).toBeDisabled();
    expect(screen.getByRole("img", { name: /made of two and three/ })).toBeInTheDocument();
  });

  it("reports split boxes, keeping blank apart from 0", () => {
    const onChange = vi.fn();
    renderWithStrata(<PartWholeBoard stimulus={share} onChange={onChange} />);
    type("Split 1, part 1", "0");
    expect(onChange).toHaveBeenLastCalledWith({ rows: [[0, null]] });
    type("Split 1, part 2", "a14");
    expect(onChange).toHaveBeenLastCalledWith({ rows: [[0, 14]] });
  });

  it("keeps given parts and offers 'cannot be done' only when allowed", () => {
    const onChange = vi.fn();
    renderWithStrata(
      <PartWholeBoard
        stimulus={{ ...base, mode: "complement", rows: [{ whole: 7, parts: [3, null] }] }}
        onChange={onChange}
      />,
    );
    type("Split 1, part 2", "4");
    expect(onChange).toHaveBeenLastCalledWith({ rows: [[3, 4]] });
    expect(screen.queryByRole("button", { name: "It cannot be done" })).toBeNull();
  });

  it("toggles impossible and submits it", () => {
    const onSubmit = vi.fn();
    renderWithStrata(<PartWholeBoard stimulus={{ ...share, allow_impossible: true }} onSubmit={onSubmit} />);
    const button = screen.getByRole("button", { name: "It cannot be done" });
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    expect(onSubmit).toHaveBeenCalledWith({ impossible: true });
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-pressed", "false");
  });

  it("asks two jumps for bridge and tens and units boxes", () => {
    const onChange = vi.fn();
    const { rerender } = renderWithStrata(
      <PartWholeBoard stimulus={{ ...base, mode: "bridge", start: 8, change: -5 }} onChange={onChange} />,
    );
    type("First jump", "2");
    type("Then", "3");
    expect(onChange).toHaveBeenLastCalledWith({ rows: [[2, 3]] });
    rerender(
      <PartWholeBoard key="t" stimulus={{ ...base, mode: "tens-units", rows: [{ whole: 47, parts: [null, null] }] }} />,
    );
    expect(screen.getByRole("textbox", { name: "Split 1, Tens" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Split 1, Units" })).toBeInTheDocument();
  });

  it("shows the verdict's message and stays open for another try", () => {
    renderWithStrata(
      <PartWholeBoard
        stimulus={share}
        value={{ rows: [[8, 5]] }}
        verdict={{
          correct: false,
          score: 0,
          item_statuses: ["wrong"],
          item_messages: ["8 and 5 make 13, we need 14"],
        }}
      />,
    );
    expect(screen.getByText("8 and 5 make 13, we need 14")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Split 1, part 1" })).toBeEnabled();
  });
});

it("shows the whole of a complement row as dots with the known part filled", () => {
  renderWithStrata(
    <PartWholeBoard stimulus={{ ...base, mode: "complement", rows: [{ whole: 7, parts: [3, null] }] }} />,
  );
  expect(screen.getByRole("img", { name: "7 dots, 3 filled" })).toBeTruthy();
});

it("draws no dots for a whole above ten or outside a complement", () => {
  renderWithStrata(
    <PartWholeBoard stimulus={{ ...base, mode: "complement", rows: [{ whole: 14, parts: [3, null] }] }} />,
  );
  renderWithStrata(<PartWholeBoard stimulus={{ ...base, mode: "share", rows: [{ whole: 7, parts: [null, null] }] }} />);
  expect(screen.queryByRole("img", { name: /dots/ })).toBeNull();
});
