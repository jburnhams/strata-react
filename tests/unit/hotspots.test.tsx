import { describe, expect, it, vi } from "vite-plus/test";
import * as React from "react";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Hotspots, type ChoiceState, type HotspotRegion } from "../../src";
import { renderWithStrata } from "../../src/testing";

// A picture with named regions to tap: each region a real button clipped to its shape.

const regions: HotspotRegion[] = [
  { id: "wales", label: "Wales", shape: { kind: "rect", x0: 0.1, y0: 0.4, x1: 0.3, y1: 0.7 } },
  {
    id: "england",
    label: "England",
    shape: {
      kind: "polygon",
      points: [
        [0.3, 0.3],
        [0.7, 0.3],
        [0.7, 0.9],
        [0.3, 0.9],
      ],
    },
  },
  { id: "sea", label: "Irish Sea", shape: { kind: "ellipse", x: 0.5, y: 0.15, rx: 0.15, ry: 0.1 } },
];
const marks = { wrong: "Not this one", right: "Right", answer: "This one" };

function Round({
  onChoose = () => {},
  showNames,
  initial = {},
}: {
  onChoose?: (id: string) => void;
  showNames?: boolean;
  initial?: Record<string, ChoiceState>;
}) {
  const [states, setStates] = React.useState(initial);
  return (
    <Hotspots
      label="Find Wales"
      regions={regions}
      showNames={showNames}
      marks={marks}
      state={(id) => states[id] ?? "open"}
      onChoose={(id) => {
        onChoose(id);
        setStates((s) => ({ ...s, [id]: id === "wales" ? "right" : "wrong" }));
      }}
    >
      <svg />
    </Hotspots>
  );
}

describe("Hotspots", () => {
  it("is a group named by the question, with each region a named button", () => {
    renderWithStrata(<Round />);
    expect(screen.getByRole("group", { name: "Find Wales" })).toBeInTheDocument();
    expect(screen.getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual([
      "Wales",
      "England",
      "Irish Sea",
    ]);
  });

  it("clips each button to its shape: none for a rectangle, an ellipse, a polygon", () => {
    renderWithStrata(<Round />);
    expect(screen.getByRole("button", { name: "Wales" }).style.clipPath).toBe("none");
    expect(screen.getByRole("button", { name: "Irish Sea" }).style.clipPath).toBe("ellipse(50% 50% at 50% 50%)");
    expect(screen.getByRole("button", { name: "England" }).style.clipPath).toBe(
      "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)",
    );
  });

  it("reports the region pressed, by pointer or keyboard", async () => {
    const onChoose = vi.fn();
    renderWithStrata(<Round onChoose={onChoose} />);
    await userEvent.click(screen.getByRole("button", { name: "England" }));
    expect(onChoose).toHaveBeenCalledWith("england");
    screen.getByRole("button", { name: "Irish Sea" }).focus();
    await userEvent.keyboard("{Enter}");
    expect(onChoose).toHaveBeenCalledWith("sea");
  });

  it("names a closed region with its word, and stops the round once the answer is right", async () => {
    const onChoose = vi.fn();
    renderWithStrata(<Round onChoose={onChoose} />);
    await userEvent.click(screen.getByRole("button", { name: "England" }));
    expect(screen.getByRole("button", { name: "England, not this one" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Wales" }));
    expect(screen.getByRole("button", { name: "Wales, right" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Irish Sea" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Irish Sea" }));
    expect(onChoose).toHaveBeenCalledTimes(2);
  });

  it("prints names on the map only when asked", () => {
    const hidden = renderWithStrata(<Round />);
    expect(hidden.container.textContent).toBe("");
    hidden.unmount();
    const shown = renderWithStrata(<Round showNames />);
    expect(shown.container.textContent).toContain("England");
  });

  it("shows a placed caption in its region", () => {
    const { container } = renderWithStrata(
      <Hotspots label="Label the map" regions={[{ ...regions[0]!, caption: "Wales" }]} onChoose={() => {}}>
        <svg />
      </Hotspots>,
    );
    expect(container.querySelector("[data-caption]")?.textContent).toBe("Wales");
    expect(screen.getAllByRole("button")[0]).toHaveAccessibleName(`${regions[0]!.label}, Wales`);
  });

  it("refuses regions it cannot draw", () => {
    const draw = (rs: HotspotRegion[], aspect?: number) =>
      renderWithStrata(
        <Hotspots label="x" regions={rs} aspect={aspect} onChoose={() => {}}>
          <svg />
        </Hotspots>,
      );
    expect(() => draw([regions[0]!, regions[0]!])).toThrow(RangeError);
    expect(() => draw([{ id: "a", label: "a", shape: { kind: "rect", x0: 0.5, y0: 0.5, x1: 1.5, y1: 0.9 } }])).toThrow(
      RangeError,
    );
    expect(() => draw([{ id: "a", label: "a", shape: { kind: "rect", x0: 0.5, y0: 0.5, x1: 0.5, y1: 0.9 } }])).toThrow(
      RangeError,
    );
    expect(() =>
      draw([
        {
          id: "a",
          label: "a",
          shape: {
            kind: "polygon",
            points: [
              [0, 0],
              [1, 1],
            ],
          },
        },
      ]),
    ).toThrow(RangeError);
    expect(() => draw([regions[0]!], 0)).toThrow(RangeError);
  });
});

describe("default marks", () => {
  it("says a state in a word when the app gives none, and lets it replace one", () => {
    const first = renderWithStrata(
      <Hotspots
        label="Find Wales"
        regions={regions}
        state={(id) => (id === "england" ? "wrong" : "open")}
        onChoose={() => {}}
      >
        <svg />
      </Hotspots>,
    );
    expect(screen.getByRole("button", { name: "England, not this one" })).toBeInTheDocument();
    first.unmount();
    renderWithStrata(
      <Hotspots
        label="Find Wales"
        regions={regions}
        marks={{ wrong: "Try again" }}
        state={(id) => (id === "england" ? "wrong" : "open")}
        onChoose={() => {}}
      >
        <svg />
      </Hotspots>,
    );
    expect(screen.getByRole("button", { name: "England, try again" })).toBeInTheDocument();
  });

  it("keeps the default for a mark left undefined", () => {
    renderWithStrata(
      <Hotspots
        label="Find Wales"
        regions={regions}
        marks={{ wrong: undefined }}
        state={(id) => (id === "england" ? "wrong" : "open")}
        onChoose={() => {}}
      >
        <svg />
      </Hotspots>,
    );
    expect(screen.getByRole("button", { name: "England, not this one" })).toBeInTheDocument();
  });
});
