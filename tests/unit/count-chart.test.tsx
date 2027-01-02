import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { BlockDiagram, CountTable, countChartWords } from "../../src";

const PETS = [
  { label: "Cats", value: 3 },
  { label: "Dogs", value: 5 },
];

describe("BlockDiagram", () => {
  it("draws a block for each thing, on one base line", () => {
    const { container } = render(<BlockDiagram rows={PETS} />);
    const column = (name: string) => [...container.querySelectorAll(`[data-column="${name}"] rect`)];
    expect(column("Cats")).toHaveLength(3);
    expect(column("Dogs")).toHaveLength(5);
    expect(column("Cats")[0].getAttribute("y")).toBe(column("Dogs")[0].getAttribute("y"));
    expect(screen.getByRole("img", { name: "Cats, three; Dogs, five" })).toBeInTheDocument();
  });

  it("numbers the side from nought to the tallest, or not at all", () => {
    const { container, rerender } = render(<BlockDiagram rows={PETS} label="Pets" />);
    const axis = () => [...container.querySelectorAll("[data-axis]")].map((t) => t.textContent);
    expect(axis()).toEqual(["0", "1", "2", "3", "4", "5"]);
    rerender(<BlockDiagram rows={PETS} label="Pets" axis={false} />);
    expect(axis()).toEqual([]);
    expect(screen.getByRole("img", { name: "Pets" })).toBeInTheDocument();
  });

  it("keeps a long name inside its own column", () => {
    render(<BlockDiagram rows={[{ label: "Guinea pigs", value: 0 }]} />);
    expect(screen.getByText("Guinea pigs")).toHaveAttribute("textLength");
    render(<BlockDiagram rows={[{ label: "WWWWWWW", value: 0 }]} />);
    expect(screen.getByText("WWWWWWW")).toHaveAttribute("textLength");
    render(<BlockDiagram rows={[{ label: "Dogs", value: 0 }]} />);
    expect(screen.getByText("Dogs")).not.toHaveAttribute("textLength");
  });

  it("refuses a chart it cannot draw", () => {
    expect(() => render(<BlockDiagram rows={[]} />)).toThrow(/one to 6/);
    expect(() => render(<BlockDiagram rows={[{ label: "Cats", value: 1.5 }]} />)).toThrow(/whole number/);
    expect(() => render(<BlockDiagram rows={[{ label: "Cats", value: 13 }]} />)).toThrow(/at most 12/);
    expect(() => render(<CountTable headings={["Pet", "How many"]} rows={[PETS[0], PETS[0]]} />)).toThrow(/twice/);
  });
});

describe("CountTable", () => {
  it("puts each count beside its name", () => {
    render(<CountTable headings={["Pet", "How many"]} rows={PETS} />);
    expect(screen.getByRole("table", { name: "Pet, How many" })).toBeInTheDocument();
    expect(screen.getByRole("row", { name: "Dogs 5" })).toBeInTheDocument();
    expect(screen.getByRole("rowheader", { name: "Cats" })).toBeInTheDocument();
  });

  it("says a count over twenty in figures", () => {
    expect(countChartWords([{ label: "Cars", value: 34 }])).toBe("Cars, 34");
    expect(countChartWords([{ label: "Cars", value: 1000 }])).toBe("Cars, 1,000");
    render(<CountTable headings={["Thing", "How many"]} rows={[{ label: "Cars", value: 1000 }]} />);
    expect(screen.getByRole("row", { name: "Cars 1,000" })).toBeInTheDocument();
    render(<CountTable headings={["Thing", "How many"]} rows={[{ label: "Vans", value: -0 }]} />);
    expect(screen.getByRole("row", { name: "Vans 0" })).toBeInTheDocument();
  });
});
