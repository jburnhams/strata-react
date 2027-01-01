import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { CoinModelBoard, type CoinModelStimulus } from "../../src/components/coin-model";
import { renderWithStrata } from "../../src/testing";

const base = { kind: "coin_model", instruction: "Do it." } as const;
const coins = [
  { id: "a", p: 10 as const },
  { id: "b", p: 2 as const },
];
const box = (name: RegExp | string) => screen.getByRole("group", { name });
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const type = (label: string, text: string) =>
  fireEvent.change(screen.getByRole("textbox", { name: label }), { target: { value: text } });
const show = (stimulus: CoinModelStimulus) => {
  const onChange = vi.fn();
  renderWithStrata(<CoinModelBoard stimulus={stimulus} onChange={onChange} />);
  return onChange;
};

describe("CoinModelBoard", () => {
  it("moves a coin into After and back, by tap", () => {
    const onChange = show({ ...base, task: "move", paid: 10, coins });
    click("2p coin 2");
    click("Put in After");
    expect(onChange).toHaveBeenLastCalledWith({ after: ["b"] });
    expect(within(box(/^After/)).getByRole("button", { name: "2p coin 2" })).toBeInTheDocument();
    click("2p coin 2");
    click("Put in Before");
    expect(onChange).toHaveBeenLastCalledWith({ after: [] });
  });

  it("groups coins, keeps the example group fixed and adds groups", () => {
    const onChange = show({ ...base, task: "group", coins, worked: ["a"], min_groups: 1 });
    expect(screen.queryByRole("button", { name: "10p coin 1" })).toBeNull();
    click("2p coin 2");
    click("Put in Group 2");
    expect(onChange).toHaveBeenLastCalledWith({ groups: [[], ["b"]] });
    click("Add a group");
    expect(onChange).toHaveBeenLastCalledWith({ groups: [[], ["b"], []] });
  });

  it("splits into piles and types what each is worth", () => {
    const onChange = show({ ...base, task: "split", coins });
    click("10p coin 1");
    click("Put in Pile 1");
    type("Pile 1 is worth, in pence", "10");
    expect(onChange).toHaveBeenLastCalledWith({ piles: [["a"], []], entered: [10, null] });
  });

  it("types change left, including 0", () => {
    const onChange = show({ ...base, task: "left", paid: 12, coins });
    type("Money left, in pence", "0");
    expect(onChange).toHaveBeenLastCalledWith({ amount: 0 });
    expect(screen.getByText("You pay 12p")).toBeInTheDocument();
  });

  it("adds and takes back pennies per row", () => {
    const onChange = show({ ...base, task: "add", rows: [{ id: "r1", coins, target: 14 }], addable: [1] });
    click("Add 1p to row 1");
    click("Add 1p to row 1");
    expect(onChange).toHaveBeenLastCalledWith({ added: { r1: [1, 1] } });
    click("Take back from row 1");
    expect(onChange).toHaveBeenLastCalledWith({ added: { r1: [1] } });
  });

  it("joins purses in pairs, types totals and unjoins", () => {
    const holders = [
      { id: "h1", coins: [coins[0]!] },
      { id: "h2", coins: [coins[1]!] },
    ];
    const onChange = show({ ...base, task: "pair", holders });
    type("Purse 1 total in pence", "10");
    click("Pick Purse 1");
    click("Join with Purse 2");
    expect(onChange).toHaveBeenLastCalledWith({ totals: { h1: 10 }, pairs: [["h1", "h2"]] });
    click("Unjoin Purse 1");
    expect(onChange).toHaveBeenLastCalledWith({ totals: { h1: 10 }, pairs: [] });
  });

  it("matches amounts, including a drawn-sum holder", () => {
    const onChange = show({
      ...base,
      task: "match",
      holders: [
        { id: "c", coins: [coins[0]!] },
        { id: "bar", label: "five and five", coins: [] },
      ],
    });
    click("five and five");
    click("Put in Match 1");
    expect(onChange).toHaveBeenLastCalledWith({ groups: [["bar"]] });
  });

  it("shares things, repeating an unlimited one, and takes a copy back", () => {
    const onChange = show({
      ...base,
      task: "share",
      items: [
        { id: "s1", p: 1, unlimited: true },
        { id: "s5", p: 5, unlimited: false },
      ],
      people: ["Ann", "Bo"],
    });
    for (let i = 0; i < 2; i++) {
      click("Thing costing 1p");
      click("Put in Ann");
    }
    expect(onChange).toHaveBeenLastCalledWith({ shares: { Ann: ["s1", "s1"], Bo: [] } });
    click("Thing costing 5p");
    click("Put in Bo");
    expect(screen.queryByRole("button", { name: "Thing costing 5p" })).toBeNull();
    click("Ann's thing 1, 1p");
    click("Put in Things");
    expect(onChange).toHaveBeenLastCalledWith({ shares: { Ann: ["s1"], Bo: ["s5"] } });
  });

  it("marks the box of a miss and stays open for another try", () => {
    renderWithStrata(
      <CoinModelBoard
        stimulus={{ ...base, task: "move", paid: 10, coins }}
        value={{ after: ["a"] }}
        verdict={{ correct: false, score: 0, item_statuses: ["wrong"] }}
        onSubmit={vi.fn()}
      />,
    );
    expect(box("After, wrong")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "10p coin 1" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Check" })).toBeEnabled();
  });
});
