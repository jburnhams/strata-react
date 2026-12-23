import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { GridWorkBoard, type GridWorkStimulus } from "../../src/components/grid-work";
import { MirrorFoldBoard, type MirrorFoldStimulus } from "../../src/components/mirror-fold";
import { PenCanvas, type PenCanvasStimulus } from "../../src/components/pen-canvas";
import { ShapeAttributesBoard, type ShapeAttributesStimulus } from "../../src/components/shape-attributes";
import type { CanvasEvent, CanvasResponse } from "../../src/lib/canvas-events";
import { renderWithStrata } from "../../src/testing";
import rounds from "./fixtures/mep-rounds.json";

// Rounds as `strata_python` builds them (the fixture), worked the way a person would.

const stimulus = <S,>(label: string) =>
  (rounds as unknown as { label: string; stimulus: S }[]).find((r) => r.label === label)!.stimulus;
const press = (name: string | RegExp) => screen.getByRole("button", { name });
const check = () => press("Check");

afterEach(() => vi.restoreAllMocks());

describe("GridWorkBoard", () => {
  it("lays a shape by tapping it and then its first square, and takes it up again", async () => {
    const user = userEvent.setup();
    const done = vi.fn();
    renderWithStrata(<GridWorkBoard stimulus={stimulus<GridWorkStimulus>("grid_work find")} onSubmit={done} />);
    expect(check()).toBeDisabled();
    await user.click(press(/^Shape 1,/));
    // The last square has no room for a 2 by 2 shape.
    await user.click(press(/^Square 4, 4,/));
    expect(screen.queryByRole("list", { name: "Your shapes" })).toBeNull();
    await user.click(press(/^Square 2, 3,/));
    await user.click(check());
    expect(done).toHaveBeenCalledWith({ placements: [{ template: "a", at: [1, 2] }] });
    await user.click(press(/^Remove shape at column 2, row 3/));
    expect(check()).toBeDisabled();
  });

  it("asks for the numbers in the outline where the round does", async () => {
    const user = userEvent.setup();
    const done = vi.fn();
    const s = { ...stimulus<GridWorkStimulus>("grid_work find"), write: true };
    renderWithStrata(<GridWorkBoard stimulus={s} onSubmit={done} />);
    await user.click(press(/^Shape 1,/));
    await user.click(press(/^Square 1, 1,/));
    expect(check()).toBeDisabled();
    for (const [i, n] of [4, 4, 5, 4].entries()) {
      await user.click(press(new RegExp(`row 1, box ${i + 1}:`)));
      await user.click(press(`Number in box ${i + 1} ${n}`));
    }
    await user.click(check());
    expect(done).toHaveBeenCalledWith({ placements: [{ template: "a", at: [0, 0], written: [4, 4, 5, 4] }] });
  });

  it("follows dots one step at a time and undoes one", async () => {
    const user = userEvent.setup();
    const done = vi.fn();
    renderWithStrata(<GridWorkBoard stimulus={stimulus<GridWorkStimulus>("grid_work path")} onSubmit={done} />);
    // Not next to the start: nothing happens.
    await user.click(press("Dot 1, 1"));
    expect(press("Undo one step")).toBeDisabled();
    await user.click(press("Dot 3, 8"));
    await user.click(press("Dot 4, 7"));
    await user.click(press("Undo one step"));
    await user.click(check());
    expect(done).toHaveBeenCalledWith({
      points: [
        [2, 6],
        [2, 7],
      ],
    });
  });

  it("draws a path dragged from the end of the line, snapping to the next dot", () => {
    const changed = vi.fn();
    renderWithStrata(<GridWorkBoard stimulus={stimulus<GridWorkStimulus>("grid_work path")} onChange={changed} />);
    const dots = screen.getByRole("group", { name: "Dots" });
    const at = (c: number, r: number) => ({ pointerId: 1, button: 0, clientX: c * 48 + 24, clientY: r * 48 + 24 });
    fireEvent.pointerDown(press(/end of your line/), at(2, 6));
    fireEvent.pointerMove(dots, at(2, 7));
    // Between dots: nothing is taken.
    fireEvent.pointerMove(dots, { ...at(2, 7), clientX: 2 * 48 + 48 });
    fireEvent.pointerMove(dots, at(3, 6));
    fireEvent.pointerUp(dots, at(3, 6));
    fireEvent.pointerMove(dots, at(4, 5));
    expect(changed.mock.lastCall![0].points).toEqual([
      [2, 6],
      [2, 7],
      [3, 6],
    ]);
  });

  it("puts one piece in a square, and sends the other back", async () => {
    const user = userEvent.setup();
    const done = vi.fn();
    const s = stimulus<GridWorkStimulus>("grid_work pieces");
    renderWithStrata(<GridWorkBoard stimulus={s} art={(id) => `/art/${id}.svg`} onSubmit={done} />);
    const tray = () => within(screen.getByRole("group", { name: "Pieces" }));
    expect(tray().getAllByRole("img")).toHaveLength(6);
    await user.click(tray().getAllByRole("button")[0]!);
    await user.click(press("Square A1"));
    await user.click(tray().getAllByRole("button")[0]!);
    await user.click(press("Square A1, taken"));
    expect(tray().getAllByRole("button")).toHaveLength(5);
    for (const square of ["B1", "C1", "D1", "A2", "B2"]) {
      await user.click(tray().getAllByRole("button")[0]!);
      await user.click(press(`Square ${square}`));
    }
    await user.click(check());
    expect(Object.values(done.mock.lastCall![0].pieces).sort()).toEqual(["A1", "A2", "B1", "B2", "C1", "D1"]);
  });
});

