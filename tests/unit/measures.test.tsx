import { describe, expect, it } from "vite-plus/test";
import { screen } from "@testing-library/react";
import {
  Balance,
  COINS,
  coinOutline,
  FillLevel,
  fillWords,
  LengthBar,
  Money,
  moneyWords,
  NOTES,
  Solid,
  SOLID_SHAPES,
  solidWords,
  turned,
  TurnArrow,
  turnWords,
} from "../../src";
import { renderWithStrata } from "../../src/testing";

// The pictures of Year 1 measures, money and shapes (Flashtap's strand 5): each named in words, and the label an app
// passes when the name would give the answer away.

describe("Money", () => {
  it("names every coin and note", () => {
    renderWithStrata(
      <>
        {[...COINS, ...NOTES].map((p) => (
          <Money key={p} pence={p} />
        ))}
      </>,
    );
    for (const name of ["A 1p coin", "A 50p coin", "A £1 coin", "A £2 coin", "A £5 note", "A £20 note"])
      expect(screen.getByRole("img", { name })).toBeInTheDocument();
  });

  it("writes values as they are on the coin", () => {
    expect([1, 20, 100, 200, 1000].map((p) => moneyWords(p as 1))).toEqual(["1p", "20p", "£1", "£2", "£10"]);
  });

  it("draws a 20p with seven arcs, a £1 with twelve sides, and two metals on £1 and £2", () => {
    expect(coinOutline("seven", 90).match(/A/g)).toHaveLength(7);
    expect(coinOutline("twelve", 90).match(/L/g)).toHaveLength(11);
    const { container } = renderWithStrata(
      <>
        <Money pence={100} />
        <Money pence={200} />
        <Money pence={10} />
      </>,
    );
    expect([...container.querySelectorAll("[data-centre]")].map((e) => e.getAttribute("data-centre"))).toEqual([
      "silver",
      "silver",
    ]);
  });

  it("draws a coin smaller to scale, and takes a label in place of its name", () => {
    const { container } = renderWithStrata(<Money pence={5} toScale label="A coin" />);
    expect(screen.getByRole("img", { name: "A coin" })).toBeInTheDocument();
    expect(container.querySelector("path")?.getAttribute("d")).toMatch(/^M40\.\d+ 100/); // r = 94 × 18 / 28.4
  });
});

describe("Solid", () => {
  it("names every shape", () => {
    renderWithStrata(
      <>
        {SOLID_SHAPES.map((s) => (
          <Solid key={s} shape={s} />
        ))}
      </>,
    );
    for (const name of ["A cube", "A sphere", "A cylinder", "A cone", "A pyramid", "A triangular prism"])
      expect(screen.getByRole("img", { name })).toBeInTheDocument();
    expect(solidWords("prism")).toBe("a triangular prism");
  });
});

describe("FillLevel", () => {
  it("says how full, and draws no water when empty", () => {
    const { container } = renderWithStrata(
      <>
        <FillLevel level={0} />
        <FillLevel level={0.5} />
        <FillLevel level={1} />
      </>,
    );
    for (const name of ["A glass, empty", "A glass, half full", "A glass, full"])
      expect(screen.getByRole("img", { name })).toBeInTheDocument();
    expect(container.querySelectorAll("[data-level]")).toHaveLength(2);
    expect([0.05, 0.25, 0.4, 0.6, 0.75, 0.9].map(fillWords)).toEqual([
      "nearly empty",
      "a quarter full",
      "less than half full",
      "more than half full",
      "three quarters full",
      "nearly full",
    ]);
    expect(() => renderWithStrata(<FillLevel level={1.2} />)).toThrow(RangeError);
  });
});

describe("Balance", () => {
  it("says what is in each pan and which side is down", () => {
    renderWithStrata(
      <>
        <Balance left="stone" right="balloon" down="left" />
        <Balance left="a" right="b" down="level" />
      </>,
    );
    expect(
      screen.getByRole("img", { name: "A balance: stone on the left, balloon on the right, the left side down" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "A balance: a on the left, b on the right, level" })).toBeInTheDocument();
  });

  it("drops the heavier pan below the other", () => {
    const { container } = renderWithStrata(<Balance left="🪨" right="🎈" down="left" />);
    // Each pan is drawn level and moved to its end of the beam.
    const y = (side: string) =>
      Number(/, (-?[\d.]+)px\)/.exec(container.querySelector<SVGGElement>(`[data-side=${side}]`)!.style.transform)![1]);
    expect(y("left")).toBeGreaterThan(y("right"));
  });
});

describe("LengthBar", () => {
  it("names a length in cubes, along or upright", () => {
    renderWithStrata(
      <>
        <LengthBar length={6} />
        <LengthBar length={1} look="cubes" />
        <LengthBar length={4} look="cubes" upright />
        <LengthBar length={8} look="pencil" upright />
      </>,
    );
    for (const name of ["A ribbon 6 cubes long", "A row of 1 cube", "A tower of 4 cubes", "A pencil 8 cubes tall"])
      expect(screen.getByRole("img", { name })).toBeInTheDocument();
  });

  it("draws one cube for each unit, and refuses a length off the frame", () => {
    const { container } = renderWithStrata(<LengthBar length={5} look="cubes" max={8} />);
    expect(container.querySelectorAll("rect")).toHaveLength(5);
    expect(() => renderWithStrata(<LengthBar length={11} />)).toThrow(RangeError);
  });
});

describe("TurnArrow", () => {
  it("works out where a turn leaves the arrow", () => {
    expect(turned("up", { quarters: 1, clockwise: true })).toBe("right");
    expect(turned("up", { quarters: 1, clockwise: false })).toBe("left");
    expect(turned("right", { quarters: 2, clockwise: false })).toBe("left");
    expect(turned("down", { quarters: 3, clockwise: true })).toBe("right");
    expect(turned("left", { quarters: 4, clockwise: true })).toBe("left");
  });

  it("says a turn, with its direction only where it matters", () => {
    expect(turnWords({ quarters: 1, clockwise: true })).toBe("a quarter turn clockwise");
    expect(turnWords({ quarters: 3, clockwise: false })).toBe("a three-quarter turn anticlockwise");
    expect(turnWords({ quarters: 2, clockwise: false })).toBe("a half turn");
    expect(turnWords({ quarters: 4, clockwise: true })).toBe("a whole turn");
  });

  it("names where it points and the turn drawn round it", () => {
    const { container } = renderWithStrata(
      <>
        <TurnArrow facing="up" />
        <TurnArrow facing="left" turn={{ quarters: 1, clockwise: true }} />
      </>,
    );
    expect(screen.getByRole("img", { name: "An arrow pointing up" })).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "An arrow pointing left, turning a quarter turn clockwise" }),
    ).toBeInTheDocument();
    expect(container.querySelectorAll("path[d^='M'][d*=' A']")).toHaveLength(1);
  });
});
