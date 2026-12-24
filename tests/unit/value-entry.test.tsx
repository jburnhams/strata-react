import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { ExerciseBoard, ValueEntryBoard, type ValueEntryStimulus } from "../../src";
import { renderWithStrata } from "../../src/testing";

const make = (items: ValueEntryStimulus["items"], rest: Partial<ValueEntryStimulus> = {}): ValueEntryStimulus => ({
  kind: "value_entry",
  prompt: "Answer.",
  items,
  ...rest,
});
const box = (name: string) => screen.getByRole("textbox", { name });
const press = async (name: string | RegExp) => userEvent.click(screen.getByRole("button", { name }));
const show = (stimulus: ValueEntryStimulus) => {
  const onSubmit = vi.fn();
  renderWithStrata(<ValueEntryBoard stimulus={stimulus} onSubmit={onSubmit} />);
  return async () => {
    await press("Check");
    return onSubmit.mock.lastCall?.[0];
  };
};

describe("ValueEntryBoard", () => {
  it("writes with its own keys and sends the string as typed", async () => {
    const check = show(make([{ id: "a", kind: "number", input: "text" }]));
    expect(box("Answer")).toHaveAttribute("inputmode", "none");
    for (const key of ["minus", "1", "0", "space", "9", "0", "0", "point", "5", "percent", "delete"]) await press(key);
    expect(await check()).toEqual({ items: [{ id: "a", text: "-10 900.5" }] });
  });

  it("stacks fraction boxes with no preset denominator, and leaves untouched fields out", async () => {
    const check = show(
      make([
        { id: "a", kind: "number", input: "mixed" },
        { id: "b", kind: "number", input: "fraction" },
      ]),
    );
    expect(box("Answer 1, bottom number")).toHaveValue("");
    await userEvent.type(box("Answer 1, whole number"), "2");
    await userEvent.type(box("Answer 1, top number"), "1");
    await userEvent.type(box("Answer 1, bottom number"), "4");
    expect(screen.queryByRole("textbox", { name: "Answer 2, whole number" })).toBeNull();
    expect(await check()).toEqual({ items: [{ id: "a", whole: "2", num: "1", den: "4" }] });
  });

  it("offers a no-number key only where asked, and typing takes it back", async () => {
    const check = show(
      make([
        { id: "a", kind: "number", input: "text", none_key: true },
        { id: "b", kind: "number", input: "text" },
      ]),
    );
    expect(screen.queryByRole("button", { name: "Answer 2, no number" })).toBeNull();
    await press("Answer 1, no number");
    expect(await check()).toEqual({ items: [{ id: "a", none: true }] });
    await userEvent.type(box("Answer 1"), "3");
    expect(await check()).toEqual({ items: [{ id: "a", text: "3" }] });
  });

  it("handles quantities with chosen, typed and printed units", async () => {
    const check = show(
      make([
        { id: "a", kind: "quantity", input: "text", unit_entry: "choose", units: ["s", "min", "h"] },
        { id: "b", kind: "quantity", input: "text", unit_entry: "type" },
        { id: "c", kind: "quantity", input: "text", unit_entry: "fixed", unit: "£" },
        { id: "d", kind: "quantity", input: "fraction", unit_entry: "choose", units: ["cm", "m"] },
      ]),
    );
    expect(screen.getByRole("button", { name: "Answer 1, unit min" })).toHaveAttribute("aria-pressed", "false");
    await userEvent.type(box("Answer 1"), "36");
    await press("Answer 1, unit min");
    await userEvent.type(box("Answer 2"), "1 m 5 cm");
    await userEvent.type(box("Answer 3"), "4.52");
    await press("Answer 4, unit m");
    await userEvent.type(box("Answer 4, top number"), "1");
    await userEvent.type(box("Answer 4, bottom number"), "2");
    expect(await check()).toEqual({
      items: [
        { id: "a", value: "36", unit: "min" },
        { id: "b", text: "1 m 5 cm" },
        { id: "c", value: "4.52" },
        { id: "d", unit: "m", whole: null, num: "1", den: "2" },
      ],
    });
  });

  it("grows a set one member at a time, refuses a repeat and can say there are none", async () => {
    const check = show(make([{ id: "d", kind: "set", input: "list", element: "number" }]));
    expect(screen.queryByRole("list")).toBeNull();
    await userEvent.type(box("Answer, one to add"), "1400{Enter}");
    await userEvent.type(box("Answer, one to add"), "1400");
    await press("Add to Answer");
    expect(screen.getByRole("alert")).toHaveTextContent("That one is already in the list.");
    expect(within(screen.getByRole("list")).getAllByRole("listitem")).toHaveLength(1);
    await userEvent.clear(box("Answer, one to add"));
    // Typed but not added counts on Check.
    await userEvent.type(box("Answer, one to add"), "10900");
    expect(await check()).toEqual({ items: [{ id: "d", members: ["1400", "10900"], none: false }] });
    await press("Remove 1400");
    await press("Answer, there are none");
    expect(await check()).toEqual({ items: [{ id: "d", members: [], none: true }] });
  });

  it("builds groups of labels in any order without repeating one", async () => {
    const check = show(make([{ id: "a", kind: "set", input: "groups", element: "group" }]));
    await userEvent.type(box("Answer, one group"), "A E{Enter}");
    await userEvent.type(box("Answer, one group"), "e a{Enter}");
    expect(screen.getByRole("alert")).toHaveTextContent("That group is already in the list.");
    await userEvent.clear(box("Answer, one group"));
    await userEvent.type(box("Answer, one group"), "C, G{Enter}");
    expect(await check()).toEqual({
      items: [
        {
          id: "a",
          members: [
            ["A", "E"],
            ["C", "G"],
          ],
          none: false,
        },
      ],
    });
  });

  it("fills chain rows in any order, with typed and stacked columns", async () => {
    const check = show(
      make([{ id: "a", kind: "chain", input: "chain", rows: 2, columns: [{ input: "fraction" }, { input: "text" }] }]),
    );
    await userEvent.type(box("Answer, row 2, column 2"), "0.6");
    await userEvent.type(box("Answer, row 2, column 1, top number"), "3");
    await userEvent.type(box("Answer, row 2, column 1, bottom number"), "5");
    const empty = { whole: null, num: null, den: null };
    expect(await check()).toEqual({
      items: [
        {
          id: "a",
          rows: [
            [empty, ""],
            [{ whole: null, num: "3", den: "5" }, "0.6"],
          ],
        },
      ],
    });
  });

  it("shows a term held as one string in its stacked boxes", () => {
    renderWithStrata(
      <ValueEntryBoard
        stimulus={make([
          { id: "a", kind: "chain", input: "chain", rows: 1, columns: [{ input: "mixed" }, { input: "fraction" }] },
          { id: "b", kind: "number", input: "fraction" },
        ])}
        value={{
          items: [
            { id: "a", rows: [["2 1/4", "9/4"]] },
            { id: "b", text: "-1/5" },
          ],
        }}
      />,
    );
    const at = "Answer 1, row 1, column";
    expect(box(`${at} 1, whole number`)).toHaveValue("2");
    expect(box(`${at} 1, bottom number`)).toHaveValue("4");
    expect(box(`${at} 2, top number`)).toHaveValue("9");
    expect(box("Answer 2, top number")).toHaveValue("-1");
  });

  it("draws the pictures inside a scene through art", () => {
    const art = vi.fn((id: string) => `/art/${id}.png`);
    const scene = { nodes: [{ id: "o", type: "object", at: [500, 350], props: { kind: "apple", art: "pip" } }] };
    renderWithStrata(
      <ValueEntryBoard
        stimulus={make([{ id: "a", kind: "number", input: "text" }], {
          art: { scene: scene as never, alt: "a thing" },
        })}
        art={art}
      />,
    );
    expect(art).toHaveBeenCalledWith("pip");
  });

  it("extends open lists of numbers and of pairs", async () => {
    const numbers = show(make([], { open_list: { input: "numbers" } }));
    await userEvent.type(box("More numbers, one to add"), "103{Enter}97");
    expect(await numbers()).toEqual({ items: [], extra: ["103", "97"] });
  });

  it("asks for both halves of a pair and refuses the pair again", async () => {
    const check = show(make([], { open_list: { input: "pairs" } }));
    await userEvent.type(box("More pairs, first of the pair"), "30 cm{Enter}");
    expect(screen.getByRole("alert")).toHaveTextContent("Fill in both boxes of the pair.");
    await userEvent.type(box("More pairs, second of the pair"), "70 cm{Enter}");
    await userEvent.type(box("More pairs, first of the pair"), "70 cm");
    await userEvent.type(box("More pairs, second of the pair"), "30 cm{Enter}");
    expect(screen.getByRole("alert")).toHaveTextContent("That pair is already in the list.");
    await userEvent.clear(box("More pairs, first of the pair"));
    await userEvent.clear(box("More pairs, second of the pair"));
    expect(await check()).toEqual({ items: [], extra: [["30 cm", "70 cm"]] });
  });

  it("gives words their own box and signs their keys, with no unit picker", async () => {
    const check = show(
      make([
        { id: "u", kind: "unit", input: "text" },
        { id: "s", kind: "step", input: "text" },
      ]),
    );
    await userEvent.type(box("Answer 1"), "cm");
    expect(screen.queryByRole("button", { name: /unit/ })).toBeNull();
    await userEvent.click(box("Answer 2"));
    for (const key of ["times", "2"]) await press(key);
    expect(await check()).toEqual({
      items: [
        { id: "u", text: "cm" },
        { id: "s", text: "×2" },
      ],
    });
  });

  it("draws a referenced picture through art, and its words without", () => {
    const stimulus = make([{ id: "a", kind: "number", input: "text", art: { picture: "p114-a", alt: "a shape" } }]);
    const { unmount } = renderWithStrata(<ValueEntryBoard stimulus={stimulus} art={(id) => `/art/${id}.png`} />);
    expect(screen.getByRole("img", { name: "a shape" })).toHaveAttribute("src", "/art/p114-a.png");
    unmount();
    renderWithStrata(<ValueEntryBoard stimulus={stimulus} />);
    expect(screen.getByText("a shape")).toBeVisible();
    expect(screen.queryByRole("img", { name: "a shape" })).toBeNull();
  });

  it("marks what the verdict points at and stays open for another try, until it is right", () => {
    const stimulus = make([
      { id: "a", kind: "number", input: "text" },
      { id: "b", kind: "number", input: "text" },
    ]);
    const { rerender } = renderWithStrata(
      <ExerciseBoard
        stimulus={stimulus}
        onSubmit={() => {}}
        verdict={{ correct: false, score: 0.5, highlight: ["b"], item_statuses: ["correct", "wrong"] }}
      />,
    );
    expect(box("Answer 1, right")).toBeEnabled();
    expect(box("Answer 2, not right")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("button", { name: "Check" })).toBeEnabled();
    rerender(<ExerciseBoard stimulus={stimulus} onSubmit={() => {}} verdict={{ correct: true, score: 1 }} />);
    expect(box("Answer 1")).toBeDisabled();
    expect(screen.queryByRole("group", { name: /^Keys for/ })).toBeNull();
  });
});
