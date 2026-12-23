import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import {
  ArrangePiecesBoard,
  onSheet,
  repose,
  snapPose,
  type ArrangePiecesResponse,
  type ArrangePiecesStimulus,
} from "../../src/components/arrange-pieces-board";
import { cutPieces, DrawCutBoard, type DrawCutStimulus } from "../../src/components/draw-cut-board";
import type { GeoResponse } from "../../src/components/geo-sheet";
import { MirrorFoldBoard, type MirrorFoldStimulus } from "../../src/components/mirror-fold";
import { RulerBoard, snapAngle, type RulerStimulus } from "../../src/components/ruler-board";
import { straighten, SymmetryBoard, type SymmetryStimulus } from "../../src/components/symmetry-board";
import { renderWithStrata } from "../../src/testing";
import rounds from "../../stories/fixtures/geo-rounds.json";

// Rounds built by strata-python (stimulus and the generator's own right answer).
type Name = keyof typeof rounds;
const stimulus = <T,>(name: Name) => rounds[name].stimulus as unknown as T;
const answer = <T,>(name: Name) => rounds[name].answer as unknown as T;
const last = <T,>(fn: ReturnType<typeof vi.fn>) => fn.mock.calls.at(-1)![0] as T;
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const type = (name: string, text: string) =>
  fireEvent.change(screen.getByRole("textbox", { name }), { target: { value: text } });
const events = (r: GeoResponse) =>
  r.events.map((e) => Object.fromEntries(Object.entries(e).filter(([k]) => k !== "seq" && k !== "t")));

/** A sheet 1000px wide at the page's corner, so client and scene units agree. */
function sheet(name: RegExp) {
  const svg = screen.getByRole("group", { name });
  const [x, y, w, h] = svg.getAttribute("viewBox")!.split(" ").map(Number) as [number, number, number, number];
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: w, height: h }) as DOMRect;
  const at = (p: readonly [number, number], extra = {}) => ({
    clientX: p[0] - x,
    clientY: p[1] - y,
    pointerId: 1,
    button: 0,
    pointerType: "mouse",
    ...extra,
  });
  return {
    svg,
    tap(p: readonly [number, number], on: Element = svg) {
      fireEvent.pointerDown(on, at(p));
      fireEvent.pointerUp(on, at(p));
    },
    drag(a: readonly [number, number], b: readonly [number, number], on: Element = svg) {
      fireEvent.pointerDown(on, at(a));
      fireEvent.pointerMove(on, at([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]));
      fireEvent.pointerUp(on, at(b));
    },
  };
}

