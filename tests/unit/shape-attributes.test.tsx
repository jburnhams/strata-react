import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { ShapeAttributesBoard, type ShapeAttributesResponse } from "../../src/components/shape-attributes";
import { shape } from "../../stories/fixtures/picture-questions";
import { renderWithStrata } from "../../src/testing";

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const last = (fn: ReturnType<typeof vi.fn>) => fn.mock.calls.at(-1)![0];
const show = (key: string) => {
  const onChange = vi.fn();
  const onSubmit = vi.fn();
  renderWithStrata(<ShapeAttributesBoard stimulus={shape[key]!} onChange={onChange} onSubmit={onSubmit} />);
  return { onChange, onSubmit };
};

describe("ShapeAttributesBoard", () => {
  it("renders every variant", () => {
    for (const key of Object.keys(shape)) {
      const view = renderWithStrata(<ShapeAttributesBoard stimulus={shape[key]!} onSubmit={vi.fn()} />);
      expect(screen.getByText(shape[key]!.prompt)).toBeInTheDocument();
      view.unmount();
    }
  });

  it("takes sides, corners, a total and a sign", () => {
    const { onSubmit } = show("count_all");
    click("Sides of shape 1 3");
    click("Sides of shape 2 4");
    click("Corners of shape 1 3");
    click("Corners of shape 2 4");
    click("Altogether 7");
    click("Sign 1 <");
    click("Check");
    expect(last(onSubmit)).toEqual({
      sides: { a: 3, b: 4 },
      vertices: { a: 3, b: 4 },
      total: 7,
      signs: ["<"],
    });
  });

  it("colours a shape and takes the colour off", () => {
    const { onChange } = show("colour_by_class");
    click("Picture 1");
    expect(last(onChange)).toEqual({ colours: { [shape.colour_by_class!.shapes[0]!.id]: "red" } });
    click("Picture 1, red");
    expect(last(onChange)).toEqual({ colours: {} });
  });

  it("joins names to shapes", () => {
    const { onChange } = show("match_name");
    click("circle");
    click("Picture 2");
    expect(last(onChange)).toEqual({ joins: [["circle", shape.match_name!.shapes[1]!.id]] });
  });

  it("never offers the first stick figure or the top of a pair", () => {
    show("count_sticks");
    expect(screen.getByRole("button", { name: "Picture 1" })).toBeDisabled();
    renderWithStrata(<ShapeAttributesBoard stimulus={shape.differs!} />);
    expect(screen.getAllByRole("button", { name: "Picture 2" }).at(-1)).toBeEnabled();
  });

  it("chooses a mirror picture and counts cubes", () => {
    const mirror = show("mirror");
    const options = shape.mirror!.options;
    fireEvent.click(screen.getAllByRole("button", { name: "Picture 2" }).at(-1)!);
    expect(last(mirror.onChange)).toEqual({ choice: options[1]!.id });
    const cubes = show("layer_count");
    click("Cubes 4");
    expect(last(cubes.onChange)).toEqual({ count: 4 });
  });

  it("circles a shape and draws its fold line by two points", () => {
    const { onChange } = show("symmetry");
    const first = shape.symmetry!.shapes[0]!;
    click("Picture 1");
    click("Shape 1 fold point 1");
    click("Shape 1 fold point 3");
    const response = last(onChange);
    expect(response.circled).toEqual([first.id]);
    expect(response.fold[first.id]).toHaveLength(2);
    click("Picture 1");
    expect(last(onChange)).toEqual({ circled: [], fold: {} });
  });

  it("still folds the shape after a miss, with the line there to be drawn again", () => {
    const stimulus = shape.symmetry!;
    const id = stimulus.shapes[0]!.id;
    const [a, b] = stimulus.outlines[id]!;
    const value = { circled: [id], fold: { [id]: [[...a!], [...b!]] } } as unknown as ShapeAttributesResponse;
    const drawn = () => document.querySelectorAll("[data-fold] > svg *").length;
    const view = renderWithStrata(<ShapeAttributesBoard stimulus={stimulus} value={value} />);
    const before = drawn();
    view.unmount();
    renderWithStrata(<ShapeAttributesBoard stimulus={stimulus} value={value} verdict={{ correct: false, score: 0 }} />);
    expect(drawn()).toBeGreaterThan(before);
    expect(screen.getByRole("button", { name: "Shape 1 fold point 1" })).toBeEnabled();
  });

  it("draws squares from two corners and asks each area", () => {
    const { onChange, onSubmit } = show("squares");
    click("Point 2, 2");
    click("Point 0, 0");
    expect(last(onChange)).toEqual({
      squares: [
        [
          [0, 0],
          [2, 0],
          [2, 2],
          [0, 2],
        ],
      ],
      areas: [null],
    });
    expect(screen.getByRole("button", { name: "Check" })).toBeDisabled();
    click("Small squares in square 1, from column 0 row 0 4");
    click("Check");
    expect(last(onSubmit).areas).toEqual([4]);
    click("Remove square 1");
    expect(last(onChange)).toEqual({ squares: [], areas: [] });
    // A line is not a square.
    click("Point 0, 0");
    click("Point 3, 0");
    expect(last(onChange)).toEqual({ squares: [], areas: [] });
  });

  it("shades triangles by key and keeps each one", () => {
    const { onChange } = show("triangle");
    const cell = screen.getByRole("button", { name: "Triangle up 1, 1" });
    fireEvent.keyDown(cell, { key: "Enter" });
    expect(cell).toHaveAttribute("aria-pressed", "true");
    click("Keep this triangle");
    expect(last(onChange)).toEqual({ triangles: [[[0, 0, "up"]]] });
    click("Take back the last one");
    expect(last(onChange)).toEqual({ triangles: [] });
  });

  it("copies cells in a colour, never onto the given shape", () => {
    const { onChange } = show("copies");
    expect(screen.getByRole("button", { name: "Square 1, 1, red given" })).toBeDisabled();
    click("blue");
    click("Square 3, 3");
    expect(last(onChange)).toEqual({ cells: [[2, 2, "blue"]] });
    click("Square 3, 3, blue");
    expect(last(onChange)).toEqual({ cells: [] });
  });

  it("builds a house with the keyboard", () => {
    const { onChange, onSubmit } = show("house");
    const board = () => screen.getByRole("application");
    const move = (key: string, n: number) => {
      for (let i = 0; i < n; i++) fireEvent.keyDown(board(), { key });
    };
    const enter = () => fireEvent.keyDown(board(), { key: "Enter" });
    enter();
    move("ArrowRight", 2);
    move("ArrowDown", 2);
    enter();
    expect(last(onChange).square).toEqual([
      [50, 50],
      [60, 50],
      [60, 60],
      [50, 60],
    ]);
    const parts = within(screen.getByRole("group", { name: "Part to draw" }));
    fireEvent.click(parts.getByRole("button", { name: "door" }));
    enter();
    move("ArrowRight", 1);
    enter();
    fireEvent.click(parts.getByRole("button", { name: "triangle" }));
    enter();
    enter();
    enter();
    click("Check");
    expect(last(onSubmit).windows).toEqual([]);
    expect(last(onSubmit).triangle).toHaveLength(3);
  });
});
