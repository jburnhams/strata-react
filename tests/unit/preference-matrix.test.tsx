import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PreferenceMatrix } from "../../src";

const CANDIDATES = [
  { id: "lightroom", label: "Lightroom" },
  { id: "auto5", label: "auto5" },
  { id: "auto3", label: "auto3", retired: true },
  { id: "neutral", label: "Neutral" },
];

const PAIRS = [
  { a: "auto5", b: "auto3", aWins: 21, bWins: 7, ties: 2 },
  { a: "lightroom", b: "neutral", aWins: 19, bWins: 4, ties: 0 },
  { a: "auto5", b: "lightroom", aWins: 12, bWins: 18, ties: 1 },
];

describe("PreferenceMatrix", () => {
  it("renders symmetric head-to-head counts, explicit missing cells, and retired markers", () => {
    render(<PreferenceMatrix label="Arena head-to-head" candidates={CANDIDATES} pairs={PAIRS} />);

    expect(screen.getByRole("table", { name: "Arena head-to-head" })).toBeInTheDocument();
    expect(screen.getByText("84 votes")).toBeInTheDocument();
    expect(screen.getByText("retired")).toBeInTheDocument();

    // auto5 vs auto3: 21/(21+7) = 75%
    const forward = screen.getByRole("button", { name: "auto5 vs auto3: auto5 21, auto3 7, 2 ties" });
    expect(within(forward).getByText("75%")).toBeInTheDocument();
    expect(within(forward).getByText("21–7 · 2t")).toBeInTheDocument();

    // auto3 vs auto5: 7/28 = 25%
    const reverse = screen.getByRole("button", { name: "auto3 vs auto5: auto3 7, auto5 21, 2 ties" });
    expect(within(reverse).getByText("25%")).toBeInTheDocument();

    // Uncompared pair (auto3 vs neutral) shows explicit missing cell, not 0%
    expect(screen.getByLabelText("auto3 vs Neutral: no comparisons")).toHaveTextContent("—");
  });

  it("updates the opposing contrast bar and notifies onSelectPair when clicking a cell", async () => {
    const user = userEvent.setup();
    const onSelectPair = vi.fn();
    render(
      <PreferenceMatrix label="Arena head-to-head" candidates={CANDIDATES} pairs={PAIRS} onSelectPair={onSelectPair} />,
    );

    await user.click(screen.getByRole("button", { name: "Lightroom vs Neutral: Lightroom 19, Neutral 4" }));
    expect(onSelectPair).toHaveBeenCalledWith({
      rowId: "lightroom",
      colId: "neutral",
      rowLabel: "Lightroom",
      colLabel: "Neutral",
      rowWins: 19,
      colWins: 4,
      ties: 0,
      total: 23,
    });
    expect(screen.getByRole("img", { name: "Lightroom 19, ties 0, Neutral 4" })).toBeInTheDocument();
  });

  it("handles empty pairs honestly without fabricating 0% losses", () => {
    render(<PreferenceMatrix label="Empty matrix" candidates={CANDIDATES} pairs={[]} />);
    expect(screen.getByText("No comparisons")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("renders candidate notes in headers and the selected contrast footer", () => {
    render(
      <PreferenceMatrix
        label="Noted matrix"
        candidates={[
          { id: "a", label: "auto5", note: "ResNet-18 hybrid" },
          { id: "b", label: "neutral", note: "baseline RAW" },
        ]}
        pairs={[{ a: "a", b: "b", aWins: 10, bWins: 2 }]}
      />,
    );
    expect(screen.getByText("(ResNet-18 hybrid)")).toBeInTheDocument();
    expect(screen.getByText("(baseline RAW)")).toBeInTheDocument();
    expect(screen.getAllByTitle("ResNet-18 hybrid").length).toBe(2);
  });

  it("ignores pairs outside candidates and formats large counts with shared format.integer", () => {
    render(
      <PreferenceMatrix
        label="Scoped counts"
        candidates={[
          { id: "a", label: "A" },
          { id: "b", label: "B" },
        ]}
        pairs={[
          { a: "a", b: "b", aWins: 1200, bWins: 300 },
          { a: "a", b: "unknown", aWins: 500, bWins: 500 },
        ]}
      />,
    );
    expect(screen.getByText("1,500 votes")).toBeInTheDocument();
    expect(screen.getByText("1,200–300")).toBeInTheDocument();
  });

  it("falls back to defaultPair in uncontrolled mode when the selected pair is filtered out", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<PreferenceMatrix label="Filterable matrix" candidates={CANDIDATES} pairs={PAIRS} />);

    await user.click(screen.getByRole("button", { name: "Lightroom vs Neutral: Lightroom 19, Neutral 4" }));
    expect(screen.getByRole("img", { name: "Lightroom 19, ties 0, Neutral 4" })).toBeInTheDocument();

    // Filter out Neutral; selection should fall back cleanly to the remaining pair
    rerender(
      <PreferenceMatrix
        label="Filterable matrix"
        candidates={CANDIDATES.filter((c) => c.id !== "neutral")}
        pairs={PAIRS}
      />,
    );
    expect(
      screen.getByRole("img", { name: /Lightroom 18, ties 1, auto5 12|auto5 12, ties 1, Lightroom 18/ }),
    ).toBeInTheDocument();
  });
});
