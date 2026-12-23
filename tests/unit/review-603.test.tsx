import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { ArrangePiecesBoard, type ArrangePiecesStimulus } from "../../src/components/arrange-pieces-board";
import { BasketAdditionsBoard, type BasketStimulus } from "../../src/components/basket-additions";
import { ChanceListsBoard, type ChanceListsStimulus } from "../../src/components/chance-lists";
import { DrawCutBoard, type DrawCutStimulus } from "../../src/components/draw-cut-board";
import { EquationFromPictureBoard } from "../../src/components/equation-from-picture";
import type { GeoResponse } from "../../src/components/geo-sheet";
import { NumberCrosswordBoard, type CrosswordStimulus } from "../../src/components/number-crossword";
import { ProductPuzzlesBoard, type ProductPuzzleStimulus } from "../../src/components/product-puzzles";
import { RouteNet } from "../../src/components/route-net";
import type { TimesStimulus } from "../../src/components/times-composer";
import { renderWithStrata } from "../../src/testing";
import geo from "../../stories/fixtures/geo-rounds.json";
import list from "../../stories/fixtures/list-rounds.json";

// What the reviewers of #603 found, each as the learner or the app would meet it.
const geoStimulus = <T,>(name: keyof typeof geo) => geo[name].stimulus as unknown as T;
const listStimulus = <T,>(name: keyof typeof list) => list[name].stimulus as unknown as T;
const last = <T,>(fn: ReturnType<typeof vi.fn>) => fn.mock.calls.at(-1)![0] as T;
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const box = (name: string) => screen.getByRole<HTMLInputElement>("textbox", { name });
const type = (name: string, value: string) => fireEvent.change(box(name), { target: { value } });
const at = (x: number, y: number, pointerId = 1, pointerType = "mouse") => ({
  clientX: x,
  clientY: y,
  pointerId,
  button: 0,
  pointerType,
});