describe("ShapeAttributesBoard additions", () => {
  it("shades a triangle of triangles in each picture, keeping pictures apart", async () => {
    const user = userEvent.setup();
    const done = vi.fn();
    const s = stimulus<ShapeAttributesStimulus>("shape_attributes construct triangle figure");
    renderWithStrata(<ShapeAttributesBoard stimulus={{ ...s, positions: 2 }} onSubmit={done} />);
    await user.click(press("Picture 2, row 1, triangle 1"));
    expect(press("Picture 2, row 1, triangle 1")).toHaveAttribute("aria-pressed", "true");
    expect(press("Picture 1, row 1, triangle 1")).toHaveAttribute("aria-pressed", "false");
    expect(check()).toBeDisabled();
    await user.click(press("Picture 1, row 2, triangle 2"));
    await user.click(check());
    expect(done).toHaveBeenCalledWith({ triangles: [[[1, 1]], [[0, 0]]] });
  });

  it("shows the shapes to copy beside a grid that is all free", async () => {
    const user = userEvent.setup();
    const done = vi.fn();
    const s = stimulus<ShapeAttributesStimulus>("shape_attributes construct copies outside");
    renderWithStrata(<ShapeAttributesBoard stimulus={s} onSubmit={done} />);
    expect(screen.getByRole("group", { name: "A red shape of 3 squares" })).toBeInTheDocument();
    await user.click(press("Square 1, 1"));
    await user.click(check());
    expect(done).toHaveBeenCalledWith({ cells: [[0, 0, "red"]] });
  });
});

const square = (x: number, y: number, side: number) =>
  [
    [x, y],
    [x + side, y],
    [x + side, y + side],
    [x, y + side],
  ] as [number, number][];

const writing: PenCanvasStimulus = {
  kind: "pen_canvas",
  scene: {
    size: [1000, 700],
    objects: [],
    regions: [
      { id: "c", polygon: square(100, 100, 100) },
      { id: "w", polygon: square(300, 200, 400) },
    ],
  },
  tools: ["pen", "eraser"],
  inks: ["black"],
  instruction: "Write one.",
  tasks: [
    {
      id: "row",
      type: "copyrow",
      cells: [
        {
          id: "c1",
          region: "c",
          token: "minus",
          traced: true,
          paths: [
            [
              [110, 150],
              [190, 150],
            ],
          ],
        },
      ],
    },
    { id: "w1", type: "write", region: "w", reads: "numbers" },
  ],
};

