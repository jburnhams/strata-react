import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { OpenAnswerBoard } from "../../src/components/open-answer";
import type { RubricStimulus } from "../../src/components/open-answer";
import { renderWithStrata } from "../../src/testing";

const base: RubricStimulus = { kind: "rubric", instruction: "Say why.", input: "text" };
const check = () => screen.getByRole("button", { name: "Check" });

describe("OpenAnswerBoard", () => {
  it("sends one chosen answer, or several where allowed", () => {
    const onSubmit = vi.fn();
    const choice: RubricStimulus = { ...base, input: "choice", choices: ["adds", "subtracts"] };
    const { rerender } = renderWithStrata(<OpenAnswerBoard stimulus={choice} onSubmit={onSubmit} />);
    expect(check()).toBeDisabled();
    fireEvent.click(screen.getByRole("radio", { name: "adds" }));
    fireEvent.click(screen.getByRole("radio", { name: "subtracts" }));
    fireEvent.click(check());
    expect(onSubmit).toHaveBeenLastCalledWith({ input: "choice", selected: ["subtracts"] });
    rerender(<OpenAnswerBoard stimulus={{ ...choice, multiple: true }} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole("button", { name: "adds" }));
    fireEvent.click(screen.getByRole("button", { name: "subtracts" }));
    fireEvent.click(check());
    expect(onSubmit).toHaveBeenLastCalledWith({ input: "choice", selected: ["adds", "subtracts"] });
  });

  it("types text and numbers, never sending blank", () => {
    const onSubmit = vi.fn();
    renderWithStrata(<OpenAnswerBoard stimulus={{ ...base, input: "number" }} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText("Your answer"), { target: { value: "  " } });
    expect(check()).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Your answer"), { target: { value: "14" } });
    fireEvent.click(check());
    expect(onSubmit).toHaveBeenCalledWith({ input: "number", text: "14" });
  });

  it("counts spoken attempts and offers choices when asked", () => {
    const onSubmit = vi.fn();
    const speech: RubricStimulus = { ...base, input: "speech", choices: ["five plates", "four plates"] };
    const render = (heard: (t: string, c: number) => void) => (
      <button type="button" onClick={() => heard("five plates", 0.4)}>
        Speak
      </button>
    );
    const { rerender } = renderWithStrata(
      <OpenAnswerBoard stimulus={speech} onSubmit={onSubmit} renderSpeech={render} />,
    );
    expect(screen.queryByRole("radio")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Speak" }));
    fireEvent.click(screen.getByRole("button", { name: "Speak" }));
    expect(screen.getByRole("status")).toHaveTextContent("I heard: five plates");
    fireEvent.click(check());
    expect(onSubmit).toHaveBeenLastCalledWith({ input: "speech", text: "five plates", confidence: 0.4, attempt: 2 });
    rerender(
      <OpenAnswerBoard
        stimulus={speech}
        onSubmit={onSubmit}
        renderSpeech={render}
        verdict={{ status: "unsure", reason: "offer_choices", feedback: "Choose an answer." }}
      />,
    );
    fireEvent.click(screen.getByRole("radio", { name: "four plates" }));
    fireEvent.click(check());
    expect(onSubmit).toHaveBeenLastCalledWith({ input: "choice", attempt: 2, selected: ["four plates"] });
  });

  it("fills rows of blanks, numbers as numbers and empty as null", () => {
    const onSubmit = vi.fn();
    renderWithStrata(
      <OpenAnswerBoard
        stimulus={{ ...base, input: "slots", rows: 2, slots: [{ id: "a" }, { id: "o", type: "op" }] }}
        onSubmit={onSubmit}
      />,
    );
    expect(check()).toBeDisabled();
    fireEvent.change(screen.getByLabelText("a 1"), { target: { value: "3" } });
    fireEvent.change(screen.getByLabelText("o 1"), { target: { value: "+" } });
    fireEvent.change(screen.getByLabelText("a 2"), { target: { value: "+5" } });
    fireEvent.click(check());
    expect(onSubmit).toHaveBeenCalledWith({
      input: "slots",
      rows: [
        { a: 3, o: "+" },
        { a: "+5", o: null },
      ],
    });
  });

  it("records a finished task by whom, and says private answers are not saved", () => {
    const onSubmit = vi.fn();
    renderWithStrata(
      <OpenAnswerBoard
        stimulus={{ ...base, input: "completion", private: true }}
        completedBy="adult"
        privacyGuaranteed
        onSubmit={onSubmit}
      />,
    );
    expect(screen.getByText("Your answer is not saved.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "I did it" }));
    expect(onSubmit).toHaveBeenCalledWith({ input: "completion", done: true, by: "adult" });
  });

  it.each([
    ["correct", "Right"],
    ["partial", "Some are right"],
    ["incorrect", "Not yet"],
    ["answered", "Thank you"],
    ["unscored", "Thank you"],
    ["unsure", "Not sure"],
  ] as const)("says %s in words", (status, words) => {
    renderWithStrata(<OpenAnswerBoard stimulus={base} verdict={{ status }} />);
    expect(screen.getByRole("status")).toHaveTextContent(words);
  });

  it("locks after a right answer and clears for a new question", () => {
    const { rerender } = renderWithStrata(<OpenAnswerBoard stimulus={base} />);
    fireEvent.change(screen.getByLabelText("Your answer"), { target: { value: "x" } });
    rerender(<OpenAnswerBoard stimulus={base} verdict={{ status: "correct" }} />);
    expect(screen.getByLabelText("Your answer")).toBeDisabled();
    rerender(<OpenAnswerBoard stimulus={{ ...base, instruction: "Another" }} />);
    expect(screen.getByLabelText("Your answer")).toHaveValue("");
  });

  it("grows and shrinks a table whose row count is the answer, sending every row", () => {
    const onSubmit = vi.fn();
    const onChange = vi.fn();
    renderWithStrata(
      <OpenAnswerBoard
        stimulus={{ ...base, input: "slots", add_rows: true, slots: [{ id: "a" }] }}
        onSubmit={onSubmit}
        onChange={onChange}
      />,
    );
    const add = () => fireEvent.click(screen.getByRole("button", { name: "Add another" }));
    expect(screen.queryByRole("button", { name: /Remove/ })).toBeNull();
    fireEvent.change(screen.getByLabelText("a"), { target: { value: "1" } });
    add();
    expect(onChange).toHaveBeenLastCalledWith({ input: "slots", rows: [{ a: 1 }, { a: null }] });
    add();
    fireEvent.change(screen.getByLabelText("a 3"), { target: { value: "3" } });
    fireEvent.click(check());
    expect(onSubmit).toHaveBeenLastCalledWith({ input: "slots", rows: [{ a: 1 }, { a: null }, { a: 3 }] });
    fireEvent.click(screen.getByRole("button", { name: "Remove answer 1" }));
    expect(onChange).toHaveBeenLastCalledWith({ input: "slots", rows: [{ a: null }, { a: 3 }] });
    expect(screen.getByLabelText("a 2")).toHaveValue("3");
    expect(screen.getByLabelText("a 1")).toHaveFocus();
    expect(screen.getByText("Answer 1 removed")).toBeInTheDocument();
  });

  it("stops adding at the 30 rows the server takes", () => {
    renderWithStrata(
      <OpenAnswerBoard
        stimulus={{ ...base, input: "slots", add_rows: true, slots: [{ id: "a" }] }}
        value={{ input: "slots", rows: Array.from({ length: 30 }, () => ({ a: 1 })) }}
      />,
    );
    expect(screen.getByLabelText("a 30")).toHaveValue("1");
    expect(screen.queryByRole("button", { name: "Add another" })).toBeNull();
  });

  it("picks a sign and a word from the choices", () => {
    const onSubmit = vi.fn();
    renderWithStrata(
      <OpenAnswerBoard
        stimulus={{
          ...base,
          input: "slots",
          rows: 1,
          slots: [
            { id: "sign", type: "sign" },
            { id: "who", type: "word", choices: ["Ann", "Ben"] },
          ],
        }}
        onSubmit={onSubmit}
      />,
    );
    fireEvent.click(screen.getByRole("radio", { name: "greater than" }));
    fireEvent.click(screen.getByRole("radio", { name: "Ben" }));
    fireEvent.click(check());
    expect(onSubmit).toHaveBeenLastCalledWith({ input: "slots", rows: [{ sign: ">", who: "Ben" }] });
    fireEvent.click(screen.getByRole("radio", { name: "greater than" }));
    fireEvent.click(check());
    expect(onSubmit).toHaveBeenLastCalledWith({ input: "slots", rows: [{ sign: null, who: "Ben" }], attempt: 2 });
  });

  it("puts symbol keys in the text where the cursor is, up to 120 characters", () => {
    const onSubmit = vi.fn();
    renderWithStrata(<OpenAnswerBoard stimulus={{ ...base, keys: ["×", "<"] }} onSubmit={onSubmit} />);
    const box = screen.getByLabelText<HTMLInputElement>("Your answer");
    expect(box).toHaveAttribute("maxlength", "120");
    fireEvent.change(box, { target: { value: "34" } });
    box.setSelectionRange(1, 1);
    fireEvent.click(screen.getByRole("button", { name: "times" }));
    expect(box).toHaveValue("3×4");
    expect(box.selectionStart).toBe(2);
    fireEvent.click(check());
    expect(onSubmit).toHaveBeenLastCalledWith({ input: "text", text: "3×4" });
    fireEvent.change(box, { target: { value: "x".repeat(120) } });
    fireEvent.click(screen.getByRole("button", { name: "less than" }));
    expect(box).toHaveValue("x".repeat(120));
  });
});
