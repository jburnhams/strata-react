import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { CalendarDaysBoard, type CalendarDaysStimulus } from "../../src/components/calendar-days";
import { ClockSetBoard, type ClockSetStimulus } from "../../src/components/clock-set";
import { CubeBuildBoard, cubePicture, type CubesStimulus } from "../../src/components/cube-build";
import { GuessBoard, type GuessView } from "../../src/components/guess-board";
import {
  applyNumberLineEvent,
  emptyNumberLineResponse,
  NumberLineMarkingBoard,
  replayNumberLineEvents,
  type NumberLineEvent,
  type NumberLineMarkingStimulus,
} from "../../src/components/number-line-marking";
import { PathCountBoard, type PathCountStimulus } from "../../src/components/path-count";
import { replayRodEvents, RodBuildBoard, type RodsResponse, type RodsStimulus } from "../../src/components/rod-build";
import { numberWord } from "../../src/lib/number-words";
import { renderWithStrata } from "../../src/testing";
import rounds from "../../stories/fixtures/five-rounds.json";

// Rounds built by strata-python (stimulus and the generator's own right answer).
const round = <T,>(name: keyof typeof rounds) => rounds[name].stimulus as unknown as T;
const tap = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const type = (name: string, text: string) =>
  fireEvent.change(screen.getByRole("textbox", { name }), { target: { value: text } });
const last = (fn: ReturnType<typeof vi.fn>) => fn.mock.calls.at(-1)![0] as unknown;
const nl = (name: keyof typeof rounds) => round<NumberLineMarkingStimulus>(name);

describe("number-line drawing", () => {
  it("hops unequal jumps and takes any one off", () => {
    const onChange = vi.fn();
    renderWithStrata(<NumberLineMarkingBoard stimulus={nl("number_line_jumps_of_unequal_size")} onChange={onChange} />);
    tap("Line 1, number ten");
    tap("Line 1, number twelve");
    expect(last(onChange)).toEqual(rounds.number_line_jumps_of_unequal_size.answer);
    tap("Remove jump 7 to 10");
    expect(last(onChange)).toEqual({ jumps: [[[10, 12]]] });
  });

  it("asks only the asked ticks, as an object per line", () => {
    const onChange = vi.fn();
    const stimulus = nl("number_line_label_asked_ticks");
    const { container } = renderWithStrata(<NumberLineMarkingBoard stimulus={stimulus} onChange={onChange} />);
    expect(container.querySelectorAll("[data-box]")).toHaveLength(5);
    expect(container.querySelectorAll("[data-picture]")).toHaveLength(3);
    for (const tick of [3, 8, 10, 15, 20]) {
      tap(
        new RegExp(
          `Line 1, number ${["three", "eight", "ten", "fifteen", "twenty"][[3, 8, 10, 15, 20].indexOf(tick)]}$`,
        ),
      );
      type(`Number for mark ${tick + 1} on line 1`, String(tick));
    }
    expect(last(onChange)).toEqual(rounds.number_line_label_asked_ticks.answer);
  });

  it("joins pairs by tapping two numbers and takes one off", () => {
    const onChange = vi.fn();
    renderWithStrata(<NumberLineMarkingBoard stimulus={nl("number_line_join_pairs")} onChange={onChange} />);
    tap("Line 1, number one");
    tap("Line 1, number nine");
    expect(last(onChange)).toEqual({ joins: [[1, 9]] });
    tap("Remove pair 1 to 9");
    expect(last(onChange)).toEqual({ joins: [] });
  });

  it("lays steps and records the typed counts", () => {
    const onChange = vi.fn();
    const onSubmit = vi.fn();
    const stimulus = nl("number_line_steps");
    const { container } = renderWithStrata(
      <NumberLineMarkingBoard stimulus={stimulus} onChange={onChange} onSubmit={onSubmit} />,
    );
    tap(/Lay a step for cockerel/);
    tap(/Lay a step for cockerel/);
    tap("Take a step back for cockerel");
    expect(container.querySelectorAll("[data-step]")).toHaveLength(1);
    type("Steps for cockerel", "6");
    type("Steps for duck", "12");
    tap("Check");
    expect(last(onSubmit)).toEqual({ steps: { cockerel: 1 }, answers: { cockerel: 6, duck: 12 } });
  });

  it("replays the recorded events into the same response", () => {
    const stimulus = nl("number_line_join_pairs");
    const event = (seq: number, action: NumberLineEvent["action"], value: number, item: string): NumberLineEvent => ({
      seq,
      t_ms: seq,
      pointer: "touch",
      action,
      target: { line: 0, value },
      item,
    });
    const events = [event(1, "join", 9, "1"), event(2, "join", 8, "2"), event(3, "unjoin", 9, "1")];
    expect(replayNumberLineEvents(stimulus, events)).toEqual({ joins: [[2, 8]] });
    expect(applyNumberLineEvent(stimulus, emptyNumberLineResponse(stimulus), event(1, "join", 3, "3"))).toEqual({
      joins: [],
    });
  });
});

