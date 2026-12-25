import * as React from "react";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { ExerciseBoard } from "../../src/components/exercise-board";
import {
  SpokenAnswerBoard,
  type SpokenAnswerResponse,
  type SpokenAnswerStimulus,
} from "../../src/components/spoken-answer";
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
  // The button reads "Stop" while the microphone is still opening, disabled then: a press in that moment is lost.
  const stop = await screen.findByRole("button", { name: "Stop" });
  await waitFor(() => expect(stop).toBeEnabled());
  press(stop);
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
      if (stop.tagName === "BUTTON") {
        await waitFor(() => expect(stop).toBeEnabled()); // as in `say`
        press(stop);
      }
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

  it.each([
    ["a private turn", { ...stimulus, turns: [{ ...stimulus.turns[0]!, private: true }] }],
    ["a whole class", { ...stimulus, speaker: "class" as const }],
  ])("never records %s", (_, s) => {
    const recognise = vi.fn(async () => ({ text: "1", confidence: 1 }));
    renderWithStrata(<SpokenAnswerBoard stimulus={s} recognise={recognise} />, { microphone: fakeMicrophone() });
    expect(screen.queryByRole("button", { name: "Talk" })).toBeNull();
    expect(adult()).toBeInTheDocument();
    expect(recognise).not.toHaveBeenCalled();
  });

  it("closes the microphone and reports nothing when the board locks mid-take", async () => {
    const recognise = vi.fn(async () => ({ text: "1", confidence: 1 }));
    const onTurn = vi.fn();
    const board = (disabled: boolean) => (
      <SpokenAnswerBoard stimulus={stimulus} recognise={recognise} onTurn={onTurn} disabled={disabled} />
    );
    const { rerender } = renderWithStrata(board(false), { microphone: fakeMicrophone() });
    press(talk());
    await screen.findByRole("button", { name: "Stop" });
    rerender(board(true));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Stop" })).toBeNull());
    expect(recognise).not.toHaveBeenCalled();
    expect(onTurn).not.toHaveBeenCalled();
  });

  it.each(["locked", "answered by an adult", "left"])("drops a late recognition once %s", async (how) => {
    let finish: (heard: { text: string; confidence: number }) => void = () => {};
    const recognise = () => new Promise<{ text: string; confidence: number }>((resolve) => (finish = resolve));
    const onChange = vi.fn();
    const s = { ...stimulus, capture: "either" as const };
    const board = (disabled: boolean) => (
      <SpokenAnswerBoard stimulus={s} recognise={recognise} onChange={onChange} disabled={disabled} />
    );
    const { rerender, unmount } = renderWithStrata(board(false), { microphone: fakeMicrophone() });
    await say();
    await screen.findByText("Listening");
    if (how === "locked") rerender(board(true));
    else if (how === "left") unmount();
    else press(adult()!);
    const calls = onChange.mock.calls.length;
    await act(async () => finish({ text: "1", confidence: 1 }));
    expect(onChange).toHaveBeenCalledTimes(calls);
    expect(screen.queryByText("Listening")).toBeNull();
  });

  it.each(["locks", "leaves"])("drops a take that settles as the board %s, before its effects run", async (how) => {
    let finish!: (heard: { text: string; confidence: number }) => void;
    const recognise = vi.fn(() => new Promise<{ text: string; confidence: number }>((resolve) => (finish = resolve)));
    const onTurn = vi.fn();
    let close!: () => void;
    function Board() {
      const [closed, setClosed] = React.useState(false);
      close = () => setClosed(true);
      // Runs in the commit, so the recogniser's answer is a microtask ahead of every passive effect.
      React.useLayoutEffect(() => {
        if (closed) finish({ text: "one", confidence: 0.9 });
      }, [closed]);
      if (closed && how === "leaves") return null;
      return <SpokenAnswerBoard stimulus={stimulus} recognise={recognise} onTurn={onTurn} disabled={closed} />;
    }
    renderWithStrata(<Board />, { microphone: fakeMicrophone() });
    await say();
    await waitFor(() => expect(recognise).toHaveBeenCalled());
    // Outside `act`, which would run the effects before the answer arrived.
    const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
    const was = env.IS_REACT_ACT_ENVIRONMENT;
    env.IS_REACT_ACT_ENVIRONMENT = false;
    try {
      close();
      await new Promise((resolve) => setTimeout(resolve, 20));
    } finally {
      env.IS_REACT_ACT_ENVIRONMENT = was;
    }
    expect(onTurn).not.toHaveBeenCalled();
  });

  it("asks the adult when the recogniser does not answer", async () => {
    renderWithStrata(
      <SpokenAnswerBoard stimulus={stimulus} recognise={() => new Promise(() => {})} recogniseSeconds={0.05} />,
      { microphone: fakeMicrophone() },
    );
    await say();
    await waitFor(() => expect(adult()).toBeEnabled());
    expect(screen.queryByText("Listening")).toBeNull();
  });

  it("logs the stop of a take that ran to its limit", async () => {
    const onChange = vi.fn();
    renderWithStrata(
      <SpokenAnswerBoard
        stimulus={stimulus}
        recognise={async () => ({ text: "1", confidence: 1 })}
        maxSeconds={1}
        onChange={onChange}
      />,
      { microphone: fakeMicrophone() },
    );
    press(talk());
    await screen.findByText("Thank you", {}, { timeout: 5000 });
    expect(onChange.mock.lastCall![0].events.map((e: { type: string }) => e.type)).toEqual([
      "record_start",
      "record_stop",
    ]);
  });

  it("follows the app's value and counts a restored take", async () => {
    const onTurn = vi.fn();
    const restored = {
      turns: [{ id: "t1", input: "speech" as const, text: "mm", confidence: 0.2, attempt: 1 }],
      events: [],
    };
    // A controlled parent: it echoes each change, and can throw the answer away.
    function Host() {
      const [value, setValue] = React.useState<SpokenAnswerResponse>(restored);
      return (
        <>
          <button type="button" onClick={() => setValue({ turns: [], events: [] })}>
            Reset
          </button>
          <SpokenAnswerBoard
            stimulus={{ ...stimulus, turns: [stimulus.turns[0]!] }}
            value={value}
            onChange={setValue}
            recognise={async () => ({ text: "mm", confidence: 0.4 })}
            onTurn={onTurn}
            onSubmit={() => {}}
          />
        </>
      );
    }
    renderWithStrata(<Host />, { microphone: fakeMicrophone() });
    await say();
    await waitFor(() => expect(onTurn).toHaveBeenCalled());
    expect(onTurn.mock.calls[0]![0].attempt).toBe(2);
    press(screen.getByRole("button", { name: "Reset" }));
    expect(screen.getByRole("button", { name: "Done" })).toBeDisabled();
    expect(screen.queryByText("Ask a grown-up.")).toBeNull();
  });

  it("lets a later adult answer replace an unsure mark", () => {
    renderWithStrata(
      <SpokenAnswerBoard stimulus={stimulus} results={[{ id: "t1", status: "unsure", reason: "say_again" }]} />,
    );
    press(adult()!);
    expect(screen.queryByText("Not sure")).toBeNull();
    expect(screen.getByText("Thank you")).toBeInTheDocument();
  });

  it("keeps each turn's mark and says the verdict once through ExerciseBoard", () => {
    const show = (verdict: object) =>
      renderWithStrata(
        <ExerciseBoard stimulus={stimulus} verdict={{ correct: false, score: 0, ...verdict }} onSubmit={() => {}} />,
      );
    const unjudged = show({ reason: "review", turns: [{ id: "t1", status: "unsure" }] });
    expect(screen.getByText("Not sure")).toBeInTheDocument();
    unjudged.unmount();
    show({ feedback: "Count again.", turns: [{ id: "t1", status: "incorrect", feedback: "Count again." }] });
    expect(screen.getAllByText("Count again.")).toHaveLength(1);
    expect(screen.getByText("Not yet")).toBeInTheDocument();
  });
});
