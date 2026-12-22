import { act, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi, onTestFinished } from "vite-plus/test";
import { CalendarDaysBoard } from "../../src/components/calendar-days";
import { ComparisonCountBoard } from "../../src/components/comparison-count";
import { InequalitySetBoard } from "../../src/components/inequality-set";
import { countingOrder, PositionOrdinalBoard } from "../../src/components/position-ordinal";
import { audit } from "../../stories/fixtures/mep-audit";
import { position } from "../../stories/fixtures/picture-questions";
import { renderWithStrata } from "../../src/testing";

// What the audit of five MEP specs added: the feedback walks and pictures, and the drag and stroke gestures.

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const last = (fn: ReturnType<typeof vi.fn>) => fn.mock.calls.at(-1)![0];
const wrong = { correct: false, score: 0 };
const tick = (steps: number) => act(() => void vi.advanceTimersByTime(700 * steps));
const steps = () => [...document.querySelectorAll("[data-step]")].map((e) => Number(e.getAttribute("data-step")));

/** jsdom has no layout: give the named elements boxes, then drag from one to another. */
function drag(from: HTMLElement, to: HTMLElement, far = 100) {
  const box = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const x = this === to ? far : -1000;
    return { left: x - 5, right: x + 5, top: -5, bottom: 5, width: 10, height: 10, x, y: 0 } as DOMRect;
  });
  const at = { pointerId: 1, isPrimary: true, button: 0 };
  fireEvent.pointerDown(from, { ...at, clientX: 0, clientY: 0 });
  fireEvent(window, new PointerEvent("pointermove", { ...at, clientX: far, clientY: 0 }));
  fireEvent(window, new PointerEvent("pointerup", { ...at, clientX: far, clientY: 0 }));
  box.mockRestore();
}

afterEach(() => vi.useRealTimers());