describe("ClockSetBoard", () => {
  const stimulus = round<ClockSetStimulus>("clock_set_to_9");
  it("moves only the short hand at whole hours and confirms with Done", () => {
    const onSubmit = vi.fn();
    renderWithStrata(<ClockSetBoard stimulus={stimulus} onSubmit={onSubmit} />);
    const hour = screen.getByRole("slider", { name: "Hour hand" });
    expect(screen.getByRole("slider", { name: "Minute hand" })).toHaveAttribute("aria-disabled", "true");
    for (let i = 0; i < 3; i++) fireEvent.keyDown(hour, { key: "PageDown" });
    tap("Done");
    const sent = last(onSubmit) as { hour: number; minute: number; events: { type: string }[] };
    expect([sent.hour, sent.minute]).toEqual([3, 0]);
    expect(sent.events.map((e) => e.type)).toEqual(["set", "set", "set", "done"]);
  });
});

describe("calendar ops", () => {
  const cal = (name: keyof typeof rounds) => round<CalendarDaysStimulus>(name);
  it("shows the year for a date it must not mark and takes a weekday", () => {
    const onSubmit = vi.fn();
    renderWithStrata(<CalendarDaysBoard stimulus={cal("calendar_weekday_of")} onSubmit={onSubmit} />);
    expect(screen.getByRole("table", { name: "June 2018" })).toBeInTheDocument();
    tap("Day Sunday");
    tap("Check");
    expect((last(onSubmit) as { answer: unknown }).answer).toBe("Sunday");
  });

  it("offers nothing until today is resolved", () => {
    renderWithStrata(<CalendarDaysBoard stimulus={cal("calendar_today")} onSubmit={() => {}} />);
    expect(screen.queryByRole("button", { name: "Check" })).toBeNull();
  });

  it("takes the date and weekday of today", () => {
    const onSubmit = vi.fn();
    renderWithStrata(<CalendarDaysBoard stimulus={cal("calendar_today_resolved")} onSubmit={onSubmit} />);
    tap("Day 3");
    tap("Month 6");
    for (const d of ["2", "0", "2", "6"]) tap(`Year ${d}`);
    expect(screen.getByRole("button", { name: "Check" })).toBeDisabled();
    tap("Day Wednesday");
    tap("Check");
    expect((last(onSubmit) as { answer: unknown }).answer).toEqual(rounds.calendar_today_resolved.answer!.answer);
  });
});

describe("GuessBoard", () => {
  const view = (name: keyof typeof rounds) => round<{ view: GuessView }>(name).view;
  it("asks, crosses out the whole set and guesses only after I know", () => {
    const onAction = vi.fn();
    renderWithStrata(<GuessBoard view={{ ...view("guess_a_number"), crossed: [1] }} onAction={onAction} />);
    tap("Is it odd?");
    expect(last(onAction)).toMatchObject({ type: "ask", value: ["odd"], turn: 1 });
    tap("Is it less than …?");
    tap("5");
    expect(last(onAction)).toMatchObject({ type: "ask", value: ["lt", 5] });
    tap("2");
    expect(last(onAction)).toMatchObject({ type: "mark", value: [1, 2] });
    tap("1, crossed out");
    expect(last(onAction)).toMatchObject({ type: "mark", value: [2] });
    tap("I know");
    tap("3");
    expect(last(onAction)).toMatchObject({ type: "guess", value: [3] });
  });

  it("asks about shapes and says the answer", () => {
    const onAction = vi.fn();
    const base = view("guess_a_shape");
    renderWithStrata(
      <GuessBoard
        view={{ ...base, turn_number: 2, events: [{ type: "ask", value: ["colour", "blue"], answer: true }] }}
        onAction={onAction}
      />,
    );
    expect(screen.getByText("Is it blue? Yes.")).toBeInTheDocument();
    tap("Which shape?");
    tap("Is it a circle?");
    expect(last(onAction)).toMatchObject({ type: "ask", value: ["shape", "circle"] });
  });
});

