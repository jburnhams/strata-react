import { describe, expect, it } from "vite-plus/test";
import { screen } from "@testing-library/react";
import { PictureGroup, PictureRow, PictureRows, groupBox, groupCells } from "../../src";
import { renderWithStrata } from "../../src/testing";

// Groups of pictures as a tile and as a row (Flashtap's More or fewer, Same number and What comes next rounds).

describe("groupCells", () => {
  it("packs a bunched group into near-square rows, the short row centred, and centres the block in its box", () => {
    expect(groupCells(0)).toEqual([]);
    expect(groupCells(1)).toEqual([{ x: 0, y: 0 }]);
    expect(groupCells(5)).toEqual([
      { x: 0, y: 0.5 },
      { x: 1, y: 0.5 },
      { x: 2, y: 0.5 },
      { x: 0.5, y: 1.5 },
      { x: 1.5, y: 1.5 },
    ]);
    expect(groupCells(1, "bunched", 3)).toEqual([{ x: 1, y: 1 }]);
  });

  it("spreads a group with room between the things and a half-step shift on every other row", () => {
    const cells = groupCells(4, "spread");
    const xs = cells.map((c) => c.x);
    expect(new Set(cells.map((c) => `${c.x},${c.y}`)).size).toBe(4);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThanOrEqual(2);
    expect(cells[2]!.x).not.toBe(cells[0]!.x);
  });

  it("gives one box for a set of groups, so the biggest and the smallest share a scale", () => {
    expect(groupBox([3, 7, 5])).toBe(3);
    expect(groupBox([3, 7, 5], "spread")).toBe(6);
    expect(groupBox([])).toBe(1);
    for (const n of [1, 2, 3, 7, 12, 30]) expect(groupCells(n, "bunched", groupBox([n])).length).toBe(n);
    for (const n of [1, 2, 3, 7, 12, 30]) {
      const box = groupBox([n], "spread");
      for (const c of groupCells(n, "spread", box)) {
        expect(c.x).toBeGreaterThanOrEqual(0);
        expect(c.x + 1).toBeLessThanOrEqual(box + 1e-9);
        expect(c.y + 1).toBeLessThanOrEqual(box + 1e-9);
      }
    }
  });

  it("refuses a group it cannot draw, or a box too small for it", () => {
    expect(() => groupCells(31)).toThrow(RangeError);
    expect(() => groupCells(-1)).toThrow(RangeError);
    expect(() => groupCells(1.5)).toThrow(RangeError);
    expect(() => groupCells(9, "bunched", 2)).toThrow(RangeError);
  });
});

describe("PictureGroup", () => {
  it("draws each thing and names the group by its count in words", () => {
    const { container } = renderWithStrata(<PictureGroup count={5} renderThing={() => "🐄"} />);
    expect(screen.getByRole("img", { name: "Five pictures" })).toBeInTheDocument();
    expect(container.querySelectorAll("span[aria-hidden]")).toHaveLength(5);
  });

  it("names a single picture, none, and a label that does not give the count away", () => {
    renderWithStrata(<PictureGroup count={1} renderThing={() => "x"} />);
    renderWithStrata(<PictureGroup count={0} renderThing={() => "x"} />);
    renderWithStrata(<PictureGroup count={4} renderThing={() => "x"} label="Group A" />);
    expect(screen.getByRole("img", { name: "One picture" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "No pictures" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Group A" })).toBeInTheDocument();
  });

  it("gives groups that share a box things of the same size", () => {
    const sizes = [2, 6].map((count) => {
      const { container, unmount } = renderWithStrata(<PictureGroup count={count} box={3} renderThing={() => "x"} />);
      const width = container.querySelector<HTMLElement>("span[aria-hidden]")!.style.width;
      unmount();
      return width;
    });
    expect(sizes[0]).toBe(sizes[1]);
  });
});

describe("PictureRow", () => {
  it("draws a row and names it, with gaps only between things", () => {
    const { container } = renderWithStrata(<PictureRow count={5} gaps={[3, 5]} renderThing={() => "x"} />);
    expect(screen.getByRole("img", { name: "Row of five pictures" })).toBeInTheDocument();
    expect(container.querySelectorAll("[data-gap]")).toHaveLength(1);
  });

  it("leaves a dashed question box for a pattern's missing picture, and says so without saying what goes there", () => {
    const { container } = renderWithStrata(<PictureRow count={5} slot={4} renderThing={(i) => (i % 2 ? "b" : "a")} />);
    expect(container.querySelector("[data-slot]")?.textContent).toBe("?");
    expect(
      screen.getByRole("img", { name: "Row of five pictures, one of them a missing picture" }),
    ).toBeInTheDocument();
  });

  it("refuses a slot outside the row or a row too long", () => {
    expect(() => renderWithStrata(<PictureRow count={3} slot={3} renderThing={() => "x"} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<PictureRow count={31} renderThing={() => "x"} />)).toThrow(RangeError);
  });
});

describe("PictureRows", () => {
  it("lines rows up, one above the other, each named", () => {
    renderWithStrata(
      <PictureRows
        label="Are there more hats or more children?"
        rows={[
          { count: 3, renderThing: () => "h", label: "Hats" },
          { count: 5, renderThing: () => "c", label: "Children" },
        ]}
      />,
    );
    expect(screen.getByRole("group", { name: "Are there more hats or more children?" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Hats" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Children" })).toBeInTheDocument();
  });

  it("has a default name", () => {
    renderWithStrata(<PictureRows rows={[{ count: 1, renderThing: () => "x" }]} />);
    expect(screen.getByRole("group", { name: "Rows of pictures" })).toBeInTheDocument();
  });
});