describe("ruler", () => {
  it("shows no ruler until every estimate is locked", () => {
    const onChange = vi.fn();
    const { container } = renderWithStrata(
      <RulerBoard stimulus={stimulus<RulerStimulus>("ruler_estimate")} onChange={onChange} onSubmit={() => {}} />,
    );
    expect(container.querySelector("[data-ruler]")).toBeNull();
    expect(screen.queryByRole("button", { name: "Check" })).toBeNull();
    for (const [id, n] of [
      ["a", "5"],
      ["b", "7"],
      ["c", "7"],
    ])
      type(`Estimate of line ${id}, in cm`, n!);
    press("Lock my estimates");
    expect(events(last<GeoResponse>(onChange))).toEqual(events(answer<GeoResponse>("ruler_estimate")));
    expect(container.querySelector("[data-ruler]")).not.toBeNull();
    type("Line a measured", "4");
    expect(last<GeoResponse>(onChange).inputs).toEqual({ "len.a": 4 });
    // Locked estimates stay, and the task offers nothing that would take them back.
    expect(screen.queryByRole("button", { name: "Start again" })).toBeNull();
    expect(last<GeoResponse>(onChange).events).toHaveLength(3);
  });

  it("draws along the ruler's edge and ticks the line", () => {
    const onChange = vi.fn();
    renderWithStrata(<RulerBoard stimulus={stimulus<RulerStimulus>("ruler_draw")} onChange={onChange} />);
    const s = sheet(/Ruler sheet/);
    s.drag([42, 590], [538, 610]);
    expect(events(last<GeoResponse>(onChange))).toEqual([{ type: "segment", a: [42, 600], b: [538, 600] }]);
    s.tap([140, 604]);
    expect(events(last<GeoResponse>(onChange)).at(-1)).toEqual({ type: "tick", at: [140, 600] });
    s.tap([141, 601]);
    expect(last<GeoResponse>(onChange).events).toHaveLength(1);
    press("Undo");
    expect(last<GeoResponse>(onChange).events).toHaveLength(2);
  });

  it("keeps a freehand line as a stroke for the server to judge", () => {
    const onChange = vi.fn();
    renderWithStrata(<RulerBoard stimulus={stimulus<RulerStimulus>("ruler_draw")} onChange={onChange} />);
    sheet(/Ruler sheet/).drag([100, 200], [600, 300]);
    expect(last<GeoResponse>(onChange).events[0]!.type).toBe("stroke");
  });

  it("slides a wide sheet with two fingers and draws nothing", () => {
    const onChange = vi.fn();
    const { container } = renderWithStrata(
      <RulerBoard stimulus={stimulus<RulerStimulus>("ruler_draw")} onChange={onChange} />,
    );
    const { svg } = sheet(/Ruler sheet/);
    const pager = container.querySelector("[data-pager]")!;
    pager.scrollLeft = 100;
    const finger = (pointerId: number, clientX: number) => ({
      pointerId,
      clientX,
      clientY: 100,
      button: 0,
      pointerType: "touch",
    });
    fireEvent.pointerDown(svg, finger(1, 300));
    fireEvent.pointerDown(svg, finger(2, 400));
    fireEvent.pointerMove(svg, finger(1, 260));
    fireEvent.pointerMove(svg, finger(2, 360));
    fireEvent.pointerUp(svg, finger(1, 260));
    fireEvent.pointerUp(svg, finger(2, 360));
    expect(pager.scrollLeft).toBe(140);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("moves and turns the ruler from the keyboard", () => {
    const { container } = renderWithStrata(<RulerBoard stimulus={stimulus<RulerStimulus>("ruler_draw")} />);
    const ruler = () => container.querySelector("[data-ruler]")!.getAttribute("transform");
    fireEvent.keyDown(screen.getByRole("button", { name: /^Ruler:/ }), { key: "ArrowUp" });
    expect(ruler()).toBe("translate(40 590) rotate(0)");
    for (let i = 0; i < 2; i++)
      fireEvent.keyDown(screen.getByRole("button", { name: /^Turn the ruler/ }), { key: "ArrowRight" });
    expect(ruler()).toBe("translate(40 590) rotate(6)");
    expect(
      snapAngle(25, [
        [
          [0, 0],
          [100, 50],
        ],
      ]),
    ).toBeCloseTo(26.57, 1);
    expect(
      snapAngle(20, [
        [
          [0, 0],
          [100, 50],
        ],
      ]),
    ).toBe(20);
  });

  it("places a thing on a row and draws with the keyboard pencil", () => {
    const onChange = vi.fn();
    renderWithStrata(<RulerBoard stimulus={stimulus<RulerStimulus>("ruler_place")} onChange={onChange} />);
    sheet(/Ruler sheet/).tap([700, 210]);
    expect(events(last<GeoResponse>(onChange))).toEqual([
      { type: "place", object: "flower", line: "l1", at: [700, 200] },
    ]);
    // The same thing on the same row is moved, not doubled.
    sheet(/Ruler sheet/).tap([720, 205]);
    expect(events(last<GeoResponse>(onChange))).toEqual([
      { type: "place", object: "flower", line: "l1", at: [720, 200] },
    ]);
    const paper = screen.getByRole("group", { name: /Ruler sheet/ });
    fireEvent.keyDown(paper, { key: "ArrowDown" });
    fireEvent.keyDown(paper, { key: "Enter" });
    // On another row it is a second one.
    expect(last<GeoResponse>(onChange).events).toHaveLength(2);
    expect(events(last<GeoResponse>(onChange)).at(-1)).toEqual({
      type: "place",
      object: "flower",
      line: "l2",
      at: [500, 350],
    });
    fireEvent.click(screen.getByRole("radio", { name: "grass" }));
    sheet(/Ruler sheet/).tap([800, 190]);
    expect(events(last<GeoResponse>(onChange)).at(-1)).toMatchObject({ object: "grass", line: "l1" });
    type("Nearest, in cm", "2");
    expect(last<GeoResponse>(onChange).inputs).toEqual({ nearest: 2 });
  });

  it("inks along a line in the chosen colour and sends a given answer back unchanged", () => {
    const onChange = vi.fn();
    const onSubmit = vi.fn();
    renderWithStrata(<RulerBoard stimulus={stimulus<RulerStimulus>("ruler_ink")} onChange={onChange} />);
    sheet(/Ruler sheet/).drag([100, 200], [300, 200]);
    expect(last<GeoResponse>(onChange).events[0]).toMatchObject({ type: "stroke", ink: "red" });
    renderWithStrata(
      <RulerBoard
        stimulus={stimulus<RulerStimulus>("ruler_perimeter")}
        value={answer<GeoResponse>("ruler_perimeter")}
        onSubmit={onSubmit}
      />,
    );
    press("Check");
    expect(onSubmit).toHaveBeenCalledWith(answer("ruler_perimeter"));
  });
});

describe("draw and cut", () => {
  const shape = stimulus<DrawCutStimulus>("draw_cut_shape");

  it("snaps a drag to dots, joins two taps and removes a chosen side", () => {
    const onChange = vi.fn();
    renderWithStrata(<DrawCutBoard stimulus={shape} onChange={onChange} />);
    const s = sheet(/Drawing sheet/);
    s.drag([55, 45], [195, 58]);
    expect(events(last<GeoResponse>(onChange))).toEqual([{ type: "segment", item: "a", a: [50, 50], b: [200, 50] }]);
    s.tap([200, 50]);
    s.tap([200, 200]);
    expect(events(last<GeoResponse>(onChange)).at(-1)).toEqual({
      type: "segment",
      item: "a",
      a: [200, 50],
      b: [200, 200],
    });
    s.tap([160, 52]);
    press("Remove the line");
    expect(last<GeoResponse>(onChange).events).toHaveLength(1);
  });

  it("sends a cut as the stroke drawn, and colours a piece of it", () => {
    const onChange = vi.fn();
    const { container } = renderWithStrata(
      <DrawCutBoard stimulus={stimulus<DrawCutStimulus>("draw_cut_square")} onChange={onChange} />,
    );
    const s = sheet(/Drawing sheet/);
    s.drag([350, 190], [350, 410]);
    expect(last<GeoResponse>(onChange).events[0]).toMatchObject({ type: "stroke", ink: "black" });
    expect(container.querySelectorAll("[data-piece]")).toHaveLength(2);
    fireEvent.click(screen.getByRole("radio", { name: "Colour a piece" }));
    s.tap([250, 300]);
    expect(events(last<GeoResponse>(onChange)).at(-1)).toEqual({ type: "fill", item: "a", at: [250, 300] });
    expect(container.querySelectorAll("[data-coloured]")).toHaveLength(1);
    s.tap([260, 310]);
    expect(last<GeoResponse>(onChange).events).toHaveLength(1);
  });

  it("colours an edge from the keyboard and writes the lengths of the pieces", () => {
    const onChange = vi.fn();
    renderWithStrata(<DrawCutBoard stimulus={stimulus<DrawCutStimulus>("draw_cut_edges")} onChange={onChange} />);
    fireEvent.keyDown(screen.getByRole("button", { name: "Colour side 1 of shape a red" }), { key: "Enter" });
    expect(last<GeoResponse>(onChange).events[0]).toMatchObject({ type: "stroke", ink: "red" });
    renderWithStrata(<DrawCutBoard stimulus={stimulus<DrawCutStimulus>("draw_cut_ribbon")} onChange={onChange} />);
    type("Piece 1, in cm", "4");
    expect(last<GeoResponse>(onChange).inputs).toEqual({ "a.1": 4 });
  });

  it("cuts a shape into the pieces the lines make", () => {
    const square = [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ] as const;
    expect(
      cutPieces(square, [
        [
          [5, -1],
          [5, 11],
        ],
        [
          [-1, 5],
          [11, 5],
        ],
      ]),
    ).toHaveLength(4);
    expect(
      cutPieces(square, [
        [
          [20, 0],
          [20, 10],
        ],
      ]),
    ).toHaveLength(1);
  });
});

describe("arrange pieces", () => {
  const join = stimulus<ArrangePiecesStimulus>("arrange_join");
  const piece = join.pieces![0]!;

  it("turns about the middle and pulls a near corner on to a corner", () => {
    const pose = { piece: "t-1", at: [300, 300] as const, turn: 0, flip: false };
    const middle = onSheet(pose, [60, 45]);
    const after = repose(pose, piece, 90, true);
    expect(onSheet(after, [60, 45])[0]).toBeCloseTo(middle[0]);
    expect(onSheet(after, [60, 45])[1]).toBeCloseTo(middle[1]);
    const other = piece.polygon.map((v) => onSheet(pose, v));
    expect(snapPose({ ...pose, at: [488, 306] }, piece, [other]).at).toEqual([480, 300]);
  });

  it("drags, turns, flips, keeps and removes a shape", () => {
    const onChange = vi.fn();
    const onSubmit = vi.fn();
    const { container } = renderWithStrata(
      <ArrangePiecesBoard stimulus={join} onChange={onChange} onSubmit={onSubmit} />,
    );
    const s = sheet(/Work area/);
    const first = () => container.querySelector('[data-piece="t-1"]')!;
    s.drag([200, 200], [260, 240], first());
    const turn = () => first().getAttribute("data-turn-by");
    press("Turn right");
    expect(turn()).toBe("195");
    press("Flip");
    expect(first().getAttribute("data-flipped")).toBe("true");
    fireEvent.keyDown(first(), { key: "r" });
    expect(turn()).toBe("210");
    press("Keep this shape");
    expect(last<ArrangePiecesResponse>(onChange).attempts).toHaveLength(1);
    press("Check");
    const kept = last<ArrangePiecesResponse>(onSubmit).attempts![0]!.poses;
    expect(kept).toHaveLength(2);
    expect(kept.find((p) => p.piece === "t-1")).toEqual(
      last<ArrangePiecesResponse>(onChange).attempts![0]!.poses.find((p) => p.piece === "t-1"),
    );
    expect(kept.find((p) => p.piece === "t-1")).toMatchObject({ turn: 210, flip: true });
    press("Remove kept shape 1");
    expect(last<ArrangePiecesResponse>(onChange).attempts).toEqual([]);
  });

  it("lays a tile by dragging, within the largest size, and takes it up by tapping", () => {
    const onChange = vi.fn();
    renderWithStrata(
      <ArrangePiecesBoard stimulus={stimulus<ArrangePiecesStimulus>("arrange_tile")} onChange={onChange} />,
    );
    const s = sheet(/Work area/);
    s.drag([60, 60], [640, 60]);
    expect(last<ArrangePiecesResponse>(onChange).tiles).toEqual([{ ink: "red", cell: [0, 0], w: 2, h: 1 }]);
    press("blue");
    s.drag([60, 250], [90, 350]);
    expect(last<ArrangePiecesResponse>(onChange).tiles![1]).toMatchObject({ ink: "blue", w: 1, h: 2 });
    s.tap([60, 60]);
    expect(last<ArrangePiecesResponse>(onChange).tiles).toHaveLength(1);
    type("Number of red tiles", "12");
    expect(last<ArrangePiecesResponse>(onChange).inputs).toEqual({ R: 12 });
  });

  it.each(["arrange_join", "arrange_outline", "arrange_match", "arrange_tile"] as const)(
    "sends the given answer to %s back unchanged",
    (name) => {
      const onSubmit = vi.fn();
      renderWithStrata(
        <ArrangePiecesBoard
          stimulus={stimulus<ArrangePiecesStimulus>(name)}
          value={answer<ArrangePiecesResponse>(name)}
          onSubmit={onSubmit}
        />,
      );
      press("Check");
      expect(onSubmit).toHaveBeenCalledWith(answer(name));
    },
  );
});

describe("symmetry", () => {
  it("straightens a swipe into an axis and refuses a bent one", () => {
    expect(
      straighten([
        [0, 0],
        [50, 2],
        [100, 0],
      ]),
    ).toEqual([
      [100, 0],
      [0, 0],
    ]);
    expect(
      straighten([
        [0, 0],
        [50, 40],
        [100, 0],
      ]),
    ).toBeNull();
    const onChange = vi.fn();
    renderWithStrata(<SymmetryBoard stimulus={stimulus<SymmetryStimulus>("mirror_axes")} onChange={onChange} />);
    const s = sheet(/Mirror line sheet/);
    s.drag([200, 90], [200, 310]);
    expect(events(last<GeoResponse>(onChange))[0]).toMatchObject({ type: "axis", item: "a" });
    s.tap([200, 200]);
    press("Remove the line");
    expect(last<GeoResponse>(onChange).events).toEqual([]);
    type("Mirror lines of shape 1", "2");
    expect(last<GeoResponse>(onChange).inputs).toEqual({ a: 2 });
  });

  it("colours cells, takes a colour off and draws the mirror line", () => {
    const onChange = vi.fn();
    renderWithStrata(<SymmetryBoard stimulus={stimulus<SymmetryStimulus>("mirror_design")} onChange={onChange} />);
    const cell = () => screen.getByRole("button", { name: /^Design 1, row 1, column 1/ });
    fireEvent.keyDown(cell(), { key: "Enter" });
    expect(events(last<GeoResponse>(onChange))).toEqual([{ type: "fill", item: "g1", ink: "red", cell: [0, 0] }]);
    expect(screen.getByText("Design 1: 1 of 6 coloured")).toBeDefined();
    fireEvent.keyDown(cell(), { key: "Enter" });
    expect(screen.getByText("Design 1: 0 of 6 coloured")).toBeDefined();
    fireEvent.click(screen.getByRole("radio", { name: "Mirror line" }));
    sheet(/design 2/).drag([350, 60], [350, 640]);
    expect(events(last<GeoResponse>(onChange)).at(-1)).toMatchObject({ type: "axis", item: "g2" });
  });

  it("puts down, turns, flips and drags a piece", () => {
    const onChange = vi.fn();
    const { container } = renderWithStrata(
      <MirrorFoldBoard
        stimulus={stimulus<SymmetryStimulus>("mirror_piece")}
        onChange={onChange as never}
        onSubmit={() => {}}
      />,
    );
    press("Put down the large black triangle");
    press("Turn");
    press("Flip");
    const mine = () => events(last<GeoResponse>(onChange));
    expect(mine()).toEqual([{ type: "piece", id: "t", at: [850, 620], turn: 45, flip: true }]);
    sheet(/Mirror sheet/).drag([850, 620], [650, 270], container.querySelector("[data-mine] polygon")!);
    expect(mine()[0]).toMatchObject({ at: [650, 270] });
    fireEvent.keyDown(container.querySelector("[data-mine]")!, { key: "ArrowLeft" });
    expect(mine()[0]).toMatchObject({ at: [640, 270] });
  });

  it("prints the colours and both mirror lines of a half to colour", () => {
    const { container } = renderWithStrata(
      <MirrorFoldBoard stimulus={stimulus<MirrorFoldStimulus>("mirror_colour")} />,
    );
    expect(container.querySelectorAll("[data-fill]")).toHaveLength(1);
    expect(container.querySelectorAll("[data-axis]")).toHaveLength(2);
    expect(screen.getByRole("radio", { name: "red" })).toBeDefined();
  });
});