describe("routes", () => {
  it("fills where each walker comes out from its trace, and lets it be changed", () => {
    const onSubmit = vi.fn();
    const stimulus = round<PathCountStimulus>("path_count_exits");
    renderWithStrata(<PathCountBoard stimulus={stimulus} onSubmit={onSubmit} />);
    const answer = rounds.path_count_exits.answer as { exits: Record<string, string> };
    const at = (id: string) => document.querySelector<HTMLElement>(`[aria-label="Map"] [data-node="${id}"]`)!;
    fireEvent.click(at("s0"), { detail: 0 });
    fireEvent.click(at("g0"), { detail: 0 });
    for (const [start, goal] of Object.entries(answer.exits)) {
      const group = screen.getByRole("group", {
        name: `Where Start ${stimulus.starts.indexOf(start) + 1} comes out`,
      });
      fireEvent.click(group.querySelectorAll("button")[stimulus.goals.indexOf(goal)]!);
    }
    tap("Check");
    expect(last(onSubmit)).toMatchObject({ exits: answer.exits, paths: [["s0", "g0"]] });
  });

  it("keeps two different ways that add up", () => {
    const onSubmit = vi.fn();
    const stimulus = round<PathCountStimulus>("path_count_different_ways");
    renderWithStrata(<PathCountBoard stimulus={stimulus} onSubmit={onSubmit} />);
    const walk = (ids: string[]) => {
      for (const id of ids)
        fireEvent.click(document.querySelector(`[aria-label="Map"] [data-node="${id}"]`)!, { detail: 0 });
    };
    walk(["s", "a", "m", "e", "g"]);
    walk(["s", "a", "m", "e", "g"]);
    expect(screen.getByText("You drew that one already.")).toBeInTheDocument();
    tap("Clear");
    walk(["s", "b", "m", "d", "g"]);
    tap("Check");
    expect(last(onSubmit)).toMatchObject({
      paths: [
        ["s", "a", "m", "e", "g"],
        ["s", "b", "m", "d", "g"],
      ],
    });
  });
});

describe("RodBuildBoard", () => {
  const stimulus = round<RodsStimulus>("build_with_rods");
  it("lays, repaints, takes off and logs events that replay", () => {
    const onSubmit = vi.fn();
    renderWithStrata(<RodBuildBoard stimulus={stimulus} onSubmit={onSubmit} />);
    const slot = (id: string) => document.querySelector(`[data-slot="${id}"]`)!;
    fireEvent.click(slot("h-0-0"));
    tap(/blue rod/);
    fireEvent.click(slot("h-0-0"));
    fireEvent.click(slot("v-0-0"));
    fireEvent.click(slot("v-0-0"));
    tap("Undo");
    type("How many rods?", "2");
    tap("Check");
    const sent = last(onSubmit) as RodsResponse;
    expect(sent.sticks).toEqual([
      { slot: "h-0-0", colour: "blue" },
      { slot: "v-0-0", colour: "blue" },
    ]);
    expect(replayRodEvents(sent.events)).toEqual({ sticks: sent.sticks, inputs: sent.inputs });
  });
});

describe("CubeBuildBoard", () => {
  it("draws the same faces as the server", () => {
    const s = round<CubesStimulus>("cubes_copy");
    expect(
      cubePicture([
        [1, 2, 1],
        [0, 1, 0],
      ]),
    ).toEqual(s.picture);
  });

  it("stacks and removes cubes and sends the heights", () => {
    const onSubmit = vi.fn();
    renderWithStrata(<CubeBuildBoard stimulus={round<CubesStimulus>("cubes_from_top_view")} onSubmit={onSubmit} />);
    const cell = (r: number, c: number) => tap(new RegExp(`Row ${r}, column ${c},`));
    cell(1, 1);
    cell(1, 2);
    cell(1, 2);
    cell(1, 3);
    cell(2, 2);
    cell(2, 1);
    tap("Remove");
    cell(2, 1);
    tap("Check");
    expect(last(onSubmit)).toMatchObject({ heights: rounds.cubes_from_top_view.answer!.heights, total: 5 });
    const { events } = last(onSubmit) as { events: { action: string }[] };
    expect(events.map((e) => e.action)).toEqual([...Array<string>(6).fill("drop"), "remove", "check"]);
  });

  it("sends only the number for a count", () => {
    const onSubmit = vi.fn();
    renderWithStrata(<CubeBuildBoard stimulus={round<CubesStimulus>("cubes_count")} onSubmit={onSubmit} />);
    type("Number of cubes", "5");
    tap("Check");
    expect(last(onSubmit)).toEqual({ total: 5 });
  });
});

