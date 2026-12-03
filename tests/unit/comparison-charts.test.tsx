import { describe, expect, it } from "vite-plus/test";
import { screen, within } from "@testing-library/react";
import { BarList, HeatTable } from "../../src";
import { renderWithStrata } from "../../src/testing";

// BarList and HeatTable (issue #469): measured values compared, the number always in text.

const items = [
  { id: "a", label: "Alpha", value: 12 },
  { id: "b", label: "Beta", value: 48 },
  { id: "c", label: "Gamma", value: null },
  { id: "d", label: "Delta", value: 24, note: "n = 6" },
];

describe("BarList", () => {
  it("sorts largest first with unknown values last, and keeps every number in text", () => {
    renderWithStrata(<BarList label="Latency" items={items} />);
    const rows = within(screen.getByRole("list", { name: "Latency" })).getAllByRole("listitem");
    expect(rows.map((r) => r.textContent)).toEqual(["Beta48", "Deltan = 624", "Alpha12", "Gamma–"]);
  });

  it("draws bars from zero against the largest value, or a shared max", () => {
    const { container } = renderWithStrata(<BarList label="Latency" items={items} />);
    const widths = [...container.querySelectorAll<HTMLElement>("li [style]")].map((e) => e.style.width);
    expect(widths).toEqual(["100%", "50%", "25%"]); // Gamma has no bar at all
    const shared = renderWithStrata(<BarList label="Other" items={items} max={96} />);
    expect(shared.container.querySelector<HTMLElement>("li [style]")!.style.width).toBe("50%");
  });

  it("keeps the given order for 'none', marks the highlighted row and takes its own format", () => {
    renderWithStrata(<BarList label="Order" items={items} sort="none" highlight="d" formatValue={(v) => `${v} ms`} />);
    const rows = screen.getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent("Alpha12 ms");
    expect(rows[3]).toHaveAttribute("aria-current", "true");
    expect(rows[0]).not.toHaveAttribute("aria-current");
  });

  it("refuses a negative value, since bars start at zero", () => {
    expect(() => renderWithStrata(<BarList label="x" items={[{ id: "a", label: "A", value: -1 }]} />)).toThrow(
      /start at zero/,
    );
  });
});

describe("HeatTable", () => {
  const rows = [
    { id: "m1", label: "Model 1" },
    { id: "m2", label: "Model 2" },
  ];
  const columns = [
    { id: "t1", label: "Task 1" },
    { id: "t2", label: "Task 2" },
  ];
  const data: Record<string, number | null> = { "m1:t1": 0.9, "m1:t2": 0.1, "m2:t1": 0.5, "m2:t2": null };

  it("keeps the number in each cell, tints by value, and marks a missing cell apart", () => {
    const { container } = renderWithStrata(
      <HeatTable label="Scores" rows={rows} columns={columns} value={(r, c) => data[`${r}:${c}`]} />,
    );
    const table = screen.getByRole("table", { name: /Scores/ });
    const cell = (r: string, c: string) =>
      within(within(table).getByRole("row", { name: new RegExp(r) })).getAllByRole("cell")[c === "t1" ? 0 : 1]!;
    expect(cell("Model 1", "t1")).toHaveTextContent("0.9");
    expect(cell("Model 1", "t1").style.backgroundColor).toContain("45%");
    expect(cell("Model 1", "t2").style.backgroundColor).toContain("0%");
    expect(cell("Model 2", "t2")).toHaveTextContent("no data");
    expect(container.querySelector("[data-missing]")).not.toBeNull();
  });

  it("flips the tint for 'lower' and takes a shared domain", () => {
    renderWithStrata(
      <HeatTable
        label="Errors"
        rows={rows}
        columns={columns}
        direction="lower"
        domain={[0, 1]}
        value={(r, c) => data[`${r}:${c}`]}
      />,
    );
    const cells = screen.getAllByRole("cell").filter((c) => c.style.backgroundColor);
    const strength = (c: HTMLElement) => Number(/var\(--primary\) (\d+)%/.exec(c.style.backgroundColor)![1]);
    expect(strength(cells[0]!)).toBeLessThan(8); // 0.9 is far from the good end of a "lower" scale
    expect(strength(cells[1]!)).toBeGreaterThan(38); // 0.1 is near it
  });
});
