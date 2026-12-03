import { describe, expect, it } from "vite-plus/test";
import { fireEvent, screen, within } from "@testing-library/react";
import { Radar } from "../../src";
import { renderWithStrata } from "../../src/testing";

// Radar (issue #465): shares on shared axes, straight polygons, a dash per series, a read-out and a table.

const axes = [
  { id: "speed", label: "Speed" },
  { id: "cost", label: "Cost" },
  { id: "quality", label: "Quality" },
  { id: "safety", label: "Safety" },
];
const series = [
  { id: "a", label: "Model A", values: { speed: 0.9, cost: 0.4, quality: 0.75, safety: 0.6 } },
  { id: "b", label: "Model B", values: { speed: 0.5, cost: 0.8, quality: 0.55, safety: 0.95 } },
];

describe("Radar", () => {
  it("draws straight polygons, one per series, each with its own dash", () => {
    const { container } = renderWithStrata(<Radar label="Profiles" axes={axes} series={series} />);
    const lines = [
      ...container.querySelectorAll<SVGPolygonElement>(
        "[data-series] polygon[stroke-dasharray], [data-series] polygon[fill=none]",
      ),
    ];
    expect(lines).toHaveLength(2);
    expect(lines[0]!.getAttribute("stroke-dasharray")).toBeNull(); // the first is solid
    expect(lines[1]!.getAttribute("stroke-dasharray")).toBe("7 4");
    expect(container.querySelector("svg[role=group] path")).toBeNull(); // no curves
  });

  it("has the numbers as a table beside it", () => {
    renderWithStrata(<Radar label="Profiles" axes={axes} series={series} />);
    const table = screen.getByRole("grid", { name: "Profiles: shares by axis" });
    const row = within(table).getByRole("row", { name: /Speed/ });
    expect(within(row).getByText("90%")).toBeInTheDocument();
    expect(within(row).getByText("50%")).toBeInTheDocument();
  });

  it("keeps a hidden table read-only: no grid, nothing to focus or sort", () => {
    renderWithStrata(<Radar label="Profiles" axes={axes} series={series} table="hidden" />);
    expect(screen.queryByRole("grid")).not.toBeInTheDocument();
    const table = screen.getByRole("table", { name: "Profiles: shares by axis" });
    expect(within(table).getByRole("row", { name: /Speed/ })).toHaveTextContent("90%");
    expect(within(table).queryAllByRole("button")).toHaveLength(0);
  });

  it("reads an axis out on focus and names it for a screen reader", () => {
    renderWithStrata(<Radar label="Profiles" axes={axes} series={series} />);
    const axis = screen.getByRole("img", { name: "Cost: Model A 40%, Model B 80%" });
    fireEvent.focus(axis);
    expect(screen.getByText(/Model A 40% · Model B 80%/)).toBeInTheDocument();
    fireEvent.blur(axis);
    expect(screen.getByText(/Hover or focus an axis/)).toBeInTheDocument();
  });

  it("refuses shares outside 0..1, a missing axis and fewer than three axes", () => {
    const bad = [{ id: "a", label: "A", values: { speed: 1.2, cost: 0, quality: 0, safety: 0 } }];
    expect(() => renderWithStrata(<Radar label="x" axes={axes} series={bad} />)).toThrow(/0 to 1/);
    expect(() =>
      renderWithStrata(<Radar label="x" axes={axes} series={[{ id: "a", label: "A", values: {} }]} />),
    ).toThrow(/0 to 1/);
    expect(() => renderWithStrata(<Radar label="x" axes={axes.slice(0, 2)} series={[]} />)).toThrow(/three axes/);
  });
});