describe("long number lines", () => {
  afterEach(() => vi.useRealTimers());

  it("draws the printed jumps, takes the rest and a number for each landing", () => {
    const onChange = vi.fn();
    const stimulus = nl("number_line_printed_jumps_and_landings");
    const { container } = renderWithStrata(<NumberLineMarkingBoard stimulus={stimulus} onChange={onChange} />);
    expect(container.querySelectorAll("[data-given-arc]")).toHaveLength(3);
    expect(screen.queryByRole("button", { name: "Remove jump 0 to 50" })).toBeNull();
    for (const n of [200, 250, 300]) tap(`Line 1, number ${numberWord(n) ?? n}`);
    for (const [i, v] of ["200", "250", "300"].entries()) type(`Number for jump ${i + 1} on line 1`, v);
    expect(last(onChange)).toEqual(rounds.number_line_printed_jumps_and_landings.answer);
    // A jump taken off empties its box.
    tap("Remove jump 250 to 300");
    expect(last(onChange)).toEqual({
      jumps: [
        [
          [150, 200],
          [200, 250],
        ],
      ],
      labels: [{ "200": 200, "250": 250 }],
    });
  });

  it("joins cards to places between the ticks", () => {
    const onChange = vi.fn();
    renderWithStrata(<NumberLineMarkingBoard stimulus={nl("number_line_join_on_a_long_line")} onChange={onChange} />);
    for (const [card, n] of [
      ["1 ten + 9 units", 19],
      ["10 tens + 3 units", 103],
    ] as const) {
      tap(new RegExp(card.replace("+", "\\+")));
      tap(`Line 1, number ${numberWord(n) ?? n}`);
    }
    expect(last(onChange)).toEqual(rounds.number_line_join_on_a_long_line.answer);
  });

  it("magnifies without numbers, moves under a finger below the line and scrolls at an edge", () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    const { container } = renderWithStrata(
      <NumberLineMarkingBoard stimulus={nl("number_line_printed_jumps_and_landings")} onChange={onChange} />,
    );
    const surface = container.querySelector<HTMLElement>("[data-line]")!;
    const scroller = container.querySelector<HTMLElement>("[data-scroller]")!;
    const box = (width: number) => () =>
      ({ left: 0, top: 0, right: width, bottom: 100, width, height: 100 }) as DOMRect;
    surface.getBoundingClientRect = box(992);
    scroller.getBoundingClientRect = box(320);
    const at = (type: "pointerDown" | "pointerMove" | "pointerUp", clientX: number, clientY: number) =>
      fireEvent[type](surface, { clientX, clientY, pointerType: "touch", pointerId: 1 });
    at("pointerDown", 200, 90);
    at("pointerMove", 100, 90);
    at("pointerUp", 100, 90);
    expect(scroller.scrollLeft).toBe(100);
    expect(onChange).not.toHaveBeenCalled();
    // On the line a finger draws: the magnifier has no number, and the right-hand edge scrolls while held.
    at("pointerDown", 496, 55);
    expect(screen.getByRole("img", { name: "Magnified line" })).toBeDefined();
    expect(container.querySelector("[data-magnifier]")!.textContent).toBe("");
    at("pointerMove", 310, 40);
    const before = scroller.scrollLeft;
    act(() => vi.advanceTimersByTime(90));
    expect(scroller.scrollLeft).toBeGreaterThan(before);
    at("pointerUp", 310, 40);
    const after = scroller.scrollLeft;
    act(() => vi.advanceTimersByTime(90));
    expect(scroller.scrollLeft).toBe(after);
  });
});

