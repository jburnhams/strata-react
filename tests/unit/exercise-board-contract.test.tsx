import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { ExerciseBoard, MEP_BOARD_KINDS, type ExerciseStimulus, type ExerciseVerdict } from "../../src";
import { renderWithStrata } from "../../src/testing";
import rounds from "./fixtures/mep-rounds.json";

// `fixtures/mep-rounds.json` holds rounds built by `strata_python.maths.*@1` (stimulus, and the generator's own example
// of a correct response): what the server really sends, so a board that expects another shape fails here.

type Round = { generator: string; label: string; stimulus: Record<string, unknown>; answer: unknown };
const ROUNDS = rounds as unknown as Round[];
const stimulusOf = (r: Round) => r.stimulus as unknown as ExerciseStimulus;
const unjudged = (reason: string): ExerciseVerdict => ({ correct: false, score: 0, reason });

describe("ExerciseBoard with real strata_python.maths rounds", () => {
  it("has a round for every picture, pen and game kind the generators emit", () => {
    const seen = new Set(ROUNDS.map((r) => r.stimulus.kind));
    // `picture_scene` is a library payload, not a generator's.
    expect([...MEP_BOARD_KINDS].filter((k) => !seen.has(k))).toEqual(["picture_scene"]);
    expect([...seen].filter((k) => !(MEP_BOARD_KINDS as readonly unknown[]).includes(k))).toEqual([]);
  });

  it.each(ROUNDS.map((r) => [r.label, r] as const))("renders %s, empty and answered", (_, round) => {
    const errors = vi.spyOn(console, "error");
    for (const value of [undefined, round.answer ?? undefined]) {
      const { container } = renderWithStrata(
        <ExerciseBoard stimulus={stimulusOf(round)} value={value} onSubmit={() => {}} />,
      );
      expect(screen.queryByText("Unsupported exercise")).toBeNull();
      const board = container.querySelector(`[data-stimulus-kind="${String(round.stimulus.kind)}"]`);
      expect(board).not.toBeNull();
      expect(board!.textContent).not.toBe("");
      cleanup();
    }
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it.each(ROUNDS.map((r) => [r.label, r] as const))("never shows an unjudged %s as wrong", (_, round) => {
    for (const reason of ["answered", "review", "unsure", "unscored"]) {
      const { container } = renderWithStrata(
        <ExerciseBoard
          stimulus={stimulusOf(round)}
          value={round.answer ?? undefined}
          verdict={unjudged(reason)}
          onSubmit={() => {}}
        />,
      );
      // The server's own question may say "wrong" ("Cross the wrong ones"): that is not a mark.
      const prompt = String((round.stimulus as { prompt?: string }).prompt ?? "");
      expect(container.textContent!.replace(prompt, "")).not.toMatch(/not quite|not yet|incorrect|wrong/i);
      // A cell painted red uses the danger tint as its colour; only other uses of it would be a mark.
      expect(container.querySelector('.border-danger, .bg-danger-subtle:not([aria-label$="red"])')).toBeNull();
      cleanup();
    }
  });

  it.each(ROUNDS.filter((r) => r.answer !== null).map((r) => [r.label, r] as const))(
    "submits the generator's answer to %s unchanged",
    async (_, round) => {
      const onSubmit = vi.fn();
      renderWithStrata(<ExerciseBoard stimulus={stimulusOf(round)} value={round.answer} onSubmit={onSubmit} />);
      const button = screen.queryAllByRole("button", { name: /^(check|done)$/i }).at(-1);
      // A game is checked once it is over and "I did it" has no Check: their own tests cover those flows.
      const ownFlow =
        round.stimulus.kind === "game_engine" || (round.stimulus as { input?: string }).input === "completion";
      if (ownFlow) return;
      expect(button, "no Check button").toBeDefined();
      // A sheet with writing to read waits for the reader to arrive.
      await waitFor(() => expect(button).toBeEnabled(), { timeout: 10_000 });
      await userEvent.click(button!);
      // These add the Done or Check to the log, which the generator's example does not carry.
      const mode = (round.stimulus as { mode?: string }).mode;
      if (round.stimulus.kind === "clock_set" || mode === "rods" || mode === "cubes") {
        const { events: _, ...expected } = round.answer as Record<string, unknown>;
        const sent = onSubmit.mock.calls[0]![0] as { events?: { type?: string; action?: string }[] };
        expect(sent).toMatchObject(expected);
        // A count is a number alone; everything built or set says it was handed in.
        const last = sent.events?.at(-1);
        if ((round.stimulus as { task?: string }).task !== "count")
          expect(last?.action ?? last?.type).toBe(round.stimulus.kind === "clock_set" ? "done" : "check");
        return;
      }
      if (round.stimulus.kind === "manipulatives") {
        // The generator's example names only the field it judges (zones or sticks); the board sends all of them.
        expect(onSubmit.mock.calls[0]![0]).toMatchObject(round.answer as object);
        return;
      }
      if (round.stimulus.kind === "pen_canvas" || round.stimulus.kind === "mirror_fold") {
        // `submittedAt` is the time on the sheet, and `read` events are what this device made of the writing.
        const marks = (r: unknown) => (r as { events: { type: string }[] }).events.filter((e) => e.type !== "read");
        expect(marks(onSubmit.mock.calls[0]![0])).toEqual(marks(round.answer));
        return;
      }
      const sent = onSubmit.mock.calls[0]![0] as object;
      // Position boards add a `submit` event to the log; a typed answer carries no speech `confidence`.
      const expected = { ...(round.answer as Record<string, unknown>) };
      if (round.stimulus.kind === "position_ordinal") delete expected.events;
      if (round.stimulus.kind === "rubric") delete expected.confidence;
      expect(sent).toMatchObject(expected);
    },
  );

  // A few boards driven by hand from empty to the generator's answer: what the learner builds is what `check()` accepts
  // (each of these answers is the Python generator's own, so equality here is a pass there).
  const tap = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
  const type = (name: string | RegExp, text: string) =>
    fireEvent.change(screen.getByRole("textbox", { name }), { target: { value: text } });
  const play = (kind: string, label: RegExp, act: (round: Round) => void) => {
    const round = ROUNDS.find((r) => r.stimulus.kind === kind && label.test(r.label))!;
    const onSubmit = vi.fn();
    renderWithStrata(<ExerciseBoard stimulus={stimulusOf(round)} onSubmit={onSubmit} />);
    act(round);
    tap("Check");
    expect(onSubmit.mock.calls.at(-1)![0]).toMatchObject(round.answer as object);
  };

  it("builds an arrow diagram's missing numbers", () => {
    play("arrow_diagram", /./, (r) =>
      (r.answer as { values: number[] }).values.forEach((n, i) => type(`Missing number ${i + 1}`, String(n))),
    );
  });

  it("builds a bridge through ten", () => {
    play("part_whole", /bridge/, (r) =>
      (r.answer as { rows: number[][] }).rows[0]!.forEach((n, i) =>
        fireEvent.change(screen.getAllByRole("textbox")[i]!, { target: { value: String(n) } }),
      ),
    );
  });

  it("tops a box up with counters", () => {
    play("manipulatives", /top_up/, (r) => {
      const stimulus = r.stimulus as { zones: { preset: Record<string, number> }[] };
      const want = Object.values((r.answer as { zones: { z: Record<string, number> } }).zones.z)[0]!;
      for (let i = Object.values(stimulus.zones[0]!.preset)[0]!; i < want; i++) tap(/^Add one to/);
    });
  });

  it("writes a number sentence from tiles", () => {
    play("equation_from_picture", /fixed/, (r) => {
      const sentence = (r.answer as { sentences: string[][] }).sentences[0]!;
      for (const tile of [sentence[0]!, sentence[2]!, sentence[4]!]) tap(`Tile ${tile}`);
    });
  });
});
