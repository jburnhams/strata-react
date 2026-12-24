import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import type { GeoResponse } from "../../src/components/geo-sheet";
import { RulerBoard, type RulerStimulus } from "../../src/components/ruler-board";
import { renderWithStrata } from "../../src/testing";
import rounds from "../../stories/fixtures/ruler-rounds.json";

// Rounds built by strata-python (authored `strata.maths.ruler@1` questions).
type Name = keyof typeof rounds;
const stimulus = (name: Name) => rounds[name].stimulus as unknown as RulerStimulus;
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const type = (name: string, text: string) =>
  fireEvent.change(screen.getByRole("textbox", { name }), { target: { value: text } });

function board(name: Name, art?: (id: string) => string | undefined) {
  const onChange = vi.fn();
  const view = renderWithStrata(
    <RulerBoard stimulus={stimulus(name)} onChange={onChange} onSubmit={() => {}} art={art} />,
  );
  const last = () => onChange.mock.calls.at(-1)![0] as GeoResponse;
  const events = () => last().events.map(({ seq: _seq, t: _t, ...e }) => e);
  return { ...view, onChange, last, events };
}

/** A sheet 1000px wide at the page's corner, so client and scene units agree. */
function sheet() {
  const svg = screen.getByRole("group", { name: /Ruler sheet/ });
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 700 }) as DOMRect;
  const at = (p: readonly [number, number]) => ({
    clientX: p[0],
    clientY: p[1],
    pointerId: 1,
    button: 0,
    pointerType: "mouse",
  });
  return {
    tap(p: readonly [number, number]) {
      fireEvent.pointerDown(svg, at(p));
      fireEvent.pointerUp(svg, at(p));
    },
    drag(a: readonly [number, number], b: readonly [number, number], on: Element = svg) {
      fireEvent.pointerDown(on, at(a));
      fireEvent.pointerMove(on, at([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]));
      fireEvent.pointerUp(on, at(b));
    },
  };
}

describe("authored ruler questions", () => {
  it("sends each box as typed, with its unit printed and its choices picked", () => {
    const b = board("measure");
    type("Answer 1, in cm", "7");
    type("Answer 2, in cm", "40 mm");
    type("All the way round", "22 cm");
    type("Shape of the bed", "rectangle");
    fireEvent.change(screen.getByRole("combobox", { name: "The longer side" }), { target: { value: "7 cm" } });
    expect(b.last().inputs).toEqual({ long: "7", short: "40 mm", round: "22 cm", shape: "rectangle", longer: "7 cm" });
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });

  it("hides the ruler and the other boxes until the estimate is locked", () => {
    const b = board("estimate");
    expect(b.container.querySelector("[data-ruler]")).toBeNull();
    expect(screen.queryByRole("textbox", { name: /Trail measured/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Check" })).toBeNull();
    for (const bad of ["12 mm", "1.2.3", "0x10"]) {
      type("Estimate: Trail, in cm", bad);
      expect(screen.getByRole("button", { name: "Lock my estimates" }).hasAttribute("disabled")).toBe(true);
    }
    type("Estimate: Trail, in cm", "12");
    press("Lock my estimates");
    expect(b.events()).toEqual([{ type: "estimate", line: "guess", value: 12 }]);
    expect(b.container.querySelector("[data-ruler]")).not.toBeNull();
    type("Trail measured, in cm", "15");
    expect(b.last().inputs).toEqual({ trail: "15" });
  });

  it("draws in each band, ticks, and writes the length", () => {
    const b = board("lines");
    const s = sheet();
    s.drag([100, 100], [400, 100]);
    s.drag([100, 500], [700, 500]);
    s.tap([200, 102]);
    s.tap([300, 98]);
    // Line B takes no ticks.
    s.tap([300, 500]);
    type("Length of Line A, in mm", "60");
    type("Length of Line B, in cm", "12");
    expect(b.events().map((e) => e.type)).toEqual(["stroke", "stroke", "tick", "tick"]);
    expect(b.last().inputs).toEqual({ "len.a": "60", "len.b": "12" });
    // A tap on a tick takes it away, and Undo brings it back.
    s.tap([200, 100]);
    expect(b.events()).toHaveLength(3);
    press("Undo");
    expect(b.events()).toHaveLength(4);
  });

  it("colours a printed strip in the chosen colours", () => {
    const b = board("strip");
    const s = sheet();
    expect(screen.queryByRole("radio", { name: "black" })).toBeNull();
    for (const [ink, from, to] of [
      ["yellow", 100, 200],
      ["green", 200, 450],
      ["red", 450, 900],
    ] as const) {
      fireEvent.click(screen.getByRole("radio", { name: ink }));
      s.drag([from, 352], [to, 348]);
    }
    expect(b.events().map((e) => e.ink)).toEqual(["yellow", "green", "red"]);
  });

  it("stamps, moves a stamp and joins the two", () => {
    const b = board("stamps");
    const s = sheet();
    s.tap([300, 300]);
    fireEvent.click(screen.getByRole("radio", { name: "daisy" }));
    s.tap([660, 300]);
    s.drag([660, 300], [630, 300], b.container.querySelector('[data-stamp="daisy"]')!);
    s.drag([630, 300], [650, 300], b.container.querySelector('[data-stamp="daisy"]')!);
    expect(b.events()).toEqual([
      { type: "place", object: "tulip", at: [300, 300] },
      { type: "place", object: "daisy", at: [650, 300] },
    ]);
    fireEvent.click(screen.getByRole("radio", { name: "Line" }));
    s.drag([305, 296], [645, 304]);
    expect(b.events().at(-1)).toEqual({ type: "segment", a: [300, 300], b: [650, 300] });
    type("Tulip to daisy, in cm", "7");
    expect(b.last().inputs).toEqual({ apart: "7" });
    // Start again can be taken back.
    press("Start again");
    expect(b.events()).toEqual([]);
    press("Undo");
    expect(b.events()).toHaveLength(3);
  });

  it("puts a tick on the figure's line and takes it off again", () => {
    const b = board("ribbon");
    const s = sheet();
    s.tap([281, 167]);
    expect(b.events()).toEqual([{ type: "tick", at: [281, 160] }]);
    s.tap([280, 160]);
    expect(b.events()).toEqual([]);
    s.tap([280, 156]);
    expect(b.events()).toEqual([{ type: "tick", at: [280, 160] }]);
  });

  it("draws the app's picture, or the lines it would have drawn without one", () => {
    const without = board("picture");
    expect(without.container.querySelector("[data-path]")).not.toBeNull();
    without.unmount();
    const { container } = board("picture", () => "pencil.svg");
    expect(container.querySelector("[data-picture]")!.getAttribute("href")).toBe("pencil.svg");
    expect(container.querySelector("[data-path]")).toBeNull();
    expect(screen.getByText("A pencil lying flat")).not.toBeNull();
  });

  it("gives boxes only to the sides asked for, and marks what is wrong", () => {
    board("perimeter");
    expect(screen.queryByRole("textbox", { name: "A side 3" })).toBeNull();
    expect(screen.getByRole("textbox", { name: "A side 2" })).not.toBeNull();
    const { container } = renderWithStrata(
      <RulerBoard
        stimulus={stimulus("lines")}
        verdict={{ correct: false, score: 0, highlight: ["ticks.a", "len.b"] }}
      />,
    );
    expect(container.querySelectorAll("[data-wrong]")).toHaveLength(1);
    expect(screen.getByRole("textbox", { name: /Length of Line B/ }).getAttribute("aria-invalid")).toBe("true");
  });
});
