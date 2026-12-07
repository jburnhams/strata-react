import { describe, expect, it, vi } from "vite-plus/test";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { GroupTable } from "../../src";
import { renderWithStrata } from "../../src/testing";

// GroupTable: a breakdown the person chooses (one or two attributes), the figures after the group columns, sorted like any table.

const dimensions = [
  { key: "app", label: "App" },
  { key: "model", label: "Model" },
  { key: "size", label: "Request size" },
];
const groups = [
  { app: "scan", model: "haiku", size: "under 1k", calls: 12, cost: 0.31 },
  { app: "reels", model: null, size: "1k to 10k", calls: 3, cost: null },
];
const measures = [
  { key: "calls", header: "Calls", format: (v: number) => String(v) },
  { key: "cost", header: "Cost", format: (v: number) => `$${v.toFixed(2)}` },
];

describe("GroupTable", () => {
  it("shows the chosen attributes as columns, then the figures, and a missing value as an en dash", () => {
    renderWithStrata(
      <GroupTable
        caption="Spend by group"
        dimensions={dimensions}
        by={["app", "model"]}
        onByChange={() => {}}
        groups={groups}
        measures={measures}
      />,
    );
    const table = screen.getByRole("grid", { name: "Spend by group" });
    const headers = within(table)
      .getAllByRole("columnheader")
      .map((h) => h.textContent);
    expect(headers).toEqual(["App", "Model", "Calls", "Cost"]);
    const rows = within(table)
      .getAllByRole("row")
      .slice(1)
      .map((r) => r.textContent ?? "");
    expect(rows.some((r) => r.includes("reels") && r.includes("–"))).toBe(true);
  });

  it("changes the grouping through onByChange, with 'then by' splitting the first choice", async () => {
    const onByChange = vi.fn();
    const user = userEvent.setup();
    renderWithStrata(
      <GroupTable
        caption="Spend"
        dimensions={dimensions}
        by={["app"]}
        onByChange={onByChange}
        groups={groups}
        measures={measures}
      />,
    );
    await user.selectOptions(screen.getByLabelText("Group by"), "size");
    expect(onByChange).toHaveBeenLastCalledWith(["size"]);
    await user.selectOptions(screen.getByLabelText("Then by"), "model");
    expect(onByChange).toHaveBeenLastCalledWith(["app", "model"]);
  });

  it("offers no 'then by' attribute the first choice already uses", () => {
    renderWithStrata(
      <GroupTable
        caption="Spend"
        dimensions={dimensions}
        by={["model", "app"]}
        onByChange={() => {}}
        groups={groups}
        measures={measures}
      />,
    );
    const options = within(screen.getByLabelText("Then by"))
      .getAllByRole("option")
      .map((o) => o.textContent);
    expect(options).toEqual(["Nothing", "App", "Request size"]);
  });
});
