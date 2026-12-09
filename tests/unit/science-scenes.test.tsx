import * as React from "react";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { renderWithStrata } from "../../src/testing";
import { DotGrid, dotWords, Magnets, PlantGrowth, shadowOf, SunShadow, type Dot } from "../../src/index";

describe("SunShadow", () => {
  it("makes the shadow longer as the sun gets lower and refuses a sun below the horizon", () => {
    expect(shadowOf(45, 40)).toBeCloseTo(40);
    expect(shadowOf(20, 40)).toBeGreaterThan(shadowOf(60, 40));
    expect(() => shadowOf(0, 10)).toThrow(RangeError);
    expect(() => shadowOf(91, 10)).toThrow(RangeError);
  });
  it("shows the sun first and the shadow after the run, on the far side", () => {
    const { container, rerender } = renderWithStrata(<SunShadow elevation={20} side="left" ran={false} />);
    expect(screen.getByRole("img")).toHaveAccessibleName("A post in the sun: the sun is low on the left");
    expect(container.querySelector("[data-shadow]")).toBeNull();
    rerender(<SunShadow elevation={20} side="left" ran />);
    expect(screen.getByRole("img")).toHaveAccessibleName(/the shadow is long and falls to the right/);
    expect(container.querySelector("[data-shadow]")).not.toBeNull();
    rerender(<SunShadow elevation={80} side="right" ran />);
    expect(screen.getByRole("img")).toHaveAccessibleName(
      /sun is high on the right, the shadow is short and falls to the left/,
    );
  });
});

describe("Magnets", () => {
  const items = [
    { key: "nail", label: "Nail", attracted: true, draw: "N" },
    { key: "coin", label: "Plastic coin", attracted: false, draw: "C" },
  ];
  it("sticks the pulled things after the run", () => {
    const { container, rerender } = renderWithStrata(<Magnets items={items} ran={false} />);
    expect(screen.getByRole("img")).toHaveAccessibleName("A magnet: Nail, Plastic coin");
    expect(container.querySelector('[data-item="nail"]')).toHaveAttribute("data-at", "apart");
    rerender(<Magnets items={items} ran />);
    expect(screen.getByRole("img")).toHaveAccessibleName("A magnet: Nail sticks, Plastic coin does not stick");
    expect(container.querySelector('[data-item="nail"]')).toHaveAttribute("data-at", "stuck");
    expect(container.querySelector('[data-item="coin"]')).toHaveAttribute("data-at", "apart");
  });
  it("needs something to try", () => {
    expect(() => renderWithStrata(<Magnets items={[]} ran={false} />)).toThrow(RangeError);
  });
});

describe("PlantGrowth", () => {
  it("names what it was given and how it did", () => {
    const { container, rerender } = renderWithStrata(<PlantGrowth water={2} light={0} outcome="weak" ran={false} />);
    expect(screen.getByRole("img")).toHaveAccessibleName("A seedling with plenty of water and no light");
    expect(container.querySelectorAll("[data-water]")).toHaveLength(2);
    expect(container.querySelectorAll("[data-light]")).toHaveLength(0);
    rerender(<PlantGrowth water={2} light={0} outcome="weak" ran />);
    expect(screen.getByRole("img")).toHaveAccessibleName(/is small and weak/);
    rerender(<PlantGrowth water={2} light={2} outcome="thrives" ran />);
    expect(screen.getByRole("img")).toHaveAccessibleName(/grows tall/);
    rerender(<PlantGrowth water={0} light={0} outcome="dies" ran />);
    expect(screen.getByRole("img")).toHaveAccessibleName(/it dies/);
    expect(container.querySelector("[data-stem]")).toHaveAttribute("data-stem", "dies");
  });
});

function Dots({ onChange }: { onChange?: (p: readonly Dot[]) => void }) {
  const [pts, set] = React.useState<readonly Dot[]>([]);
  return (
    <DotGrid
      label="Copy the shape"
      columns={4}
      rows={4}
      points={pts}
      onChange={(p) => {
        set(p);
        onChange?.(p);
      }}
      target={[
        [0, 0],
        [2, 0],
        [0, 2],
      ]}
    />
  );
}

describe("DotGrid", () => {
  it("adds corners in order, joins them and takes the last back", async () => {
    const onChange = vi.fn();
    const { container } = renderWithStrata(<Dots onChange={onChange} />);
    await userEvent.click(screen.getByRole("button", { name: "Dot 1 across, 1 up, free" }));
    await userEvent.click(screen.getByRole("button", { name: "Dot 3 across, 1 up, free" }));
    expect(screen.getByRole("status")).toHaveTextContent("Two corners, not a shape yet");
    await userEvent.click(screen.getByRole("button", { name: "Dot 1 across, 3 up, free" }));
    expect(screen.getByRole("status")).toHaveTextContent("A shape with 3 corners");
    expect(container.querySelector('[data-shape="made"]')).not.toBeNull();
    expect(screen.getByRole("button", { name: "Dot 1 across, 1 up, corner 1" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Dot 1 across, 1 up, corner 1" })); // not the last: refused
    expect(onChange).toHaveBeenCalledTimes(3);
    await userEvent.click(screen.getByRole("button", { name: "Dot 1 across, 3 up, corner 3" }));
    expect(screen.getByRole("status")).toHaveTextContent("Two corners");
  });
  it("describes the target, and refuses bad sizes and corners off the grid", () => {
    renderWithStrata(<Dots />);
    expect(screen.getByRole("img")).toHaveAccessibleName(
      /Shape to copy. A shape with 3 corners: 1 across, 1 up; 3 across, 1 up; 1 across, 3 up/,
    );
    expect(dotWords([])).toBe("No corners yet");
    expect(dotWords([[0, 0]])).toBe("One corner, not a shape yet");
    expect(() => renderWithStrata(<DotGrid label="x" columns={1} rows={4} points={[]} onChange={() => {}} />)).toThrow(
      RangeError,
    );
    expect(() =>
      renderWithStrata(<DotGrid label="x" columns={4} rows={4} points={[[4, 0]]} onChange={() => {}} />),
    ).toThrow(RangeError);
  });
  it("is locked when asked", () => {
    renderWithStrata(<DotGrid label="x" columns={3} rows={3} points={[]} onChange={() => {}} locked />);
    expect(screen.getByRole("button", { name: "Dot 1 across, 1 up, free" })).toBeDisabled();
  });
});
