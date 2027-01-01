import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { EquationFromPictureBoard } from "../../src/components/equation-from-picture";
import type { StatedStimulus } from "../../src/components/stated-composer";
import type { TimesStimulus } from "../../src/components/times-composer";
import { renderWithStrata } from "../../src/testing";
// Stimuli and passing responses built by strata-python's `strata.maths.equation_from_picture@1`.
import rounds from "./fixtures/composer-rounds.json";

type User = ReturnType<typeof userEvent.setup>;
const WORDS: Record<string, string> = {
  "+": "plus",
  "−": "take away",
  "=": "equals",
  "<": "is less than",
  "×": "times",
  "÷": "divided by",
  "□": "square",
  "△": "triangle",
};
const tap = async (user: User, ...tiles: string[]) => {
  for (const t of tiles)
    await user.click(
      within(screen.getByRole("group", { name: "Tiles" })).getByRole("button", { name: `Tile ${WORDS[t] ?? t}` }),
    );
};
const check = (user: User) => user.click(screen.getByRole("button", { name: "Check" }));

describe("stated lines", () => {
  const stimulus = rounds.stated.stimulus as unknown as StatedStimulus;

  it("reports only the learner's tiles, one per digit, slot by slot", async () => {
    const onSubmit = vi.fn();
    const user = userEvent.setup();
    renderWithStrata(<EquationFromPictureBoard stimulus={stimulus} onSubmit={onSubmit} />);
    const row = (n: number) => user.click(screen.getByRole("button", { name: new RegExp(`^Sentence ${n}:`) }));
    await tap(user, "5");
    await row(2);
    await tap(user, "1", "4");
    await row(3);
    await tap(user, "1", "3", ".", "5", "7", "<", "M", "<", "1", "4", ".", "0", "8");
    await row(4);
    await tap(user, "<");
    await row(5);
    await tap(user, "9", "0", "+", "4", "5", "<", "9", "4", "5");
    await check(user);
    // The same lines as the generator's own example, which joins the digits.
    const join = (line: string[]) => line.join(" ").replace(/(?<=[\d.]) (?=[\d.])/g, "");
    expect(onSubmit.mock.calls[0]![0].sentences.map(join)).toEqual(rounds.stated.example.sentences.map(join));
    expect(screen.getByRole("button", { name: /^Sentence 1: 3 plus 2 equals 5/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Sentence 2: .* cm$/ })).toBeTruthy();
  });

  it("sends an empty line as [] and stays open after a miss", async () => {
    const onSubmit = vi.fn();
    const user = userEvent.setup();
    const { unmount } = renderWithStrata(<EquationFromPictureBoard stimulus={stimulus} onSubmit={onSubmit} />);
    await check(user);
    expect(onSubmit).toHaveBeenCalledWith({ sentences: [[], [], [], [], []] });
    unmount();
    renderWithStrata(
      <EquationFromPictureBoard
        stimulus={stimulus}
        onSubmit={onSubmit}
        verdict={{ correct: false, score: 0, item_statuses: ["wrong"], item_messages: ["Is that true?"] }}
      />,
    );
    expect(screen.getByText("Is that true?")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Check" }).hasAttribute("disabled")).toBe(false);
  });
});

describe("times sheets with printed starts and number boxes", () => {
  it("prints the stem and reports only what follows it", async () => {
    const onSubmit = vi.fn();
    const user = userEvent.setup();
    renderWithStrata(
      <EquationFromPictureBoard stimulus={rounds.stem.stimulus as unknown as TimesStimulus} onSubmit={onSubmit} />,
    );
    expect(screen.getByRole("group", { name: "Sentence 1: D equals" })).toBeTruthy();
    await tap(user, "P", "+", "2", "4");
    await user.click(screen.getByRole("button", { name: "Write on sentence 2" }));
    await tap(user, "D", "−", "2", "4");
    await check(user);
    expect(onSubmit).toHaveBeenCalledWith(rounds.stem.example);
  });

  it("takes a sign from the tiles and a typed number in the # box", async () => {
    const onSubmit = vi.fn();
    const user = userEvent.setup();
    renderWithStrata(
      <EquationFromPictureBoard stimulus={rounds.number.stimulus as unknown as TimesStimulus} onSubmit={onSubmit} />,
    );
    await user.type(screen.getByRole("textbox", { name: "Sentence 1, number" }), "15");
    await tap(user, "+");
    await user.click(screen.getByRole("button", { name: /^Sentence 2, gap 1/ }));
    await tap(user, "+");
    await user.type(screen.getByRole("textbox", { name: "Sentence 2, number" }), "25");
    await check(user);
    expect(onSubmit).toHaveBeenCalledWith(rounds.number.example);
  });

  it("writes shapes as tiles", async () => {
    const onSubmit = vi.fn();
    const user = userEvent.setup();
    renderWithStrata(
      <EquationFromPictureBoard stimulus={rounds.rule.stimulus as unknown as TimesStimulus} onSubmit={onSubmit} />,
    );
    await tap(user, "△", "=", "□", "×", "4");
    await user.click(screen.getByRole("button", { name: "Write on sentence 2" }));
    await tap(user, "4", "=", "△", "÷", "□");
    await check(user);
    expect(onSubmit).toHaveBeenCalledWith(rounds.rule.example);
  });
});
