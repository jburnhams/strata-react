import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { DiagramEntryBoard, ExerciseBoard, type DiagramEntryBoardProps, type DiagramEntryStimulus } from "../../src";
import { renderWithStrata } from "../../src/testing";
import rounds from "../../stories/fixtures/diagram-entry-rounds.json";

const stimulus = (name: keyof typeof rounds) => rounds[name].stimulus as unknown as DiagramEntryStimulus;
const press = async (name: string | RegExp) => userEvent.click(screen.getByRole("button", { name }));
const box = (name: string | RegExp) => screen.getByRole("textbox", { name });
/** Opens a box by its name (whatever it holds) and types into its pad. */
const fill = async (name: string, text: string) => {
  await press(new RegExp(`^${name.replace(/[?()]/g, "\\$&")}, `));
  await userEvent.keyboard(text);
};
const show = (s: DiagramEntryStimulus, rest: Partial<DiagramEntryBoardProps> = {}) => {
  const onSubmit = vi.fn();
  renderWithStrata(<DiagramEntryBoard stimulus={s} onSubmit={onSubmit} {...rest} />);
  return async () => {
    await press("Check");
    return onSubmit.mock.lastCall?.[0];
  };
};

describe("DiagramEntryBoard on rounds strata-python built", () => {
  it("fills a table with numbers, a sign, stacked boxes, a dash and an operation", async () => {
    const check = show(stimulus("table"));
    await fill("A, Double", "16");
    await fill("A, Half", "4");
    await fill("A, Sign", "<");
    await fill("B, Double", "6");
    await press(/^B, Half, /);
    await userEvent.type(box("B, Half, whole number"), "1");
    await userEvent.type(box("B, Half, top number"), "1");
    await userEvent.type(box("B, Half, bottom number"), "2");
    await fill("C, Double", "0");
    await press(/^C, Half, /);
    await press("dash");
    await press(/^C, Sign, /);
    await press("divided by");
    await press("2");
    expect(await check()).toEqual({
      values: { a: "16", b: "4", s: "<", c: "6", d: { whole: "1", num: "1", den: "2" }, e: "0", f: "-", o: "÷2" },
    });
  });

  it("goes through the boxes in reading order with Next, Enter and the arrow keys", async () => {
    const check = show(stimulus("columns"));
    await fill("Row 1, H", "4{Enter}");
    expect(box("Row 1, T")).toHaveFocus();
    await userEvent.keyboard("10{ArrowDown}");
    expect(box("Row 1, U")).toHaveFocus();
    await userEvent.keyboard("5{ArrowUp}");
    expect(box("Row 1, T")).toHaveValue("0");
    await press("Close");
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(await check()).toEqual({ values: { H: "4", T: "0", U: "5" } });
  });

  it("builds open lists of no stated size, refusing a repeat and counting what was typed", async () => {
    const check = show(stimulus("sets"));
    await fill("Multiples of 3, Up to 12", "3{Enter}6{Enter}6{Enter}");
    expect(screen.getByRole("alert")).toHaveTextContent("already in the list");
    await userEvent.clear(box(/one to add/));
    await userEvent.type(box(/one to add/), "9");
    expect(await check()).toEqual({ values: { three: ["3", "6", "9"] } });
  });

  it("draws arrows between two boxes behind a toggle, and removes them", async () => {
    const check = show(stimulus("relation"));
    for (const [name, v] of [
      ["Box 1", "1"],
      ["Box 2", "2"],
      ["Box 3", "3"],
      ["Box 4", "6"],
    ])
      await fill(name!, v!);
    await press("Draw arrows");
    const tap = async (name: string) => press(new RegExp(`^${name}, `));
    await tap("Box 1");
    await tap("Box 2"); // already printed
    await tap("Box 1");
    await tap("Box 4");
    await tap("Box 3");
    await tap("Box 4");
    await tap("Box 4");
    await tap("Box 1");
    await press("Remove arrow 6 to 1");
    expect(await check()).toEqual({
      values: { one: "1", two: "2", three: "3", six: "6" },
      arrows: [
        ["one", "six"],
        ["three", "six"],
      ],
    });
  });

  it("writes operations, words and choices from the stimulus's own keys", async () => {
    const check = show(stimulus("chain"));
    await press(/^Box 4, /);
    await press("divided by");
    await press("3");
    await fill("Box 2", "8");
    await fill("Box 3", "13");
    await press(/^Is the end/);
    await press("odd");
    await press(/^Which operation/);
    await press("share");
    expect(await check()).toEqual({ values: { k: "÷3", mid: "8", end: "13", word: "odd", kind: "share" } });
  });

  it("splits any leaf of a factor tree and sends only splits with something in them", async () => {
    const check = show(stimulus("tree"));
    await fill("First factor of 60", "6");
    await fill("First factor of 10", "2");
    await fill("Second factor of 10", "5");
    await press("Split 6");
    await press("Split 5");
    await fill("First factor of 6", "2");
    await fill("Second factor of 6", "3");
    expect(await check()).toEqual({ values: { a: "6", c: "2", d: "5" }, splits: { a: ["2", "3"] } });
    await press("Remove the split under 6");
    expect(await check()).toEqual({ values: { a: "6", c: "2", d: "5" } });
  });

  it("sends a level only once it is set", async () => {
    const check = show(stimulus("levels"));
    expect(await check()).toEqual({ values: {} });
    const [jug] = screen.getAllByRole("slider");
    jug!.focus();
    await userEvent.keyboard("{ArrowUp}{ArrowUp}");
    expect(await check()).toEqual({ values: {}, marks: { jug: 2 } });
  });

  it("marks the boxes a verdict names, leaves a wrong one to be tried again, and names no missing arrow", () => {
    show(stimulus("relation"), {
      verdict: {
        correct: false,
        score: 0,
        highlight: ["one", "arrow:missing0"],
        items: ["one", "two", "arrow:missing0"],
        item_statuses: ["wrong", "correct", "wrong"],
      },
    });
    expect(screen.getByRole("button", { name: "Box 1, empty, not right" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Box 2, empty, right" })).toBeEnabled();
    expect(screen.getByText("An arrow is missing.")).toBeInTheDocument();
  });

  it("is what ExerciseBoard draws for the kind", () => {
    renderWithStrata(<ExerciseBoard stimulus={stimulus("picture") as never} />);
    expect(screen.getByRole("button", { name: "Box 1, empty" })).toBeInTheDocument();
    expect(screen.getByText("6 cm")).toBeInTheDocument();
  });
});
