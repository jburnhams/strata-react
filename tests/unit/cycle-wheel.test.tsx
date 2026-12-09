import { describe, expect, it, vi } from "vite-plus/test";
import * as React from "react";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CycleWheel, slotCentre } from "../../src";
import { renderWithStrata } from "../../src/testing";

// Cards placed round a ring: two taps (pick up, put down), a fixed start if the ring has one.

const seasons = ["spring", "summer", "autumn", "winter"];
const marks = { held: "Picked up", right: "Right", wrong: "Not yet" };

function Wheel({
  onMove = () => {},
  anchor,
  initial = {},
  locked,
  state,
}: {
  onMove?: (k: string, s: number | null) => void;
  anchor?: boolean;
  initial?: Record<string, number>;
  locked?: boolean;
  state?: (s: number) => "open" | "right" | "wrong";
}) {
  const [placement, setPlacement] = React.useState<Record<string, number | undefined>>(initial);
  const pieces = anchor ? seasons.slice(1) : seasons;
  return (
    <CycleWheel
      label="Put the seasons in order"
      pieces={pieces}
      pieceKey={(s) => s}
      pieceLabel={(s) => s}
      renderPiece={(s) => s[0]}
      slots={4}
      anchor={anchor ? { label: "spring", render: "S" } : undefined}
      placement={placement}
      onMove={(k, s) => {
        onMove(k, s);
        setPlacement((m) => ({ ...m, [k]: s ?? undefined }));
      }}
      slotState={state}
      marks={marks}
      pileLabel="Seasons"
      locked={locked}
    />
  );
}

describe("slotCentre", () => {
  it("starts at the top and goes clockwise", () => {
    const top = slotCentre(0, 4);
    const right = slotCentre(1, 4);
    const bottom = slotCentre(2, 4);
    expect(top.x).toBeCloseTo(50);
    expect(top.y).toBeLessThan(50);
    expect(right.x).toBeGreaterThan(50);
    expect(right.y).toBeCloseTo(50);
    expect(bottom.y).toBeGreaterThan(50);
  });
});

describe("CycleWheel", () => {
  it("is a named section with the cards in a named pile and empty slots that do not say what belongs there", () => {
    renderWithStrata(<Wheel />);
    expect(screen.getByRole("region", { name: "Put the seasons in order" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Seasons" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Empty, slot 1 of 4" })).toBeDisabled(); // inert until a card is held
  });

  it("picks a card up and puts it in a slot with two taps, naming the slot by the card before it", async () => {
    const onMove = vi.fn();
    renderWithStrata(<Wheel onMove={onMove} />);
    await userEvent.click(screen.getByRole("button", { name: "summer" }));
    expect(screen.getByRole("button", { name: "summer, picked up" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Put summer in slot 2 of 4" }));
    expect(onMove).toHaveBeenCalledWith("summer", 1);
    expect(screen.getByRole("button", { name: "summer, slot 2 of 4. Take it back" })).toBeInTheDocument();
  });

  it("takes a placed card back to the pile", async () => {
    const onMove = vi.fn();
    renderWithStrata(<Wheel onMove={onMove} initial={{ spring: 0 }} />);
    await userEvent.click(screen.getByRole("button", { name: /^spring, .* Take it back$/ }));
    expect(onMove).toHaveBeenCalledWith("spring", null);
    expect(screen.getByRole("button", { name: "spring" })).toBeInTheDocument();
  });

  it("fixes a card in the first slot when anchored, and names the slot after it", async () => {
    const { container } = renderWithStrata(<Wheel anchor />);
    expect(container.querySelector("[data-anchor]")).not.toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "summer" }));
    expect(screen.getByRole("button", { name: "Put summer in the slot after spring" })).toBeInTheDocument();
  });

  it("marks right and wrong slots with a word, and does nothing when locked", async () => {
    renderWithStrata(
      <Wheel
        initial={{ spring: 0, summer: 1 }}
        state={(s) => (s === 0 ? "right" : s === 1 ? "wrong" : "open")}
        locked
      />,
    );
    expect(screen.getByRole("button", { name: "spring, right. Take it back" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "summer, not yet. Take it back" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "autumn" })).toBeDisabled();
  });

  it("refuses a wheel it cannot draw", () => {
    const wheel = (slots: number, initial?: Record<string, number>, anchor?: boolean) =>
      renderWithStrata(<Wheel initial={initial} anchor={anchor} />) && slots;
    expect(() =>
      renderWithStrata(
        <CycleWheel
          label="x"
          pieces={["a"]}
          pieceKey={(s) => s}
          pieceLabel={(s) => s}
          renderPiece={(s) => s}
          slots={2}
          placement={{}}
          onMove={() => {}}
          marks={marks}
          pileLabel="p"
        />,
      ),
    ).toThrow(RangeError);
    expect(() =>
      renderWithStrata(
        <CycleWheel
          label="x"
          pieces={["a", "b", "c", "d", "e"]}
          pieceKey={(s) => s}
          pieceLabel={(s) => s}
          renderPiece={(s) => s}
          slots={4}
          placement={{}}
          onMove={() => {}}
          marks={marks}
          pileLabel="p"
        />,
      ),
    ).toThrow(RangeError);
    expect(() => renderWithStrata(<Wheel initial={{ spring: 9 }} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<Wheel initial={{ spring: 0 }} anchor />)).not.toThrow();
    expect(() => renderWithStrata(<Wheel initial={{ summer: 0 }} anchor />)).toThrow(RangeError);
    expect(() => renderWithStrata(<Wheel initial={{ spring: 1, summer: 1 }} />)).toThrow(RangeError);
    void wheel;
  });
});

