import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { SpokenAnswerBoard, type SpokenAnswerStimulus } from "../../src/components/spoken-answer";
import { renderWithStrata } from "../../src/testing";
import { fakeMicrophone } from "../../src/testing/microphone";

const stimulus: SpokenAnswerStimulus = {
  kind: "spoken_answer",
  speaker: "pupil",
  capture: "speech",
  turns: [
    { id: "t1", say: "How many animals are there?", input: "speech", choices: ["1", "2"] },
    { id: "t2", say: "How old are you?", input: "completion", private: true },
  ],
};
const talk = () => screen.getByRole("button", { name: "Talk" });
const adult = () => screen.queryByRole("button", { name: "They answered" });
const press = (el: HTMLElement) => fireEvent.click(el);

async function say() {
  press(talk());
  press(await screen.findByRole("button", { name: "Stop" }));
}

afterEach(() => vi.useRealTimers());

describe("SpokenAnswerBoard", () => {
  it("records a turn, keeps only the words, and confirms a private turn by an adult", async () => {
    const onSubmit = vi.fn();
    const onTurn = vi.fn();
    const recognise = vi.fn(async () => ({ text: "one", confidence: 0.9 }));
    renderWithStrata(
      <SpokenAnswerBoard stimulus={stimulus} recognise={recognise} onTurn={onTurn} onSubmit={onSubmit} />,
      { microphone: fakeMicrophone() },
    );
    expect(adult()).toBeNull();
    await say();
    await waitFor(() => expect(onTurn).toHaveBeenCalled());
    expect(onTurn.mock.calls[0]![0]).toEqual({
      id: "t1",
      input: "speech",
      text: "one",
      confidence: 0.9,
      attempt: 1,
    });
    press(screen.getByRole("button", { name: "Next" }));
    expect(screen.queryByRole("button", { name: "Talk" })).toBeNull();
    press(adult()!);
    press(screen.getByRole("button", { name: "Done" }));
    const sent = onSubmit.mock.calls[0]![0];
    expect(sent.turns[1]).toEqual({ id: "t2", input: "completion", done: true, by: "adult" });
    expect(sent.events.map((e: { type: string }) => e.type)).toEqual(["record_start", "record_stop", "adult"]);
    expect(recognise).toHaveBeenCalledTimes(1);
  });

  it("asks once more, then offers the choices and the adult", async () => {
    const onChange = vi.fn();
    renderWithStrata(
      <SpokenAnswerBoard
        stimulus={stimulus}
        recognise={async () => ({ text: "mm", confidence: 0.4 })}
        onChange={onChange}
      />,
      { microphone: fakeMicrophone() },
    );
    await say();
    await screen.findByText("Say it again.");
    expect(screen.queryByRole("radio")).toBeNull();
    await say();
    await screen.findByText("Ask a grown-up.");
    expect(adult()).toBeInTheDocument();
    press(screen.getByRole("radio", { name: "1" }));
    expect(onChange.mock.lastCall![0].turns).toEqual([{ id: "t1", input: "choice", selected: ["1"] }]);
  });

  it.each([
    ["no recogniser", undefined, fakeMicrophone()],
    ["a refused microphone", async () => ({ text: "1", confidence: 1 }), fakeMicrophone({ refuse: "Blocked." })],
    ["a recogniser that cannot", async () => null, fakeMicrophone()],
  ])("offers the adult with %s", async (_, recognise, microphone) => {
    renderWithStrata(<SpokenAnswerBoard stimulus={stimulus} recognise={recognise} />, { microphone });
    if (recognise) {
      press(talk());
      const stop = await waitFor(() => screen.queryByRole("button", { name: "Stop" }) ?? screen.getByRole("alert"));
      if (stop.tagName === "BUTTON") press(stop);
    }
    await waitFor(() => expect(adult()).toBeInTheDocument());
  });

  it("shows the server's mark and hint, and locks a right turn", () => {
    renderWithStrata(
      <SpokenAnswerBoard stimulus={stimulus} results={[{ id: "t1", status: "correct", feedback: "One turtle." }]} />,
    );
    expect(screen.getByText("Right")).toBeInTheDocument();
    expect(screen.getByText("One turtle.")).toBeInTheDocument();
    expect(adult()).toBeDisabled();
  });

  it("hides the picture before asking", () => {
    vi.useFakeTimers();
    const scene = { nodes: [{ id: "n", type: "object" as const, at: [0, 0] as const, props: { kind: "apple" } }] };
    renderWithStrata(<SpokenAnswerBoard stimulus={{ ...stimulus, scene, cover_after_s: 20 }} />);
    expect(screen.queryByText("How many animals are there?")).toBeNull();
    act(() => vi.advanceTimersByTime(20_000));
    expect(screen.getByText("How many animals are there?")).toBeInTheDocument();
    expect(screen.queryByLabelText("Picture to remember")).toBeNull();
  });
});