/** A "1" standing on the writing line of region `w` (baseline 460, small letters 100 high). */
const one: CanvasEvent = {
  seq: 1,
  t: 0,
  type: "stroke",
  pointer: "pen",
  ink: "black",
  points: Array.from({ length: 30 }, (_, i) => [500, 300 + i * (160 / 29), i * 10, 0.5] as const),
};
const inked: CanvasResponse = { kind: "canvas", version: 1, events: [one], submittedAt: 1 };

describe("PenCanvas writing", () => {
  it("prints traced cells and writing lines, and pages a sheet too small to write on", () => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(360);
    const { container } = renderWithStrata(<PenCanvas stimulus={writing} />);
    expect(container.querySelector('[data-traced="c1"]')).not.toBeNull();
    expect(container.querySelector('[data-ruled="w1"]')).not.toBeNull();
    // A 100-unit cell needs 640px of sheet to be 64px high.
    expect(press("Show the right")).toBeInTheDocument();
  });

  it("reads what was written and sends it with the strokes read", async () => {
    const user = userEvent.setup();
    const changed = vi.fn();
    const done = vi.fn();
    renderWithStrata(<PenCanvas stimulus={writing} defaultValue={inked} onChange={changed} onSubmit={done} />);
    await screen.findByText("I read 1.", {}, { timeout: 10_000 });
    await waitFor(() => expect(changed).toHaveBeenCalled());
    await user.click(press("Done"));
    const events = done.mock.lastCall![0].events as CanvasEvent[];
    expect(events.at(-1)).toMatchObject({ type: "read", task: "w1", text: "1", strokes: [1], seq: 2 });
    // Undo takes back the stroke, not the reading, which goes with it.
    await user.click(press("Undo"));
    expect((changed.mock.lastCall![0].events as CanvasEvent[]).map((e) => e.type)).toEqual(["stroke", "undo"]);
  });
});

describe("MirrorFoldBoard", () => {
  it("prints the half and the fold, and folds the half over only once marked right", () => {
    const s = stimulus<MirrorFoldStimulus>("mirror_fold half");
    const { container, rerender } = renderWithStrata(<MirrorFoldBoard stimulus={s} />);
    expect(container.querySelector('[data-item="a"] polyline')).not.toBeNull();
    expect(container.querySelector('[data-axis="a"]')).not.toBeNull();
    expect(container.querySelector("[data-fold-over]")).toBeNull();
    rerender(<MirrorFoldBoard stimulus={s} verdict={{ correct: false, score: 0, reason: "copied" }} />);
    expect(container.querySelector("[data-fold-over]")).toBeNull();
    rerender(<MirrorFoldBoard stimulus={s} verdict={{ correct: true, score: 1 }} />);
    expect(container.querySelector("[data-fold-over]")).not.toBeNull();
  });

  it("records a dot made from the keyboard", async () => {
    const changed = vi.fn();
    renderWithStrata(
      <MirrorFoldBoard stimulus={stimulus<MirrorFoldStimulus>("mirror_fold dots")} onChange={changed} />,
    );
    const pencil = screen.getByRole("application", { name: /pencil/ });
    fireEvent.keyDown(pencil, { key: " " });
    fireEvent.keyDown(pencil, { key: " " });
    expect(changed.mock.lastCall![0].events).toHaveLength(1);
  });

  it("gives a ribbon a ruler that the arrow keys move", () => {
    const { container } = renderWithStrata(
      <MirrorFoldBoard stimulus={stimulus<MirrorFoldStimulus>("mirror_fold strip")} />,
    );
    const at = () => container.querySelector("[data-ruler]")!.getAttribute("transform");
    const before = at();
    fireEvent.keyDown(press(/Move the ruler/), { key: "ArrowRight" });
    expect(at()).not.toBe(before);
  });
});