/** A sheet whose client and scene units agree. */
function sheet(name: RegExp) {
  const svg = screen.getByRole("group", { name });
  const [, , w, h] = svg.getAttribute("viewBox")!.split(" ").map(Number) as [number, number, number, number];
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: w, height: h }) as DOMRect;
  return svg;
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("geometry boards", () => {
  const square = geoStimulus<DrawCutStimulus>("draw_cut_square");

  it("counts a cut that overhangs one side far more than the other", () => {
    const { container } = renderWithStrata(<DrawCutBoard stimulus={square} />);
    const s = sheet(/Drawing sheet/);
    fireEvent.pointerDown(s, at(350, 190));
    fireEvent.pointerMove(s, at(350, 500));
    fireEvent.pointerUp(s, at(350, 650));
    expect(container.querySelectorAll("[data-piece]")).toHaveLength(2);
  });

  it("keeps typed lengths through Undo", () => {
    const onChange = vi.fn();
    renderWithStrata(<DrawCutBoard stimulus={geoStimulus<DrawCutStimulus>("draw_cut_ribbon")} onChange={onChange} />);
    const s = screen.getByRole("group", { name: /Drawing sheet/ });
    fireEvent.keyDown(s, { key: " " });
    fireEvent.keyDown(s, { key: "ArrowDown" });
    fireEvent.keyDown(s, { key: "ArrowDown" });
    fireEvent.keyDown(s, { key: " " });
    expect(last<GeoResponse>(onChange).events).toHaveLength(1);
    type("Piece 1, in cm", "4");
    press("Undo");
    expect(last<GeoResponse>(onChange)).toMatchObject({ events: [], inputs: { "a.1": 4 } });
  });

  it("changes nothing when the sheet locks or a second finger lands mid-stroke", () => {
    const onChange = vi.fn();
    const view = renderWithStrata(<DrawCutBoard stimulus={square} onChange={onChange} />);
    const s = sheet(/Drawing sheet/);
    fireEvent.pointerDown(s, at(350, 190, 1, "touch"));
    fireEvent.pointerMove(s, at(350, 300, 1, "touch"));
    expect(view.container.querySelector("[data-live-stroke]")).not.toBeNull();
    fireEvent.pointerDown(s, at(600, 300, 2, "touch"));
    expect(view.container.querySelector("[data-live-stroke]")).toBeNull();
    fireEvent.pointerUp(s, at(350, 450, 1, "touch"));
    fireEvent.pointerUp(s, at(600, 300, 2, "touch"));
    fireEvent.pointerDown(s, at(350, 190));
    fireEvent.pointerMove(s, at(350, 300));
    view.rerender(<DrawCutBoard stimulus={square} onChange={onChange} disabled />);
    fireEvent.pointerUp(s, at(350, 450));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("locks an unjudged answer", () => {
    renderWithStrata(<DrawCutBoard stimulus={square} verdict={{ correct: false, score: 0, reason: "review" }} />);
    expect(screen.getByRole("group", { name: "Drawing sheet" }).getAttribute("tabindex")).toBeNull();
  });

  it("forgets a half-drawn side on Start again", () => {
    const onChange = vi.fn();
    renderWithStrata(<DrawCutBoard stimulus={geoStimulus<DrawCutStimulus>("draw_cut_shape")} onChange={onChange} />);
    const s = sheet(/Drawing sheet/);
    const tap = (x: number, y: number) => {
      fireEvent.pointerDown(s, at(x, y));
      fireEvent.pointerUp(s, at(x, y));
    };
    tap(50, 50);
    press("Start again");
    onChange.mockClear();
    tap(200, 50);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("does not lift a tile when a second finger starts paging", () => {
    const onChange = vi.fn();
    renderWithStrata(
      <ArrangePiecesBoard stimulus={geoStimulus<ArrangePiecesStimulus>("arrange_tile")} onChange={onChange} />,
    );
    const s = sheet(/Work area/);
    fireEvent.pointerDown(s, at(60, 60));
    fireEvent.pointerUp(s, at(60, 60));
    expect(onChange).toHaveBeenCalledTimes(1);
    fireEvent.pointerDown(s, at(60, 60, 1, "touch"));
    fireEvent.pointerDown(s, at(300, 60, 2, "touch"));
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("takes on a replaced arrangement without keeping the old one to undo to", () => {
    const join = geoStimulus<ArrangePiecesStimulus>("arrange_join");
    const onChange = vi.fn();
    const view = renderWithStrata(<ArrangePiecesBoard stimulus={join} onChange={onChange} />);
    fireEvent.keyDown(view.container.querySelector('[data-piece="t-1"]')!, { key: "r" });
    const poses = join.pieces!.map((p, i) => ({
      piece: p.id,
      at: [1400, 100 + i * 200] as const,
      turn: 0,
      flip: false,
    }));
    view.rerender(<ArrangePiecesBoard stimulus={join} onChange={onChange} value={{ attempts: [{ poses }] }} />);
    expect(screen.getByRole("button", { name: "Undo" })).toHaveProperty("disabled", true);
    const width = Number(
      screen
        .getByRole("group", { name: /Work area/ })
        .getAttribute("viewBox")!
        .split(" ")[2],
    );
    expect(width).toBeGreaterThan(1400);
  });

  it("sends the layout for a restored join with nothing kept", () => {
    const onSubmit = vi.fn();
    renderWithStrata(
      <ArrangePiecesBoard
        stimulus={geoStimulus<ArrangePiecesStimulus>("arrange_join")}
        value={{ attempts: [] }}
        onSubmit={onSubmit}
      />,
    );
    press("Check");
    expect(last<{ attempts: unknown[] }>(onSubmit).attempts).toHaveLength(1);
  });

  it("ignores keys on a locked piece", () => {
    const join = geoStimulus<ArrangePiecesStimulus>("arrange_join");
    const onChange = vi.fn();
    const view = renderWithStrata(<ArrangePiecesBoard stimulus={join} onChange={onChange} disabled />);
    fireEvent.keyDown(view.container.querySelector('[data-piece="t-1"]')!, { key: "r" });
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("basket", () => {
  const stimulus: BasketStimulus = {
    kind: "basket_additions",
    prompt: "Shop",
    items: [{ id: "fruit:apple", art: "apple", p: 3 }],
    boxes: [{ id: "box:1", total: 6 }],
  };

  it("takes ids with colons and keeps a blank number in its place", () => {
    const onChange = vi.fn();
    renderWithStrata(<BasketAdditionsBoard stimulus={stimulus} onChange={onChange} />);
    press("apple, 3p");
    press("Put it in box 1");
    expect(last<Record<string, { items: string[] }>>(onChange)["box:1"]!.items).toEqual(["fruit:apple"]);
    press("Take apple out of Box 1");
    expect(last<Record<string, { items: string[] }>>(onChange)["box:1"]!.items).toEqual([]);
    type("Box 1, number 2", "70");
    expect(box("Box 1, number 1").value).toBe("");
    type("Box 1, number 1", "20");
    type("Box 1, number 1", "");
    expect(box("Box 1, number 2").value).toBe("70");
    expect(last<Record<string, { terms: number[] }>>(onChange)["box:1"]!.terms).toEqual([70]);
  });
});

describe("tally", () => {
  const stimulus = listStimulus<ChanceListsStimulus>("tally");
  const name = `${stimulus.rows![0]!.label}`;
  const marks = () => {
    const svg = screen.getByRole("img", { name: `${name}: tally marks` });
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 700 }) as DOMRect;
    return svg;
  };
  const xs = () => [...marks().querySelectorAll("line")].map((l) => l.getAttribute("x1"));

  it("rubs a mark anywhere along it and stamps the next where there is room", () => {
    renderWithStrata(<ChanceListsBoard stimulus={stimulus} />);
    press(`${name}: add one mark`);
    press(`${name}: add one mark`);
    press(`${name}: add one mark`);
    const [first, second, third] = xs();
    press(`${name}: rub out`);
    fireEvent.pointerDown(marks(), at(Number(second), 300));
    expect(xs()).toEqual([first, third]);
    press(`${name}: rub out`);
    press(`${name}: add one mark`);
    expect(xs()).toEqual([first, third, second]);
  });

  it("drops a stroke the board locked on", () => {
    const onChange = vi.fn();
    const view = renderWithStrata(<ChanceListsBoard stimulus={stimulus} onChange={onChange} />);
    fireEvent.pointerDown(marks(), at(100, 100));
    view.rerender(<ChanceListsBoard stimulus={stimulus} onChange={onChange} disabled />);
    fireEvent.pointerUp(marks(), at(100, 500));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("shows a saved list of steps as the strip it says", () => {
    renderWithStrata(
      <ChanceListsBoard stimulus={listStimulus<ChanceListsStimulus>("sequence")} value={{ ways: [[1, 2]] }} />,
    );
    expect(box("Line 1, size of block 1").value).toBe("1");
    expect(box("Line 1, size of block 2").value).toBe("2");
  });
});

it("overtypes a crossword square wherever the caret is", () => {
  const onChange = vi.fn();
  renderWithStrata(
    <NumberCrosswordBoard stimulus={listStimulus<CrosswordStimulus>("crossword")} onChange={onChange} />,
  );
  const square = screen.getAllByRole<HTMLInputElement>("textbox")[0]!;
  fireEvent.change(square, { target: { value: "6" } });
  fireEvent.change(square, { target: { value: "96" } });
  expect(square.value).toBe("9");
});

it("offers no handwriting for a shape that was taken off", () => {
  renderWithStrata(<ProductPuzzlesBoard stimulus={listStimulus<ProductPuzzleStimulus>("shapes")} />);
  press(/^Row 2, column 2/);
  press(/^Row 2, column 3/);
  fireEvent.focus(box("Shape 1, number 1"));
  press("Take off shape 1");
  press("Write by hand");
  expect(screen.getByText("Choose a box, then write.")).toBeTruthy();
});

describe("drawing a route", () => {
  const nodes = [
    { id: "a", x: 100, y: 100, label: "A" },
    { id: "b", x: 900, y: 100, label: "B" },
  ];
  const draw = (disabled: boolean, onStep: (id: string) => void) => (
    <RouteNet label="Way" nodes={nodes} edges={[{ a: "a", b: "b" }]} path={[]} disabled={disabled} onStep={onStep} />
  );

  it("keeps the place it was drawn from, and stops when the board locks", () => {
    const onStep = vi.fn();
    const view = renderWithStrata(draw(false, onStep));
    const map = screen.getByRole("group", { name: "Way: map" });
    map.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 1000 }) as DOMRect;
    fireEvent.pointerDown(map, at(100, 100));
    fireEvent.pointerMove(map, at(900, 100));
    expect(onStep.mock.calls.flat()).toEqual(["a", "b"]);
    fireEvent.pointerUp(map, at(900, 100));
    onStep.mockClear();
    fireEvent.pointerDown(map, at(100, 100));
    view.rerender(draw(true, onStep));
    fireEvent.pointerMove(map, at(900, 100));
    expect(onStep).not.toHaveBeenCalled();
  });
});

it("restores a sign sentence without moving a printed sign into a gap", () => {
  const stimulus: TimesStimulus = {
    kind: "equation_from_picture",
    mode: "times",
    task: "signs",
    instruction: "Signs",
    tiles: ["1", "2", "3", "−", "="],
    slots: [{ template: ["_", "−", "_", "=", "_"] }],
  };
  renderWithStrata(<EquationFromPictureBoard stimulus={stimulus} value={{ lines: [["3", "−", "2", "=", "1"]] }} />);
  expect(screen.getByRole("button", { name: /gap 1: 3$/ })).toBeTruthy();
  expect(screen.getByRole("button", { name: /gap 2: 2$/ })).toBeTruthy();
  expect(screen.getByRole("button", { name: /gap 3: 1$/ })).toBeTruthy();
});

describe("sounds", () => {
  function audio(state: string, resume: () => Promise<void>) {
    const sources: { onended: (() => void) | null }[] = [];
    class Node {
      onended: (() => void) | null = null;
      frequency = { value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() };
      gain = { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() };
      Q = { value: 0 };
      connect = (next: Node) => next;
      start = () => void sources.push(this);
      stop = vi.fn();
    }
    class Audio {
      state = state;
      resume = resume;
      currentTime = 0;
      sampleRate = 100;
      destination = new Node();
      createOscillator = () => new Node();
      createGain = () => new Node();
      createBiquadFilter = () => new Node();
      createBufferSource = () => new Node();
      createBuffer = (_: number, n: number) => ({ getChannelData: () => new Float32Array(n) });
    }
    vi.stubGlobal("AudioContext", Audio);
    return sources;
  }

  // The module keeps one context, so each state is asked of a fresh copy of it.
  const fresh = async () => {
    vi.resetModules();
    return (await import("../../src/lib/sound-effects")).playSounds;
  };

  it("is over when the last source ends, not before", async () => {
    vi.useFakeTimers();
    const sources = audio("running", () => Promise.resolve());
    const play = await fresh();
    const end = vi.fn();
    play("clap", [0], end);
    act(() => void vi.advanceTimersByTime(1000));
    expect(end).not.toHaveBeenCalled();
    for (const s of sources) s.onended?.();
    expect(end).toHaveBeenCalledOnce();
  });

  it("fails when the audio never starts", async () => {
    vi.useFakeTimers();
    audio("suspended", () => new Promise(() => {}));
    const play = await fresh();
    const [end, fail] = [vi.fn(), vi.fn()];
    play("knock", [0], end, fail);
    vi.advanceTimersByTime(3000);
    expect(fail).toHaveBeenCalledOnce();
    expect(end).not.toHaveBeenCalled();
  });
});
