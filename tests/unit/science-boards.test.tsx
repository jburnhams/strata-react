import { describe, expect, it } from "vite-plus/test";
import * as React from "react";
import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  BranchingKey,
  CircuitBench,
  emptyKey,
  FoodWeb,
  ParticleBox,
  ParticleChange,
  ParticleModel,
  particlePositions,
  type CircuitPart,
  type CircuitWire,
  type FoodArrow,
  type KeyNode,
  type ParticleSetting,
  type ParticleSettings,
} from "../../src";
import { renderWithStrata } from "../../src/testing";

const parts: CircuitPart[] = [
  { id: "c", kind: "cell", label: "Cell", x: 0.5, y: 0.2 },
  { id: "l", kind: "lamp", label: "Lamp", x: 0.75, y: 0.7 },
  { id: "s", kind: "switch", label: "Switch", x: 0.25, y: 0.7 },
];
const out = () => JSON.parse(screen.getByTestId("value").textContent!);
const Out = ({ v }: { v: unknown }) => <pre data-testid="value">{JSON.stringify(v)}</pre>;

function Bench({ lit, short, fixed }: { lit?: string[]; short?: boolean; fixed?: CircuitWire[] }) {
  const [wires, setWires] = React.useState<CircuitWire[]>([]);
  const [closed, setClosed] = React.useState<string[]>([]);
  return (
    <>
      <CircuitBench
        label="Light the lamp"
        parts={parts}
        wires={wires}
        fixed={fixed}
        onWiresChange={setWires}
        closed={closed}
        onToggle={(id) => setClosed((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]))}
        lit={lit}
        short={short}
      />
      <Out v={{ wires, closed }} />
    </>
  );
}

describe("CircuitBench", () => {
  it("wires two ends by two taps, names the wire and takes it off again", async () => {
    const user = userEvent.setup();
    renderWithStrata(<Bench />);
    await user.click(screen.getByRole("button", { name: "Cell, plus end" }));
    await user.click(screen.getByRole("button", { name: "wire from Cell, plus end to Lamp, left end" }));
    expect(out().wires).toEqual([["c.a", "l.a"]]);
    await user.click(screen.getByRole("button", { name: "Remove: wire from Cell, plus end to Lamp, left end" }));
    expect(out().wires).toEqual([]);
  });

  it("wires by dragging from one end to another", () => {
    renderWithStrata(<Bench />);
    const node = (id: string) => document.querySelector(`[data-node="${id}"]`) as HTMLElement;
    const box = (x: number) => () => ({ left: x, right: x + 40, top: 0, bottom: 40, width: 40, height: 40 }) as DOMRect;
    for (const n of document.querySelectorAll<HTMLElement>("[data-node]")) n.getBoundingClientRect = box(-500);
    node("c.a").getBoundingClientRect = box(0);
    node("s.a").getBoundingClientRect = box(200);
    fireEvent.pointerDown(node("c.a"), { button: 0, isPrimary: true, pointerId: 1, clientX: 20, clientY: 20 });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 220, clientY: 20 });
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 220, clientY: 20 });
    expect(out().wires).toEqual([["c.a", "s.a"]]);
  });

  it("switches in words, shows light only when told, and says a short", async () => {
    const user = userEvent.setup();
    const { rerender } = renderWithStrata(<Bench />);
    await user.click(screen.getByRole("button", { name: "Switch: off" }));
    expect(out().closed).toEqual(["s"]);
    expect(screen.getByRole("button", { name: "Switch: on" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByText(/lit/)).not.toBeInTheDocument();
    rerender(<Bench lit={["l"]} />);
    expect(screen.getByRole("status")).toHaveTextContent("Lamp lit");
    expect(document.querySelector("[data-rays]")).toBeInTheDocument();
    rerender(<Bench lit={["l"]} short />);
    expect(screen.getByRole("status")).toHaveTextContent("Short circuit: no lamp is lit");
  });

  it("keeps fixed leads on", () => {
    renderWithStrata(<Bench fixed={[["c.a", "l.a"]]} />);
    expect(screen.queryByRole("button", { name: /Remove/ })).not.toBeInTheDocument();
  });
});

