import { describe, expect, it, vi } from "vite-plus/test";
import * as React from "react";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ArrayGrid, arrayWords } from "../../src";
import { renderWithStrata } from "../../src/testing";

// An array of dots: rows by columns, which turns on its side to show multiplication is commutative.

describe("ArrayGrid", () => {
  it("draws rows times columns dots and names the array in words", () => {
    const { container } = renderWithStrata(<ArrayGrid rows={3} columns={4} />);
    expect(container.querySelectorAll("circle")).toHaveLength(12);
    expect(screen.getByRole("img", { name: "Three rows of four, twelve in all" })).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("says one row in the singular and large numbers as numerals", () => {
    expect(arrayWords(1, 5)).toBe("One row of five, five in all");
    expect(arrayWords(5, 5)).toBe("Five rows of five, 25 in all");
    expect(arrayWords(10, 10)).toBe("Ten rows of ten, 100 in all");
  });

  it("turns on its side: the same dots, the picture's width and height swapped", () => {
    const view = (r: boolean) => {
      const { container, unmount } = renderWithStrata(<ArrayGrid rows={2} columns={5} rotated={r} />);
      const box = container.querySelector("svg")!.getAttribute("viewBox")!.split(" ").map(Number);
      const dots = container.querySelectorAll("circle").length;
      const name = container.querySelector("svg")!.getAttribute("aria-label");
      unmount();
      return { w: box[2]!, h: box[3]!, dots, name };
    };
    const flat = view(false);
    const turned = view(true);
    expect(turned.dots).toBe(flat.dots);
    expect(turned.w).toBe(flat.h);
    expect(turned.h).toBe(flat.w);
    expect(turned.name).toBe("Five rows of two, ten in all");
  });

  it("shows a named turn control only when the app handles it", async () => {
    const onRotate = vi.fn();
    renderWithStrata(<ArrayGrid rows={3} columns={4} onRotate={onRotate} />);
    await userEvent.click(screen.getByRole("button", { name: "Turn the array" }));
    expect(onRotate).toHaveBeenCalledOnce();
  });

  it("takes its own name for the control and the picture, so the total is not given away", () => {
    renderWithStrata(
      <ArrayGrid rows={3} columns={4} onRotate={() => {}} rotateLabel="Turn it" label="How many dots?" />,
    );
    expect(screen.getByRole("button", { name: "Turn it" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "How many dots?" })).toBeInTheDocument();
  });

  it("leaves a wider gap after every fifth row and column when asked", () => {
    const width = (fives: boolean) => {
      const { container, unmount } = renderWithStrata(<ArrayGrid rows={1} columns={10} fives={fives} />);
      const w = Number(container.querySelector("svg")!.getAttribute("viewBox")!.split(" ")[2]);
      unmount();
      return w;
    };
    expect(width(true)).toBeGreaterThan(width(false));
  });

  it("refuses a side it cannot draw", () => {
    expect(() => renderWithStrata(<ArrayGrid rows={0} columns={4} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<ArrayGrid rows={3} columns={11} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<ArrayGrid rows={2.5} columns={4} />)).toThrow(RangeError);
  });

  it("works as a controlled turn", async () => {
    function Turning() {
      const [rotated, setRotated] = React.useState(false);
      return <ArrayGrid rows={2} columns={3} rotated={rotated} onRotate={() => setRotated((r) => !r)} />;
    }
    renderWithStrata(<Turning />);
    await userEvent.click(screen.getByRole("button", { name: "Turn the array" }));
    expect(screen.getByRole("img", { name: "Three rows of two, six in all" })).toBeInTheDocument();
  });
});
