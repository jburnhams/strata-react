import { describe, expect, it } from "vite-plus/test";
import * as React from "react";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StampGrid, stampCell, type StampCells } from "../../src";
import { renderWithStrata } from "../../src/testing";

// A grid you stamp onto: patterns, a mirror line, and a target to copy.

const stamps = [
  { id: "star", label: "star", render: <b>S</b> },
  { id: "moon", label: "moon", render: <b>M</b> },
];
const empty = (rows: number, columns: number): StampCells =>
  Array.from({ length: rows }, () => Array<string | null>(columns).fill(null));

function Stamping({
  start = empty(2, 3),
  mirror,
  target,
  locked,
}: {
  start?: StampCells;
  mirror?: "vertical" | "horizontal";
  target?: StampCells;
  locked?: boolean;
}) {
  const [cells, setCells] = React.useState(start);
  return (
    <StampGrid
      label="Your pattern"
      cells={cells}
      onChange={setCells}
      stamps={stamps}
      mirror={mirror}
      target={target}
      locked={locked}
    />
  );
}

describe("stampCell", () => {
  it("stamps, clears a cell that already holds the stamp, and reflects in the mirror", () => {
    const one = stampCell(empty(2, 3), 0, 0, "star");
    expect(one[0]).toEqual(["star", null, null]);
    expect(stampCell(one, 0, 0, "star")[0]).toEqual([null, null, null]);
    expect(stampCell(one, 0, 0, "moon")[0]).toEqual(["moon", null, null]);
    expect(stampCell(empty(2, 3), 0, 0, "star", "vertical")[0]).toEqual(["star", null, "star"]);
    expect(stampCell(empty(2, 3), 0, 1, "star", "horizontal").map((r) => r[1])).toEqual(["star", "star"]);
    expect(stampCell(one, 0, 0, null)[0]).toEqual([null, null, null]);
    expect(one).not.toBe(stampCell(one, 1, 1, "moon")); // never changes its input
    expect(one[1]).toEqual([null, null, null]);
  });

  it("refuses a cell outside the grid", () => {
    expect(() => stampCell(empty(2, 3), 2, 0, "star")).toThrow(RangeError);
    expect(() => stampCell(empty(2, 3), 0, -1, "star")).toThrow(RangeError);
  });
});

describe("StampGrid", () => {
  it("names each cell by place and stamp, and stamps the chosen stamp when pressed", async () => {
    renderWithStrata(<Stamping />);
    await userEvent.click(screen.getByRole("row", { name: "Row 1, column 2, empty" }));
    expect(screen.getByRole("row", { name: "Row 1, column 2, star" })).toBeInTheDocument();
  });

  it("stamps a different stamp once chosen, and rubs out", async () => {
    renderWithStrata(<Stamping />);
    await userEvent.click(screen.getByRole("radio", { name: "moon" }));
    await userEvent.click(screen.getByRole("row", { name: "Row 2, column 1, empty" }));
    expect(screen.getByRole("row", { name: "Row 2, column 1, moon" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("radio", { name: "Rub out" }));
    await userEvent.click(screen.getByRole("row", { name: "Row 2, column 1, moon" }));
    expect(screen.getByRole("row", { name: "Row 2, column 1, empty" })).toBeInTheDocument();
  });

  it("reflects a stamp in the mirror and draws the line", async () => {
    const { container } = renderWithStrata(<Stamping mirror="vertical" />);
    expect(container.querySelector('[data-mirror="vertical"]')).not.toBeNull();
    await userEvent.click(screen.getByRole("row", { name: "Row 1, column 1, empty" }));
    expect(screen.getByRole("row", { name: "Row 1, column 3, star" })).toBeInTheDocument();
  });

  it("shows a target beside the grid, named row by row, that cannot be stamped", () => {
    const target: StampCells = [
      ["star", null, "moon"],
      [null, null, null],
    ];
    const { container } = renderWithStrata(<Stamping target={target} />);
    expect(
      screen.getByRole("img", { name: "To copy. Row 1: star, empty, moon. Row 2: empty, empty, empty" }),
    ).toBeInTheDocument();
    expect(container.querySelectorAll("[data-target] > span")).toHaveLength(6);
  });

  it("stamps nothing when the round is locked", async () => {
    renderWithStrata(<Stamping locked />);
    await userEvent.click(screen.getByRole("row", { name: "Row 1, column 1, empty" }));
    expect(screen.getByRole("row", { name: "Row 1, column 1, empty" })).toBeInTheDocument();
  });

  it("refuses a ragged grid or a target of another size", () => {
    expect(() => renderWithStrata(<Stamping start={[["star"], []]} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<Stamping start={[]} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<Stamping target={empty(3, 3)} />)).toThrow(RangeError);
  });
});