const living = [
  { id: "grass", label: "Grass" },
  { id: "rabbit", label: "Rabbit" },
  { id: "fox", label: "Fox" },
];
function Web({ locked, wrong }: { locked?: boolean; wrong?: FoodArrow[] }) {
  const [arrows, setArrows] = React.useState<FoodArrow[]>([]);
  return (
    <>
      <FoodWeb
        label="Who eats what?"
        organisms={living}
        arrows={arrows}
        onArrowsChange={setArrows}
        fixed={[["rabbit", "fox"]]}
        wrong={wrong}
        locked={locked}
        changed={{ id: "grass", change: "fewer" }}
        effects={{ rabbit: "fewer", fox: "competing" }}
      />
      <Out v={arrows} />
    </>
  );
}

describe("FoodWeb", () => {
  it("draws an arrow from food to eater and says what a change does", async () => {
    const user = userEvent.setup();
    renderWithStrata(<Web />);
    expect(screen.getByRole("button", { name: "Fox, could go either way" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Grass, fewer of these" }));
    await user.click(screen.getByRole("button", { name: "Grass is eaten by Rabbit" }));
    expect(out()).toEqual([["grass", "rabbit"]]);
    expect(document.querySelectorAll("[data-arrow]")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Remove: Grass is eaten by Rabbit" })).toBeInTheDocument();
  });

  it("keeps a comma in a name", () => {
    renderWithStrata(
      <FoodWeb
        label="Web"
        organisms={[
          { id: "o", label: "Owl, barn" },
          { id: "m", label: "Mouse" },
        ]}
        arrows={[["m", "o"]]}
        onArrowsChange={() => undefined}
        effects={{ o: "more" }}
      />,
    );
    expect(screen.getByRole("button", { name: "Remove: Mouse is eaten by Owl, barn" })).toBeInTheDocument();
  });

  it("says every arrow, locked or wrong, and parts two going opposite ways", () => {
    const { rerender } = renderWithStrata(<Web locked wrong={[["rabbit", "fox"]]} />);
    expect(screen.getByRole("list", { name: "Joins" })).toHaveTextContent("Rabbit is eaten by Fox, not right");
    rerender(
      <FoodWeb
        label="Web"
        organisms={living}
        arrows={[
          ["grass", "fox"],
          ["fox", "grass"],
        ]}
        onArrowsChange={() => undefined}
      />,
    );
    const spot = (name: string) => screen.getByRole("button", { name }).getAttribute("style");
    expect(spot("Remove: Grass is eaten by Fox")).not.toBe(spot("Remove: Fox is eaten by Grass"));
  });

  it("marks wrong arrows and locks", () => {
    renderWithStrata(<Web locked wrong={[["rabbit", "fox"]]} />);
    expect(document.querySelector('[data-link="rabbit fox"]')).toHaveAttribute("data-wrong", "true");
    expect(screen.getByRole("button", { name: "Rabbit, fewer" })).toBeDisabled();
  });
});

function Key({ follow }: { follow?: { specimen: string; path: boolean[] } }) {
  const [key, setKey] = React.useState<KeyNode>(emptyKey);
  return (
    <>
      <BranchingKey
        label="Sort them"
        features={[{ id: "wings", question: "Has it got wings?" }]}
        names={[
          { id: "bee", label: "Bee" },
          { id: "ant", label: "Ant" },
        ]}
        specimens={[{ id: "1", label: "Card one" }]}
        value={key}
        onChange={setKey}
        follow={follow}
      />
      <Out v={key} />
    </>
  );
}

describe("BranchingKey", () => {
  it("shows a name it does not know as it is, when read only", () => {
    renderWithStrata(<BranchingKey label="Key" features={[]} names={[]} specimens={[]} value={{ name: "newt" }} />);
    expect(screen.getByText("newt")).toBeInTheDocument();
  });

  it("builds a question with two named ends, shows a route and removes a question", async () => {
    const user = userEvent.setup();
    const { rerender } = renderWithStrata(<Key />);
    await user.selectOptions(screen.getByRole("combobox", { name: "Question: First step" }), "wings");
    await user.selectOptions(screen.getByRole("combobox", { name: "Name: yes" }), "bee");
    await user.selectOptions(screen.getByRole("combobox", { name: "Name: no" }), "ant");
    expect(out()).toEqual({ ask: "wings", yes: { name: "bee" }, no: { name: "ant" } });
    rerender(<Key follow={{ specimen: "1", path: [true] }} />);
    expect(screen.getByRole("status")).toHaveTextContent("Card one gets here");
    expect(document.querySelector('[data-branch="y"]')).toHaveAttribute("data-route");
    expect(document.querySelector('[data-branch="n"]')).not.toHaveAttribute("data-route");
    await user.click(screen.getByRole("button", { name: "Remove question: First step" }));
    expect(out()).toEqual({ name: "" });
    expect(screen.getByRole("combobox", { name: "Name: First step" })).toHaveFocus();
    await user.selectOptions(screen.getByRole("combobox", { name: "Question: First step" }), "wings");
    expect(screen.getByRole("combobox", { name: "Name: yes" })).toHaveFocus();
  });
});

function Model() {
  const [v, setV] = React.useState<ParticleSettings>({ spacing: "apart", arrangement: "jumbled", motion: "fly" });
  const [c, setC] = React.useState<ParticleSetting[]>([]);
  return (
    <>
      <ParticleModel label="Ice" value={v} onChange={setV} />
      <ParticleChange label="What changes?" value={c} onChange={setC} />
      <Out v={{ v, c }} />
    </>
  );
}

describe("ParticleModel", () => {
  it("draws what is chosen and records which settings change", async () => {
    const user = userEvent.setup();
    renderWithStrata(<Model />);
    await user.click(screen.getByRole("radio", { name: "Close together" }));
    await user.click(screen.getByRole("radio", { name: "In a pattern" }));
    await user.click(screen.getByRole("radio", { name: "Jiggle on the spot" }));
    expect(
      screen.getByRole("img", { name: "Particles: close together, in a pattern, jiggle on the spot" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: "How they move" }));
    expect(out().c).toEqual(["motion"]);
    await user.click(screen.getByRole("checkbox", { name: "How they move" }));
    expect(out().c).toEqual([]);
  });

  it("keeps every particle inside the box while it moves", () => {
    for (const motion of ["slide", "fly"] as const)
      for (const spacing of ["close", "apart"] as const)
        for (const arrangement of ["pattern", "jumbled"] as const) {
          const { container, unmount } = renderWithStrata(<ParticleBox settings={{ spacing, arrangement, motion }} />);
          for (const g of container.querySelectorAll<SVGGElement>("[data-particle]")) {
            const circle = g.querySelector("circle")!;
            const [x, y, r] = ["cx", "cy", "r"].map((n) => Number(circle.getAttribute(n))) as [number, number, number];
            const names =
              motion === "slide"
                ? [["--slide-right"], ["--slide-left"]]
                : [1, 2, 3].map((i) => [`--fly-x${i}`, `--fly-y${i}`]);
            for (const [dx, dy] of names) {
              const to = [
                x + parseFloat(g.style.getPropertyValue(dx!)),
                y + (dy ? parseFloat(g.style.getPropertyValue(dy)) : 0),
              ];
              for (const at of to) {
                expect(at - r).toBeGreaterThanOrEqual(-1e-9);
                expect(at + r).toBeLessThanOrEqual(100 + 1e-9);
              }
            }
          }
          unmount();
        }
  });

  it("keeps every particle inside the box", () => {
    for (const spacing of ["close", "apart"] as const)
      for (const arrangement of ["pattern", "jumbled"] as const)
        for (const { x, y } of particlePositions({ spacing, arrangement })) {
          expect(x).toBeGreaterThanOrEqual(4.5);
          expect(x).toBeLessThanOrEqual(95.5);
          expect(y).toBeGreaterThanOrEqual(4.5);
          expect(y).toBeLessThanOrEqual(95.5);
        }
  });
});