describe("a month with nothing marked", () => {
  it("is drawn when the stimulus names it", () => {
    const stimulus: CalendarDaysStimulus = {
      kind: "calendar_days",
      op: "weekday_of",
      prompt: "What day is 3 June 2018?",
      instruction: "What day is 3 June 2018?",
      open: false,
      calendar: { view: "month", year: 2018, month: 6, marks: [] },
      ask: null,
      unit: null,
    };
    renderWithStrata(<CalendarDaysBoard stimulus={stimulus} />);
    expect(screen.getByRole("table", { name: "June 2018" })).toBeDefined();
    expect(screen.getAllByRole("table")).toHaveLength(1);
  });
});

describe("review of PR 601", () => {
  afterEach(() => vi.useRealTimers());
  const q = (selector: string) => document.querySelector<HTMLElement>(selector)!;
  const cell = (r: number, c: number) => screen.getByRole("button", { name: new RegExp(`Row ${r}, column ${c},`) });
  const box = (el: Element, left: number) => {
    el.getBoundingClientRect = () => ({ left, top: 0, right: left + 50, bottom: 50, width: 50, height: 50 }) as DOMRect;
  };
  const down = { pointerId: 1, isPrimary: true, pointerType: "touch", button: 0 };

  it("pages the minute hand by whole steps", () => {
    const onChange = vi.fn();
    const stimulus = { ...round<ClockSetStimulus>("clock_set_to_9"), step_minutes: 30, hands: "both" as const };
    renderWithStrata(<ClockSetBoard stimulus={stimulus} onChange={onChange} />);
    fireEvent.keyDown(screen.getByRole("slider", { name: "Minute hand" }), { key: "PageUp" });
    expect(last(onChange)).toMatchObject({ minute: 30 });
  });

  it("draws only the numerals sent", () => {
    renderWithStrata(<ClockSetBoard stimulus={round<ClockSetStimulus>("clock_set_to_9")} />);
    expect([...document.querySelectorAll("svg text")].map((t) => t.textContent)).toEqual(["3", "6", "9", "12"]);
  });

  it("undoes a moved cube in one step, as the server would replay it", () => {
    const onChange = vi.fn();
    renderWithStrata(<CubeBuildBoard stimulus={round<CubesStimulus>("cubes_from_top_view")} onChange={onChange} />);
    fireEvent.click(cell(1, 1));
    const [from, to] = [cell(1, 1), cell(1, 2)];
    // The layout shims give every element a box: put the other squares out of the way.
    screen.getAllByRole("button", { name: /^Row / }).forEach((b) => box(b, 1000));
    box(from, 0);
    box(to, 100);
    fireEvent.pointerDown(from, { ...down, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(window, { ...down, clientX: 110, clientY: 10 });
    fireEvent.pointerUp(window, { ...down, clientX: 110, clientY: 10 });
    expect(to).toHaveAccessibleName("Row 1, column 2, 1 cube");
    tap("Undo");
    expect(cell(1, 1)).toHaveAccessibleName("Row 1, column 1, 1 cube");
    const { events } = last(onChange) as { events: { action: string }[] };
    expect(events.map((e) => e.action)).toEqual(["drop", "remove", "drop", "undo", "undo"]);
  });

  it("takes no cube for a second button, or for a press held as the board locks", () => {
    const stimulus = round<CubesStimulus>("cubes_from_top_view");
    const onChange = vi.fn();
    const { rerender } = renderWithStrata(<CubeBuildBoard stimulus={stimulus} onChange={onChange} />);
    fireEvent.click(cell(1, 1));
    vi.useFakeTimers();
    fireEvent.pointerDown(cell(1, 1), { ...down, pointerType: "mouse", button: 2 });
    act(() => vi.advanceTimersByTime(600));
    fireEvent.pointerDown(cell(1, 1), down);
    rerender(<CubeBuildBoard stimulus={stimulus} onChange={onChange} disabled />);
    act(() => vi.advanceTimersByTime(600));
    fireEvent.pointerUp(window, down);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("ignores the click of a hand resting while a pen is down", () => {
    const onChange = vi.fn();
    renderWithStrata(<RodBuildBoard stimulus={round<RodsStimulus>("build_with_rods")} onChange={onChange} />);
    fireEvent.pointerDown(window, { pointerId: 9, pointerType: "pen" });
    fireEvent.pointerDown(q('[data-slot="h-0-0"]'), down);
    fireEvent.click(q('[data-slot="h-0-0"]'), { detail: 1 });
    fireEvent.pointerUp(window, { pointerId: 9, pointerType: "pen" });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.pointerDown(q('[data-slot="h-0-0"]'), down);
    fireEvent.click(q('[data-slot="h-0-0"]'), { detail: 1 });
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("asks about a tapped shape only when the question is about one, and sends every crossing", () => {
    const onAction = vi.fn();
    const view = (rounds.guess_a_shape.stimulus as unknown as { view: GuessView }).view;
    renderWithStrata(<GuessBoard view={view} onAction={onAction} />);
    const shapes = () => screen.getByRole("group", { name: "Shapes" }).querySelectorAll("button");
    tap("Which colour?");
    fireEvent.click(shapes()[0]!);
    fireEvent.click(shapes()[1]!);
    expect(onAction.mock.calls.map((c) => c[0] as { type: string; value: unknown })).toMatchObject([
      { type: "mark", value: [view.shapes![0]!.id] },
      { type: "mark", value: [view.shapes![0]!.id, view.shapes![1]!.id] },
    ]);
  });

  it("keeps a start picked up by the press that its click ends", () => {
    const onSubmit = vi.fn();
    const stimulus = round<PathCountStimulus>("path_count_exits");
    renderWithStrata(<PathCountBoard stimulus={stimulus} onSubmit={onSubmit} />);
    const node = (id: string) => q(`[aria-label="Map"] [data-node="${id}"]`);
    const map = q('[aria-label="Map"]');
    map.getBoundingClientRect = () =>
      ({ left: 0, top: 0, right: 300, bottom: 300, width: 300, height: 300 }) as DOMRect;
    const press = (id: string) => {
      const { x, y } = stimulus.nodes.find((n) => n.id === id)!;
      const at = { ...down, clientX: x * 300, clientY: y * 300 };
      fireEvent.pointerDown(node(id), at);
      fireEvent.pointerUp(node(id), at);
      fireEvent.click(node(id), { detail: 1 });
    };
    press("s0");
    expect(node("s0")).toHaveAttribute("aria-pressed", "true");
    press("g0");
    expect(screen.queryByText("Begin at the start.")).toBeNull();
    expect(node("g0")).toHaveAttribute("aria-pressed", "true");
  });

  it("goes to the ends of a long line and hides the number that is the answer", () => {
    const first = renderWithStrata(<NumberLineMarkingBoard stimulus={nl("number_line_join_on_a_long_line")} />);
    const stop = (n: number) => screen.getByRole("button", { name: `Line 1, number ${numberWord(n) ?? n}` });
    fireEvent.keyDown(stop(0), { key: "End" });
    expect(stop(110)).toHaveFocus();
    fireEvent.keyDown(stop(110), { key: "Home" });
    expect(stop(0)).toHaveFocus();
    first.unmount();
    renderWithStrata(<NumberLineMarkingBoard stimulus={nl("number_line_label_asked_ticks")} />);
    const surface = q("[data-line]");
    surface.getBoundingClientRect = () =>
      ({ left: 0, top: 0, right: 672, bottom: 110, width: 672, height: 110 }) as DOMRect;
    fireEvent.pointerDown(surface, { ...down, clientX: 20 + (3 * 632) / 20, clientY: 65 });
    expect(screen.getByRole("img", { name: "Magnified line" })).toBeInTheDocument();
    expect(q("[data-magnifier]").textContent).toBe("");
  });

  it("logs what pressed to take a jump off, and adds no hop", () => {
    const onEvent = vi.fn();
    const onChange = vi.fn();
    renderWithStrata(
      <NumberLineMarkingBoard
        stimulus={nl("number_line_jumps_of_unequal_size")}
        value={{ jumps: [[[7, 10]]] }}
        onChange={onChange}
        onEvent={onEvent}
      />,
    );
    const off = screen.getByRole("button", { name: "Remove jump 7 to 10" });
    off.focus();
    fireEvent.keyDown(off, { key: "Enter" });
    fireEvent.keyUp(off, { key: "Enter" });
    expect(onEvent.mock.calls.map((c) => c[0] as object)).toMatchObject([{ action: "unhop", pointer: "key" }]);
    expect(last(onChange)).toEqual({ jumps: [[]] });
  });
});
