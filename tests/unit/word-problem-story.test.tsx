import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { WordProblemStoryBoard, type WordProblemStoryStimulus } from "../../src/components/word-problem-story";
import { renderWithStrata } from "../../src/testing";

const base: WordProblemStoryStimulus = {
  kind: "word_problem_story",
  story: "join",
  text: ["There are two ducks on the pond.", "One duck swims up."],
  scene: [],
  unit: "ducks",
  instruction: "Listen to the story, then answer.",
  follow_up: false,
  asked: [{ id: "s1", form: "answer" }],
};
const type = (label: string, text: string) =>
  fireEvent.change(screen.getByRole("textbox", { name: label }), { target: { value: text } });
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

describe("WordProblemStoryBoard", () => {
  it("reports nothing for a blank answer and 0 for zero", () => {
    const onChange = vi.fn();
    renderWithStrata(<WordProblemStoryBoard stimulus={base} onChange={onChange} />);
    type("Answer", "0");
    expect(onChange).toHaveBeenLastCalledWith({ steps: { s1: { answer: 0 } } });
    type("Answer", "");
    expect(onChange).toHaveBeenLastCalledWith({ steps: {} });
    expect(screen.getByText(base.text[0]!)).toBeInTheDocument();
  });

  it("reports a sentence only once it is whole", () => {
    const onChange = vi.fn();
    renderWithStrata(
      <WordProblemStoryBoard
        stimulus={{ ...base, asked: [{ id: "s1", form: "sentence", operands: 2 }] }}
        onChange={onChange}
      />,
    );
    type("Answer, number 1", "2");
    type("Answer, number 2", "1");
    type("Answer, total", "3");
    expect(onChange).toHaveBeenLastCalledWith({ steps: {} });
    click("add");
    expect(onChange).toHaveBeenLastCalledWith({ steps: { s1: { left: [2, 1], op: "+", result: 3 } } });
  });

  it("takes several ways to share, reporting complete ones", () => {
    const onChange = vi.fn();
    renderWithStrata(
      <WordProblemStoryBoard
        stimulus={{
          ...base,
          story: "split",
          asked: undefined,
          split: { total: 3, fields: ["sam", "kim"], columns: 2 },
        }}
        onChange={onChange}
      />,
    );
    type("Way 1, sam", "1");
    expect(onChange).toHaveBeenLastCalledWith({ columns: [] });
    type("Way 1, kim", "2");
    expect(onChange).toHaveBeenLastCalledWith({ columns: [{ sam: 1, kim: 2 }] });
  });

  it("chooses a sum and submits it", () => {
    const onSubmit = vi.fn();
    renderWithStrata(
      <WordProblemStoryBoard
        stimulus={{ ...base, story: "equation_choice", asked: undefined, choices: ["2 + 1 = 3", "2 + 1 = 4"] }}
        onSubmit={onSubmit}
      />,
    );
    click("2 + 1 = 4");
    expect(screen.getByRole("button", { name: "2 + 1 = 4" })).toHaveAttribute("aria-pressed", "true");
    click("Check");
    expect(onSubmit).toHaveBeenCalledWith({ choice: 1 });
    expect(screen.queryByRole("group", { name: "Counters" })).toBeNull();
  });

  it("counts with counters that are never reported", () => {
    const onChange = vi.fn();
    renderWithStrata(<WordProblemStoryBoard stimulus={base} onChange={onChange} />);
    expect(screen.getByRole("button", { name: "Take a counter away" })).toBeDisabled();
    click("Add a counter");
    expect(screen.getByText("1 counter")).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("starts from a recorded answer and locks once judged", () => {
    renderWithStrata(
      <WordProblemStoryBoard
        stimulus={{ ...base, scene: [{ kind: "duck", count: 2 }] }}
        value={{ steps: { s1: { answer: 3 } } }}
        verdict={{ correct: true, score: 1, item_statuses: ["correct"] }}
      />,
    );
    expect(screen.getByRole("textbox", { name: "Answer" })).toHaveValue("3");
    expect(screen.getByRole("textbox", { name: "Answer" })).toBeDisabled();
    expect(screen.getByRole("img", { name: "Picture for the story: duck" })).toBeInTheDocument();
  });
});

it("offers no counters when the step takes them away", () => {
  renderWithStrata(<WordProblemStoryBoard stimulus={{ ...base, counters: false }} />);
  expect(screen.queryByRole("group", { name: "Counters" })).toBeNull();
});
