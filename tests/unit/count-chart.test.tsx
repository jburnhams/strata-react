import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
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

  it("draws each thing's picture under its column, and says its name under a mouse or a finger", () => {
    const onHear = vi.fn();
    const rows = [
      { label: "Cats", value: 3, picture: "noto:cat" },
      { label: "Dogs", value: 0, picture: "noto:dog" },
    ];
    const { container, rerender } = render(<BlockDiagram rows={rows} onHear={onHear} />);
    const dogs = container.querySelector('[data-column="Dogs"]')!;
    expect(dogs.querySelector("foreignObject")).not.toBeNull();
    fireEvent.pointerEnter(dogs, { pointerType: "mouse" });
    expect(onHear.mock.calls).toEqual([["Dogs"]]);
    fireEvent.pointerUp(dogs, { pointerType: "mouse" });
    fireEvent.pointerEnter(dogs, { pointerType: "touch" });
    fireEvent.pointerDown(dogs, { pointerType: "touch" });
    fireEvent.pointerCancel(dogs, { pointerType: "touch" }); // it was a scroll
    expect(onHear).toHaveBeenCalledTimes(1);
    const at = { pointerType: "touch", pointerId: 7, clientX: 20, clientY: 20 };
    fireEvent.pointerDown(dogs, at);
    fireEvent.pointerUp(dogs, { ...at, clientX: 60 }); // dragged away
    fireEvent.pointerUp(dogs, { ...at, pointerId: 8 }); // another finger, which came down elsewhere
    expect(onHear).toHaveBeenCalledTimes(1);
    fireEvent.pointerDown(dogs, at);
    fireEvent.pointerUp(dogs, { ...at, clientX: 24 });
    expect(onHear).toHaveBeenCalledTimes(2);
    rerender(<CountTable headings={["Pet", "How many"]} rows={rows} onHear={onHear} />);
    fireEvent.pointerEnter(screen.getByRole("row", { name: "Cats 3" }), { pointerType: "mouse" });
    expect(onHear).toHaveBeenLastCalledWith("Cats");
    expect(container.querySelectorAll("th[scope=row] > :first-child")).toHaveLength(2);
  });

  it("draws the app's own picture where it has one", () => {
    const rows = [
      { label: "Cats", value: 1, picture: "art:cat" },
      { label: "Dogs", value: 1, picture: "noto:dog" },
    ];
    const art = (id: string) => (id === "art:cat" ? "/mine/cat.svg" : undefined);
    const { container } = render(<BlockDiagram rows={rows} art={art} />);
    const sources = [...container.querySelectorAll("img")].map((img) => img.getAttribute("src"));
    expect(sources[0]).toBe("/mine/cat.svg");
    expect(sources[1]).toContain("noto/dog.svg");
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
