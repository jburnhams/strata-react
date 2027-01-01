import { describe, expect, it, vi } from "vite-plus/test";
import { fireEvent, screen, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { GridWorkBoard, type GridWorkStimulus } from "../../src/components/grid-work";
import { ValueEntryBoard } from "../../src/components/value-entry";
import { renderWithStrata } from "../../src/testing";
import rounds from "./fixtures/grid-rounds.json";

// Rounds built by `strata_python` 1.0.37 (`grid_work@1`), worked the way a person would. Every response expected here
// has been judged correct by its marker.

const round = (label: string) =>
  (rounds as unknown as { label: string; stimulus: GridWorkStimulus }[]).find((r) => r.label === label)!.stimulus;

async function work(label: string, steps: (user: UserEvent) => Promise<void>) {
  const user = userEvent.setup();
  const done = vi.fn();
  renderWithStrata(<GridWorkBoard stimulus={round(label)} onSubmit={done} />);
  await steps(user);
  await user.click(screen.getByRole("button", { name: "Check" }));
  return done.mock.lastCall![0] as unknown;
}

const press = (user: UserEvent, name: string | RegExp) => user.click(screen.getByRole("button", { name }));
const tap = async (user: UserEvent, ...names: (string | RegExp)[]) => {
  for (const name of names) await press(user, name);
};
const squares = (user: UserEvent, ...cells: [number, number][]) =>
  tap(user, ...cells.map(([c, r]) => new RegExp(`^Square ${c}, ${r}(,|$)`)));
const dots = (user: UserEvent, ...points: string[]) => tap(user, ...points.map((p) => new RegExp(`^Dot ${p}(,|$)`)));
const type = (user: UserEvent, name: string | RegExp, text: string) =>
  user.type(screen.getByRole("textbox", { name }), text);

describe("GridWorkBoard sheets and grids", () => {
  it("colours each shape and writes its numbers in cell order", async () => {
    const out = await work("find rules", async (user) => {
      expect(screen.getByText("multiplies to 80600")).toBeInTheDocument();
      await tap(user, "Colour red", /^Shape 1,/, /^Square 1, 1,/);
      expect(screen.getByRole("button", { name: "Check" })).toBeDisabled();
      await type(user, /column 1, row 1, box 1$/, "400");
      await type(user, /column 1, row 1, box 2$/, "290");
      await tap(user, "Colour blue", /^Shape 2,/, /^Square 1, 2,/);
      await type(user, /column 1, row 2, box 1$/, "310");
      await type(user, /column 1, row 2, box 2$/, "260");
    });
    expect(out).toEqual({
      placements: [
        { template: "s", at: [0, 0], colour: "red", written: [400, 290] },
        { template: "p", at: [0, 1], colour: "blue", written: [310, 260] },
      ],
    });
  });

  describe("with one pair to find", () => {
    const pair: GridWorkStimulus = {
      kind: "grid_work",
      task: "find",
      prompt: "Which two make 5?",
      instruction: "Which two make 5?",
      grid: ["31", "24", "5."],
      templates: [
        {
          id: "p",
          cells: [
            [0, 0],
            [0, 1],
          ],
        },
      ],
      total: 5,
      need: 1,
    };
    const lit = () =>
      screen.getAllByRole("button", { pressed: true }).map((b) => b.getAttribute("aria-label")!.split(",")[0]);

    it("takes the numbers themselves, in either order", async () => {
      const user = userEvent.setup();
      const done = vi.fn();
      renderWithStrata(<GridWorkBoard stimulus={pair} onSubmit={done} />);
      await tap(user, /^2,/);
      expect(screen.getByRole("button", { name: "Check" })).toBeDisabled();
      await tap(user, /^3,/);
      expect(lit()).toEqual(["3", "2"]);
      await tap(user, "Check");
      expect(done).toHaveBeenCalledWith({ placements: [{ template: "p", at: [0, 0] }] });
    });

    it("starts again from the last number when they do not make the shape, or a third is pressed", async () => {
      const user = userEvent.setup();
      renderWithStrata(<GridWorkBoard stimulus={pair} onSubmit={() => {}} />);
      await tap(user, /^3,/, /^1,/);
      expect(lit()).toEqual(["1"]);
      await tap(user, /^4,/);
      expect(lit()).toEqual(["1", "4"]);
      await tap(user, /^5,/);
      expect(lit()).toEqual(["5"]);
      expect(screen.getByRole("button", { name: "Check" })).toBeDisabled();
    });

    it("puts a number out when it is pressed again, and the answer with it", async () => {
      const user = userEvent.setup();
      renderWithStrata(<GridWorkBoard stimulus={pair} onSubmit={() => {}} />);
      await tap(user, /^3,/, /^2,/, /^2,/);
      expect(lit()).toEqual(["3"]);
      expect(screen.getByRole("button", { name: "Check" })).toBeDisabled();
    });
  });

  it("flips a shape before laying it", async () => {
    const out = await work("find turns", async (user) => {
      await tap(user, "Flip shape 1", /^Shape 1,/, /^Square 1, 1/);
    });
    expect(out).toEqual({ placements: [{ template: "l", at: [0, 0], flip: true }] });
  });

  it("writes the moves of a shown shape, and a number beside them", async () => {
    const out = await work("path written", async (user) => {
      expect(screen.getByRole("img", { name: /^Shape drawn from dot 2, 5 to 3, 5/ })).toBeInTheDocument();
      await tap(user, "Add a move right", "Move 1, one more", "Add a move up");
      await type(user, "Steps altogether", "3");
    });
    expect(out).toEqual({
      moves: [
        { way: "E", n: 2 },
        { way: "N", n: 1 },
      ],
      values: { p: "3" },
    });
  });

  it("takes a drawing of their own with its moves", async () => {
    const out = await work("path own", async (user) => {
      await dots(user, "1, 1", "2, 1", "2, 2", "1, 2", "1, 1");
      await tap(user, "Add a move right", "Add a move down", "Add a move left", "Add a move up");
    });
    expect(out).toEqual({
      points: [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
        [0, 0],
      ],
      moves: ["E", "S", "W", "N"].map((way) => ({ way, n: 1 })),
    });
  });

  it("names a square by its two labels, typed or tapped, and takes a choice", async () => {
    const out = await work("pieces labelled", async (user) => {
      await type(user, "Piece 1", "b 3");
      await user.clear(screen.getByRole("textbox", { name: "Piece 1" }));
      await tap(user, "Piece 1", "Square 3b", "no");
    });
    expect(out).toEqual({ pieces: { p: "3b" }, values: { c: ["no"] } });
  });

  it("splits a grid into parts", async () => {
    const out = await work("split", async (user) => {
      await squares(user, [1, 1], [2, 1]);
      await press(user, "Part 2, blue");
      await squares(user, [1, 2], [2, 2]);
    });
    expect(out).toEqual({
      parts: [
        [
          [0, 0],
          [1, 0],
        ],
        [
          [0, 1],
          [1, 1],
        ],
      ],
    });
  });

  it("draws, rubs out and takes back lines of a copy", async () => {
    const out = await work("draw copy", async (user) => {
      await dots(user, "1, 1", "5, 1", "1, 1", "1, 3", "2, 2", "4, 4");
      await press(user, "Rub out");
      fireEvent.keyDown(screen.getByRole("button", { name: "Rub out the line from 2, 2 to 4, 4" }), { key: "Enter" });
      await tap(user, "Undo", "Rub out the line from 2, 2 to 4, 4");
    });
    expect(out).toEqual({
      figures: [
        {
          item: "a",
          segments: [
            [
              [0, 0],
              [4, 0],
            ],
            [
              [0, 0],
              [0, 2],
            ],
          ],
        },
      ],
    });
  });

  it("draws a figure with a number beside it", async () => {
    const out = await work("draw measure", async (user) => {
      await dots(user, "1, 1", "4, 1", "4, 1", "4, 3", "4, 3", "1, 3", "1, 3", "1, 1");
      await type(user, "Area", "6");
    });
    expect((out as { figures: { writes: unknown; segments: unknown[] }[] }).figures[0]).toMatchObject({
      writes: { s: "6" },
    });
  });

  it("fills squares, leaving the printed ones", async () => {
    const out = await work("draw cells", async (user) => {
      expect(screen.queryByRole("button", { name: /^Square 1, 1/ })).toBeNull();
      await squares(user, [3, 1], [4, 1]);
    });
    expect(out).toEqual({
      figures: [
        {
          item: "a",
          cells: [
            [2, 0],
            [3, 0],
          ],
        },
      ],
    });
  });

  it("answers a slanted grid in indices", async () => {
    const out = await work("draw slanted", async (user) => {
      await dots(user, "1, 1", "3, 1", "3, 1", "3, 3");
    });
    expect(out).toEqual({
      figures: [
        {
          item: "a",
          segments: [
            [
              [0, 0],
              [2, 0],
            ],
            [
              [2, 0],
              [2, 2],
            ],
          ],
        },
      ],
    });
  });

  it("cuts a shape and writes a number in each piece", async () => {
    const out = await work("draw cuts", async (user) => {
      await dots(user, "1, 3", "5, 3", "5, 3", "5, 5");
      await tap(user, "Write a number inside", "Place at 1, 1", "Place at 1, 3", "Place at 4.5, 3.5");
      for (const [i, n] of ["8", "8", "2"].entries()) await type(user, `Number ${i + 1} inside Your drawing`, n);
    });
    expect(out).toMatchObject({
      figures: [
        {
          areas: [
            { at: [1, 1], value: "8" },
            { at: [1, 3], value: "8" },
            { at: [4.5, 3.5], value: "2" },
          ],
        },
      ],
    });
  });

  it("draws on a triangle grid", async () => {
    const out = await work("draw triangles", async (user) => {
      await dots(user, "1, 1", "4, 1", "4, 1", "1, 4", "1, 4", "1, 1");
    });
    expect((out as { figures: { segments: unknown[] }[] }).figures[0]!.segments).toHaveLength(3);
  });

  it("plots, joins and colours", async () => {
    const out = await work("plot", async (user) => {
      await dots(user, "2, 2", "4, 2", "3, 4", "8, 2", "6, 2", "7, 4");
      await press(user, "Join dots");
      await dots(user, "2, 2", "4, 2", "4, 2", "3, 4", "3, 4", "2, 2", "8, 2", "6, 2", "6, 2", "7, 4", "7, 4", "8, 2");
      await tap(user, "Colour in", "Colour at 2, 1.5");
    });
    expect(out).toMatchObject({ fills: [{ at: [2, 1.5], colour: "red" }] });
  });

  it("draws named lines", async () => {
    const out = await work("lines draw", async (user) => {
      await dots(user, "2, 3", "6, 3");
      await press(user, "Line g");
      await dots(user, "8, 2", "8, 5");
    });
    expect(out).toEqual({
      segments: [
        { label: "f", a: [1, 2], b: [5, 2] },
        { label: "g", a: [7, 1], b: [7, 4] },
      ],
    });
  });

  it("joins four dots", async () => {
    const out = await work("lines join", async (user) => {
      await dots(user, "1, 1", "5, 1", "4, 3", "1, 3");
    });
    expect(out).toEqual({
      quads: {
        a: [
          [0, 0],
          [4, 0],
          [3, 2],
          [0, 2],
        ],
      },
    });
  });

  it("picks pairs of lines", async () => {
    const out = await work("lines mark", async (user) => {
      await tap(user, "Line a", "Line b", "Perpendicular", "Line a", "Line c", "Line b", "Line c");
      expect(within(screen.getByRole("list", { name: "Your pairs" })).getAllByRole("listitem")).toHaveLength(3);
    });
    expect(out).toEqual({
      parallel: [["a", "b"]],
      perpendicular: [
        ["a", "c"],
        ["b", "c"],
      ],
    });
  });

  it("shades a share by its corners, on the snap", async () => {
    const out = await work("shade", async (user) => {
      await tap(user, "Corner at 0, 0", "Corner at 300, 0", "Corner at 300, 200", "Corner at 0, 200", "Fill shape 1");
    });
    expect(out).toEqual({
      shaded: [
        {
          item: "a",
          polygons: [
            [
              [0, 0],
              [300, 0],
              [300, 200],
              [0, 200],
            ],
          ],
        },
      ],
    });
  });

  it("outlines wholes and colours each number", async () => {
    const out = await work("terms", async (user) => {
      await squares(user, [1, 1], [2, 1], [3, 1], [4, 1]);
      await press(user, "Another whole");
      await squares(user, [1, 3], [2, 3], [3, 3], [4, 3]);
      await press(user, "Colour for number 1");
      await squares(user, [1, 1], [2, 1], [3, 1]);
      await press(user, "Colour for number 2");
      await squares(user, [1, 3], [2, 3], [3, 3]);
    });
    expect(out).toMatchObject({
      fills: {
        "0": [
          [0, 0],
          [1, 0],
          [2, 0],
        ],
        "1": [
          [0, 2],
          [1, 2],
          [2, 2],
        ],
      },
    });
  });

  it("crosses out what is taken away", async () => {
    const out = await work("terms subtract", async (user) => {
      await squares(user, [1, 1], [2, 1], [3, 1], [4, 1]);
      await press(user, "Colour for number 1");
      await squares(user, [1, 1], [2, 1], [3, 1]);
      await press(user, "Cross out");
      await squares(user, [1, 1]);
    });
    expect(out).toMatchObject({ crossed: [[0, 0]] });
  });

  it("moves between the squares of a sheet with the arrows, from one tab stop", () => {
    renderWithStrata(<GridWorkBoard stimulus={round("split")} />);
    const sheet = screen.getByRole("group", { name: "Number grid" });
    const all = within(sheet).getAllByRole("button");
    expect(all.map((b) => b.getAttribute("tabindex"))).toEqual(["0", "-1", "-1", "-1"]);
    all[0]!.focus();
    fireEvent.keyDown(all[0]!, { key: "ArrowRight" });
    expect(all[1]).toHaveFocus();
    fireEvent.keyDown(all[1]!, { key: "Enter" });
    expect(all[1]).toHaveAccessibleName("Square 2, 1, 3, part 1");
  });

  it("keeps the numbers beside a sheet through a mark and an Undo", async () => {
    const user = userEvent.setup();
    const done = vi.fn();
    const s = { ...round("split"), boxes: [{ id: "n", label: "Total" }] };
    renderWithStrata(<GridWorkBoard stimulus={s} onSubmit={done} />);
    await squares(user, [1, 1]);
    await type(user, "Total", "4");
    await squares(user, [2, 1]);
    await tap(user, "Undo", "Check");
    expect(done.mock.lastCall![0]).toMatchObject({ parts: [[[0, 0]], []], values: { n: "4" } });
  });

  it("lets a half drawn line go with its tool", async () => {
    const user = userEvent.setup();
    const changed = vi.fn();
    renderWithStrata(<GridWorkBoard stimulus={round("draw copy")} onChange={changed} />);
    await dots(user, "1, 1");
    await tap(user, "Rub out", "Draw lines");
    await dots(user, "3, 3");
    expect(changed).not.toHaveBeenCalled();
  });

  it("colours the whole that is left after Undo takes one away", async () => {
    const user = userEvent.setup();
    const changed = vi.fn();
    renderWithStrata(<GridWorkBoard stimulus={round("terms")} onChange={changed} />);
    await squares(user, [1, 1]);
    await tap(user, "Another whole", "Undo");
    await squares(user, [2, 1]);
    expect(changed.mock.lastCall![0].units).toEqual([
      [
        [0, 0],
        [1, 0],
      ],
    ]);
  });

  it("gives a typed square to the last piece that names it", async () => {
    const user = userEvent.setup();
    const changed = vi.fn();
    const s = {
      ...round("pieces labelled"),
      pieces: [
        { id: "p", art: "a" },
        { id: "q", art: "b" },
      ],
    };
    renderWithStrata(<GridWorkBoard stimulus={s} onChange={changed} />);
    await type(user, "Piece 1", "1a");
    await type(user, "Piece 2", "a 1");
    expect(changed.mock.lastCall![0].pieces).toEqual({ q: "a 1" });
  });

  it("draws a lattice figure in a value_entry question", () => {
    renderWithStrata(
      <ValueEntryBoard
        stimulus={{
          kind: "value_entry",
          prompt: "What is the area?",
          items: [{ id: "a", kind: "number", input: "text" }],
          art: {
            alt: "A triangle on squared paper",
            figure: {
              lattice: { cols: 4, rows: 4 },
              polygons: [
                {
                  points: [
                    [0, 0],
                    [2, 0],
                    [2, 2],
                  ],
                  fill: "grey",
                },
              ],
              labels: [{ at: [1, 3], text: "A" }],
            },
          },
        }}
      />,
    );
    expect(screen.getByRole("img", { name: "A triangle on squared paper" })).toHaveTextContent("A");
  });
});
