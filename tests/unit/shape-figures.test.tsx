import { describe, expect, it } from "vite-plus/test";
import * as React from "react";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FoldMirror, ShapeFigure, foldMatches, foldMisses, type StampCells } from "../../src";
import { renderWithStrata } from "../../src/testing";

// A shape folded on its line of symmetry, and a figure made of smaller shapes.

const stamps = [
  { id: "a", label: "a", render: <b>A</b> },
  { id: "b", label: "b", render: <b>B</b> },
];
const symmetric: StampCells = [
  ["a", "b", "b", "a"],
  [null, "a", "a", null],
];
const lopsided: StampCells = [
  ["a", "b", "a", "a"],
  [null, "a", "a", null],
];

describe("foldMatches", () => {
  it("is true when each side is the other's reflection, and says which cells miss when not", () => {
    expect(foldMatches(symmetric, "vertical")).toBe(true);
    expect(foldMatches(lopsided, "vertical")).toBe(false);
    expect(foldMisses(lopsided, "vertical")).toEqual([[0, 1]]);
    expect(
      foldMatches(
        [
          ["a", "b"],
          ["a", "b"],
        ],
        "horizontal",
      ),
    ).toBe(true);
    expect(
      foldMatches(
        [
          ["a", "b"],
          ["a", "b"],
        ],
        "vertical",
      ),
    ).toBe(false);
    expect(
      foldMatches(
        [
          ["a", "a"],
          ["b", "b"],
        ],
        "horizontal",
      ),
    ).toBe(false);
    expect(
      foldMatches(
        [
          ["a", "a"],
          ["b", "b"],
          ["a", "a"],
        ],
        "horizontal",
      ),
    ).toBe(true);
  });

  it("refuses a shape with no cells or ragged rows", () => {
    expect(() => foldMatches([], "vertical")).toThrow(RangeError);
    expect(() => foldMatches([["a"], []], "vertical")).toThrow(RangeError);
  });
});

describe("FoldMirror", () => {
  it("shows the whole shape with its line, named without saying whether it matches", () => {
    const { container } = renderWithStrata(<FoldMirror cells={lopsided} stamps={stamps} axis="vertical" />);
    expect(screen.getByRole("img", { name: "A shape with a line down the middle" })).toBeInTheDocument();
    expect(container.querySelector("[data-line]")).not.toBeNull();
    expect(container.querySelectorAll("[data-miss]")).toHaveLength(0);
  });

  it("folded shows one half with each cell's landing stamp, and marks the cells that differ", () => {
    const { container } = renderWithStrata(<FoldMirror cells={lopsided} stamps={stamps} axis="vertical" folded />);
    expect(container.querySelectorAll("[data-landed]")).toHaveLength(4);
    expect(container.querySelectorAll("[data-miss]")).toHaveLength(1);
    expect(container.querySelector("[data-line]")).toBeNull();
    const ok = renderWithStrata(<FoldMirror cells={symmetric} stamps={stamps} axis="vertical" folded />);
    expect(ok.container.querySelectorAll("[data-miss]")).toHaveLength(0);
  });

  it("folds a horizontal line to the top half", () => {
    const { container } = renderWithStrata(
      <FoldMirror
        cells={[
          ["a", "a"],
          ["b", "b"],
        ]}
        stamps={stamps}
        axis="horizontal"
        folded
      />,
    );
    expect(container.querySelectorAll("[data-landed]")).toHaveLength(2);
    expect(container.querySelectorAll("[data-miss]")).toHaveLength(2);
    expect(screen.getByRole("img", { name: "A shape with a line across" })).toBeInTheDocument();
  });

  it("gives a Fold toggle only when the app handles it", async () => {
    function Folding() {
      const [folded, setFolded] = React.useState(false);
      return <FoldMirror cells={symmetric} stamps={stamps} axis="vertical" folded={folded} onFold={setFolded} />;
    }
    const { container } = renderWithStrata(<Folding />);
    await userEvent.click(screen.getByRole("button", { name: "Fold" }));
    expect(container.querySelector("[data-landed]")).not.toBeNull();
    const plain = renderWithStrata(<FoldMirror cells={symmetric} stamps={stamps} axis="vertical" label="Fold it" />);
    expect(plain.container.querySelector("button")).toBeNull();
  });
});

describe("ShapeFigure", () => {
  const pieces = [
    { shape: "rect", x: 0, y: 0, w: 2, h: 2 },
    { shape: "triangle", x: 2, y: 0, w: 2, h: 2, corner: "bl" },
    { shape: "triangle", x: 0, y: 2, w: 1, h: 1, corner: "tr" },
    { shape: "triangle", x: 1, y: 2, w: 1, h: 1, corner: "tl" },
    { shape: "triangle", x: 2, y: 2, w: 1, h: 1, corner: "br" },
  ] as const;

  it("draws each piece and names the figure by how many there are", () => {
    const { container } = renderWithStrata(<ShapeFigure pieces={pieces} />);
    expect(container.querySelectorAll("polygon")).toHaveLength(5);
    expect(screen.getByRole("img", { name: "A figure made of 5 pieces" })).toBeInTheDocument();
  });

  it("merges the pieces into one silhouette when asked, with no tone per piece", () => {
    const { container } = renderWithStrata(<ShapeFigure pieces={pieces} look="merged" label="Find the triangles" />);
    expect(container.querySelector("polygon")?.getAttribute("class")).not.toContain("stroke-foreground");
    expect(screen.getByRole("img", { name: "Find the triangles" })).toBeInTheDocument();
  });

  it("names one piece in the singular and refuses pieces it cannot place", () => {
    renderWithStrata(<ShapeFigure pieces={[{ shape: "rect", x: 0, y: 0, w: 1, h: 1 }]} />);
    expect(screen.getByRole("img", { name: "A figure made of 1 piece" })).toBeInTheDocument();
    expect(() => renderWithStrata(<ShapeFigure pieces={[]} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<ShapeFigure pieces={[{ shape: "rect", x: -1, y: 0, w: 1, h: 1 }]} />)).toThrow(
      RangeError,
    );
    expect(() => renderWithStrata(<ShapeFigure pieces={[{ shape: "rect", x: 0, y: 0, w: 0, h: 1 }]} />)).toThrow(
      RangeError,
    );
  });
});

describe("a fold needs two sides", () => {
  it("refuses one row for a line across and one column for a line down the middle", () => {
    expect(() => foldMatches([["a", "b"]], "horizontal")).toThrow(RangeError);
    expect(() => foldMatches([["a"], ["b"]], "vertical")).toThrow(RangeError);
    expect(foldMatches([["a", "a"]], "vertical")).toBe(true);
  });
});