describe("calendar feedback", () => {
  it("steps round the wheel a day at a time and says where it wraps", () => {
    vi.useFakeTimers();
    renderWithStrata(<CalendarDaysBoard stimulus={audit.wrap} verdict={wrong} />);
    expect(steps()).toEqual([1]);
    tick(1);
    expect(steps().sort()).toEqual([1, 2]);
    expect(screen.getByText("Sunday goes round to Monday.")).toBeInTheDocument();
    const ring = screen.getByRole("list", { name: "Days of the week" });
    expect(within(ring).getByText("Sunday").querySelector("[data-step]")).toHaveTextContent("1");
  });

  it("shows nothing before a verdict or for an open question", () => {
    renderWithStrata(<CalendarDaysBoard stimulus={audit.wrap} />);
    expect(steps()).toEqual([]);
  });

  it("numbers each counted day of a span, not the ends", () => {
    vi.useFakeTimers();
    renderWithStrata(<CalendarDaysBoard stimulus={audit.span} verdict={wrong} />);
    tick(10);
    expect(steps()).toEqual([1, 2, 3, 4]);
  });

  it("draws every month of a shown year", () => {
    renderWithStrata(<CalendarDaysBoard stimulus={audit.year} />);
    expect(screen.getAllByRole("table")).toHaveLength(12);
  });

  it("takes several days for the weekend and logs a submit", () => {
    const onSubmit = vi.fn();
    renderWithStrata(<CalendarDaysBoard stimulus={audit.weekend} onSubmit={onSubmit} />);
    click("Day Saturday");
    click("Day Sunday");
    click("Check");
    expect(last(onSubmit).answer).toEqual(["Saturday", "Sunday"]);
    expect(last(onSubmit).events.at(-1).type).toBe("submit");
  });

  it("drags days into order", () => {
    const onChange = vi.fn();
    renderWithStrata(<CalendarDaysBoard stimulus={audit.order} onChange={onChange} />);
    drag(screen.getByRole("button", { name: "Monday" }), screen.getByRole("button", { name: "Place 1: empty" }));
    expect(last(onChange).answer).toEqual(["Monday", "", ""]);
  });

  it("treats a stroke under 3 mm as a tap", () => {
    const onChange = vi.fn();
    renderWithStrata(<CalendarDaysBoard stimulus={audit.order} onChange={onChange} />);
    drag(screen.getByRole("button", { name: "Monday" }), screen.getByRole("button", { name: "Place 1: empty" }), 10);
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("comparison feedback and gestures", () => {
  it("counts one by one, across pictures", () => {
    vi.useFakeTimers();
    renderWithStrata(<ComparisonCountBoard stimulus={audit.total} verdict={wrong} />);
    tick(10);
    expect(document.querySelectorAll("[data-number]")).toHaveLength(5);
    expect(document.querySelector('[data-number="5"]')).not.toBeNull();
    expect(screen.getByText("3 more to make 8.")).toBeInTheDocument();
  });

  it("pairs the sides off and names what is left over", () => {
    vi.useFakeTimers();
    renderWithStrata(<ComparisonCountBoard stimulus={audit.compare} verdict={wrong} />);
    tick(5);
    const figure = screen.getByRole("figure", { name: "Paired up" });
    expect(figure.querySelectorAll("[data-unpaired]")).toHaveLength(2);
    expect(within(figure).getByRole("status")).toHaveTextContent("2 of the apple have no partner.");
  });

  it("turns each sign's wide opening to the larger number", () => {
    renderWithStrata(<ComparisonCountBoard stimulus={audit.signs} verdict={wrong} />);
    expect(document.querySelector("svg[data-wide]")).toHaveAttribute("data-wide", "right");
    expect(screen.getByText("The wide opening faces 5, the car.")).toBeInTheDocument();
  });

  it("lines up the starts of lengths", () => {
    renderWithStrata(<ComparisonCountBoard stimulus={audit.lengths} verdict={wrong} />);
    expect(screen.getByText("The starts are lined up.")).toBeInTheDocument();
  });

  it("makes a set by dragging and tapping, and takes things back", async () => {
    const onChange = vi.fn();
    renderWithStrata(<ComparisonCountBoard stimulus={audit.make} onChange={onChange} />);
    drag(screen.getByRole("button", { name: "Add a ball" }), screen.getByRole("group", { name: "Your set: 0" }));
    expect(last(onChange)).toEqual({ n: 1 });
    // The click a browser sends after a drop is ignored; the next real tap comes later.
    await new Promise((done) => setTimeout(done, 1));
    click("Add a ball");
    expect(last(onChange)).toEqual({ n: 2 });
    click("Take out ball 1");
    expect(last(onChange)).toEqual({ n: 1 });
  });

  it("chooses a set when that is the question", () => {
    const onChange = vi.fn();
    renderWithStrata(<ComparisonCountBoard stimulus={{ ...audit.make, choose: true }} onChange={onChange} />);
    click("ball");
    expect(last(onChange)).toEqual({ n: 3 });
  });

  it("joins groups by dragging one onto another, once", () => {
    const onChange = vi.fn();
    renderWithStrata(<ComparisonCountBoard stimulus={audit.match} onChange={onChange} />);
    drag(screen.getByRole("button", { name: "ball" }), screen.getByRole("button", { name: "duck" }));
    expect(last(onChange)).toEqual({ pairs: [["ball", "duck"]] });
    expect(document.querySelectorAll("[data-join-line]")).toHaveLength(1);
  });

  it("draws the colour an item says", () => {
    renderWithStrata(<ComparisonCountBoard stimulus={audit.colours} />);
    expect(document.querySelector('[fill*="red"], [class*="red"]')).not.toBeNull();
  });
});

describe("position feedback", () => {
  it("counts from the end the question names", () => {
    expect(countingOrder(audit.nth)).toEqual(["d", "c", "b", "a"]);
    vi.useFakeTimers();
    renderWithStrata(<PositionOrdinalBoard stimulus={audit.nth} verdict={wrong} />);
    tick(1);
    expect(steps().sort()).toEqual([1, 2]);
    tick(5);
    expect(steps().sort()).toEqual([1, 2, 3, 4]);
  });

  it("walks between, beside, ahead, behind and to the side from the named one", () => {
    const at = (op: string, ref: string[], direction: string | null = null) =>
      countingOrder({ ...audit.nth, op, ask: { from: null, ref, direction, filter: null, picks: [] } });
    expect(at("between", ["a", "d"])).toEqual(["b", "c"]);
    expect(at("beside", ["a"])).toEqual(["b"]);
    expect(at("ahead", ["c"])).toEqual(["b", "a"]);
    expect(at("behind", ["d"])).toEqual([]);
    expect(at("relative", ["b"], "right")).toEqual(["c", "d"]);
  });

  it("marks a figure's own hands, mirrored when it faces the learner", () => {
    renderWithStrata(<PositionOrdinalBoard stimulus={audit.hands} />);
    expect(screen.getByRole("img", { name: "own left hand on the right of the picture" })).toBeInTheDocument();
  });
});

describe("seats", () => {
  it("puts each sitter's left toward the next seat clockwise", () => {
    renderWithStrata(<PositionOrdinalBoard stimulus={position.seats!} />);
    const sides = screen.getAllByRole("img", { name: /own left hand/ }).map((e) => e.getAttribute("aria-label"));
    expect(sides.map((s) => s!.split(" on the ")[1]!.split(" ")[0])).toEqual(["right", "bottom", "left", "top"]);
  });
});

describe("inequality feedback and gestures", () => {
  it("asks a false statement back with the numbers in", () => {
    renderWithStrata(<InequalitySetBoard stimulus={audit.lessThan} value={{ values: { a: 5 } }} verdict={wrong} />);
    expect(screen.getByText("Is 5 less than 4?")).toBeInTheDocument();
  });

  it("weighs the numbers on the balance", () => {
    renderWithStrata(<InequalitySetBoard stimulus={audit.balance} value={{ values: { a: 9 } }} />);
    expect(screen.getByRole("img", { name: /A balance/ })).toHaveAttribute("data-down", "left");
  });

  it("says some are missing or one does not fit, and shows the set on the third wrong try", () => {
    const view = renderWithStrata(<InequalitySetBoard stimulus={audit.all} value={{ set: { n: [10] } }} />);
    const judge = (set: number[], verdict: typeof wrong | null) =>
      view.rerender(<InequalitySetBoard stimulus={audit.all} value={{ set: { n: set } }} verdict={verdict} />);
    judge([10], wrong);
    expect(screen.getByText("Some are missing.")).toBeInTheDocument();
    judge([9], null);
    judge([9], wrong);
    expect(screen.getByText("One of these does not fit.")).toBeInTheDocument();
    expect(screen.queryByText(/They are/)).toBeNull();
    judge([9], null);
    judge([9], wrong);
    expect(screen.getByText("They are: 10, 11, 12.")).toBeInTheDocument();
  });

  it("drags a counter into its pot", () => {
    const onChange = vi.fn();
    renderWithStrata(<InequalitySetBoard stimulus={audit.pots} onChange={onChange} />);
    drag(
      screen.getByRole("button", { name: "Drag a counter to a" }),
      document.querySelector<HTMLElement>('[data-shape="pots"]')!,
    );
    expect(last(onChange).values).toEqual({ a: 1 });
  });

  it("colours counters with one stroke", () => {
    const onChange = vi.fn();
    renderWithStrata(
      <InequalitySetBoard stimulus={audit.colouring} value={{ values: { a: 4 } }} onChange={onChange} />,
    );
    const counter = (i: number) => screen.getByRole("button", { name: `Colour counter ${i} of a` });
    // jsdom has no `elementFromPoint` to spy on: put one in, and take it out again.
    const before = document.elementFromPoint;
    onTestFinished(() => void (document.elementFromPoint = before));
    document.elementFromPoint = () => counter(3);
    fireEvent.pointerDown(counter(1), { pointerId: 1 });
    fireEvent.pointerMove(counter(1), { pointerId: 1 });
    expect(last(onChange).coloured).toEqual({ a: 3 });
  });
});
