import { describe, expect, it } from "vite-plus/test";
import { screen } from "@testing-library/react";
import { Pictogram, pictogramWords } from "../../src";
import { renderWithStrata } from "../../src/testing";

// A pictogram: one row of pictures per thing, one picture for each `each`, and a key when a picture stands for more.

const ROWS = [
  { label: "Cats", value: 6 },
  { label: "Dogs", value: 3 },
];

describe("Pictogram", () => {
  it("draws one picture per unit, so six cats are six pictures", () => {
    const { container } = renderWithStrata(<Pictogram rows={ROWS} />);
    expect(container.querySelectorAll("circle")).toHaveLength(9);
  });

  it("draws one picture for each `each`, and says so in a key", () => {
    const { container } = renderWithStrata(<Pictogram rows={ROWS} each={3} />);
    expect(container.querySelectorAll("circle")).toHaveLength(3);
    expect(screen.getByText("Each picture stands for three.")).toBeInTheDocument();
  });

  it("names the key in its accessible name when a picture is more than one", () => {
    expect(pictogramWords(ROWS, 3)).toBe("Cats, two pictures; Dogs, one picture. Each picture stands for three.");
  });

  it("sets each row's name above its pictures, so a long name never runs into them", () => {
    const { container } = renderWithStrata(<Pictogram rows={[{ label: "Hedgehogs and their friends", value: 3 }]} />);
    const name = container.querySelector("text");
    const picture = container.querySelector("circle");
    const top = Number(picture?.getAttribute("cy")) - Number(picture?.getAttribute("r"));
    expect(Number(name?.getAttribute("y"))).toBeLessThan(top);
  });

  it("names the rows in words, and a label replaces them", () => {
    expect(pictogramWords(ROWS, 1)).toBe("Cats, six pictures; Dogs, three pictures");
    renderWithStrata(<Pictogram rows={ROWS} />);
    expect(screen.getByRole("img", { name: "Cats, six pictures; Dogs, three pictures" })).toBeInTheDocument();
    renderWithStrata(<Pictogram rows={ROWS} label="Which pets are most common?" />);
    expect(screen.getByRole("img", { name: "Which pets are most common?" })).toBeInTheDocument();
  });

  it("refuses a value that is not a whole number of pictures, or too many rows or pictures", () => {
    expect(() => renderWithStrata(<Pictogram rows={[{ label: "x", value: 5 }]} each={2} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<Pictogram rows={[{ label: "x", value: 13 }]} />)).toThrow(RangeError);
    const nine = Array.from({ length: 9 }, (_, i) => ({ label: `r${i}`, value: 1 }));
    expect(() => renderWithStrata(<Pictogram rows={nine} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<Pictogram rows={ROWS} each={0} />)).toThrow(RangeError);
  });
});