describe("review fixes", () => {
  it("sends the occupant back before placing a held card in a full slot", async () => {
    const onMove = vi.fn();
    renderWithStrata(<Wheel onMove={onMove} initial={{ spring: 0 }} />);
    await userEvent.click(screen.getByRole("button", { name: "summer" }));
    await userEvent.click(screen.getByRole("button", { name: "spring, slot 1 of 4. Take it back" }));
    expect(onMove.mock.calls).toEqual([
      ["spring", null],
      ["summer", 0],
    ]);
    expect(screen.getByRole("button", { name: "summer, slot 1 of 4. Take it back" })).toBeInTheDocument();
  });

  it("lets go of a held card the app has removed", async () => {
    const view = renderWithStrata(
      <CycleWheel
        label="w"
        pieces={["a", "b"]}
        pieceKey={(s) => s}
        pieceLabel={(s) => s.toUpperCase()}
        renderPiece={(s) => s}
        slots={3}
        placement={{}}
        onMove={() => {}}
        marks={marks}
        pileLabel="Pile"
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "A" }));
    view.rerender(
      <CycleWheel
        label="w"
        pieces={["b"]}
        pieceKey={(s) => s}
        pieceLabel={(s) => s.toUpperCase()}
        renderPiece={(s) => s}
        slots={3}
        placement={{}}
        onMove={() => {}}
        marks={marks}
        pileLabel="Pile"
      />,
    );
    expect(screen.getByRole("button", { name: "Empty, slot 1 of 3" })).toBeDisabled();
  });
});

describe("numeric keys", () => {
  it("treats a card at 0 as placed", () => {
    renderWithStrata(
      <CycleWheel
        label="w"
        pieces={[0, 1]}
        pieceKey={String}
        pieceLabel={(n) => `card ${n}`}
        renderPiece={(n) => `#${n}`}
        slots={3}
        placement={{ "0": 0 }}
        onMove={() => {}}
        marks={marks}
        pileLabel="Pile"
      />,
    );
    expect(screen.getByRole("button", { name: "card 0, slot 1 of 3. Take it back" })).toBeInTheDocument();
  });
});

describe("visible state words", () => {
  it("prints the state under a checked slot and under a held card, not only in the name", async () => {
    const { container } = renderWithStrata(
      <Wheel initial={{ spring: 0, summer: 1 }} state={(s) => (s === 0 ? "right" : s === 1 ? "wrong" : "open")} />,
    );
    expect([...container.querySelectorAll("[data-state-word]")].map((e) => e.textContent)).toEqual([
      "Right",
      "Not yet",
    ]);
    await userEvent.click(screen.getByRole("button", { name: "autumn" }));
    expect(container.querySelectorAll("[data-state-word]")).toHaveLength(3);
  });
});
