// Second review pass of the MEP boards: controlled answers, private answers, custom renderers and small board faults.
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { ExerciseBoard, type ExerciseStimulus } from "../../src/components/exercise-board";
import { ManipulativesBoard, type ManipulativesResponse } from "../../src/components/manipulatives";
import { OpenAnswerBoard, type RubricStimulus } from "../../src/components/open-answer";
import { PathCountBoard, type PathCountStimulus } from "../../src/components/path-count";
import { PenCanvas, type PenCanvasStimulus } from "../../src/components/pen-canvas";
import { PictureScene } from "../../src/components/picture-scene";
import { verdictSentence } from "../../src/lib/verdict";
import { renderWithStrata } from "../../src/testing";
import rounds from "./fixtures/mep-rounds.json";

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
const round = (label: string) =>
  (rounds as unknown as { label: string; stimulus: unknown; answer: unknown }[]).find((r) =>
    r.label.startsWith(label),
  )!;

const text: RubricStimulus = { kind: "rubric", instruction: "Say a number.", input: "text" };

describe("controlled answers", () => {
  it("follows a rubric value that changes after mount, and submits it", () => {
    const onSubmit = vi.fn();
    const stimulus = text as unknown as ExerciseStimulus;
    const board = (v: string) => (
      <ExerciseBoard stimulus={stimulus} value={{ input: "text", text: v }} onSubmit={onSubmit} />
    );
    const { rerender } = render(board("7"));
    rerender(board("8"));
    expect(screen.getByRole("textbox")).toHaveValue("8");
    click("Check");
    expect(onSubmit).toHaveBeenCalledWith({ input: "text", text: "8" });
  });

  it("keeps a typed draft while the app echoes it, and an uncontrolled default is only a start", () => {
    const { rerender } = render(<OpenAnswerBoard stimulus={text} defaultValue={{ input: "text", text: "a" }} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "  " } });
    rerender(<OpenAnswerBoard stimulus={text} defaultValue={{ input: "text", text: "a" }} />);
    expect(screen.getByRole("textbox")).toHaveValue("  ");
  });

  it("takes on a new manipulatives arrangement and carries its log on", () => {
    const stimulus = {
      kind: "manipulatives",
      items: [{ kind: "counter" }],
      zones: [{ id: "a", label: "A" }],
    } as const;
    const saved = (n: number): ManipulativesResponse => ({
      zones: { a: { counter: n } },
      sticks: [],
      inputs: {},
      events: [{ seq: 4, t_ms: 10, pointer: "key", action: "drop", x: 0, y: 0 }],
    });
    const onChange = vi.fn();
    const { rerender, container } = render(
      <ManipulativesBoard stimulus={stimulus} value={saved(1)} onChange={onChange} />,
    );
    rerender(<ManipulativesBoard stimulus={stimulus} value={saved(3)} onChange={onChange} />);
    expect(container.querySelectorAll('[data-zone="a"] li')).toHaveLength(3);
    click(/^Add one to/);
    const sent = onChange.mock.calls[0]![0] as ManipulativesResponse;
    expect(sent.zones.a).toEqual({ counter: 4 });
    expect(sent.events.map((e) => e.seq)).toEqual([4, 5]);
  });

  it("restores a picture scene and continues its log", () => {
    const onChange = vi.fn();
    const scene = {
      nodes: [
        {
          id: "c",
          type: "object" as const,
          at: [100, 100] as const,
          size: 80,
          props: { kind: "car" },
          interactive: "drag" as const,
        },
      ],
    };
    const first = {
      t: 500,
      type: "drag" as const,
      node: "c",
      from: [100, 100] as const,
      to: [300, 100] as const,
      drop: null,
      pointer: "mouse" as const,
    };
    render(
      <PictureScene
        scene={scene}
        alt="A car"
        response={{ events: [first], state: { c: { at: [300, 100], in: null } } }}
        onChange={onChange}
      />,
    );
    const car = button(/car/);
    fireEvent.keyDown(car, { key: "Enter" });
    fireEvent.keyDown(car, { key: "ArrowRight" });
    const sent = onChange.mock.calls.at(-1)![0] as { events: { from: number[]; t: number }[] };
    expect(sent.events[0]).toEqual(first);
    expect(sent.events[1]!.from).toEqual([300, 100]);
    expect(sent.events[1]!.t).toBeGreaterThanOrEqual(500);
  });

  it("draws a saved route and can check it", () => {
    const r = round("path_count sum-route");
    const onSubmit = vi.fn();
    renderWithStrata(
      <PathCountBoard stimulus={r.stimulus as PathCountStimulus} value={r.answer as object} onSubmit={onSubmit} />,
    );
    click("Check");
    expect(onSubmit).toHaveBeenCalledWith(r.answer);
  });
});

describe("private answers and verdicts", () => {
  const secret: RubricStimulus = { ...text, private: true };

  it("reports no draft of a private answer, and claims nothing unless the app does", () => {
    const onChange = vi.fn();
    const onSubmit = vi.fn();
    const { rerender } = render(<OpenAnswerBoard stimulus={secret} onChange={onChange} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "mine" } });
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.queryByText("Your answer is not saved.")).toBeNull();
    click("Check");
    expect(onSubmit).toHaveBeenCalledWith({ input: "text", text: "mine" });
    rerender(<OpenAnswerBoard stimulus={secret} privacyGuaranteed />);
    expect(screen.getByText("Your answer is not saved.")).toBeInTheDocument();
  });

  it.each(["review", "unsure", "unscored"])("locks a rubric answer that is %s", (reason) => {
    render(
      <ExerciseBoard
        stimulus={text as unknown as ExerciseStimulus}
        value={{ input: "text", text: "x" }}
        verdict={{ correct: false, score: 0, reason }}
        onSubmit={vi.fn()}
      />,
    );
    expect(screen.getByRole("textbox")).toBeDisabled();
    expect(button("Check")).toBeDisabled();
  });

  it("leaves a custom renderer its verdict and its retry", () => {
    const verdict = { correct: false, score: 0, reason: "unsure" };
    const seen = vi.fn();
    render(
      <ExerciseBoard
        stimulus={{ kind: "mine" } as unknown as ExerciseStimulus}
        verdict={verdict}
        onSubmit={vi.fn()}
        registry={{
          mine: (p) => {
            seen(p.verdict, p.disabled, typeof p.onChange);
            return <span>mine</span>;
          },
        }}
      />,
    );
    expect(seen).toHaveBeenLastCalledWith(verdict, false, "function");
    expect(button("Check")).toBeEnabled();
  });

  it("says a sentence for a verdict with none, on the calendar board too", () => {
    expect(verdictSentence({ correct: true })).toBe("Right");
    expect(verdictSentence({ correct: false })).toBe("Not yet");
    expect(verdictSentence({ correct: false, reason: "answered" })).toBe("Thank you.");
    expect(verdictSentence({ correct: false, feedback: "Count again." })).toBe("Count again.");
    for (const label of ["calendar_days month_ordinal", "path_count sum-route", "game_engine grid"]) {
      const { unmount } = renderWithStrata(
        <ExerciseBoard stimulus={round(label).stimulus as ExerciseStimulus} verdict={{ correct: false, score: 0 }} />,
      );
      expect(screen.getByText("Not yet")).toBeInTheDocument();
      unmount();
    }
  });
});

describe("board details", () => {
  it("draws the stamp asked for, keeps keyboard stamps in their box and can clear a full, empty sheet", () => {
    const stimulus = round("pen_canvas place").stimulus as PenCanvasStimulus;
    const onChange = vi.fn();
    const { container, unmount } = render(<PenCanvas stimulus={stimulus} onChange={onChange} />);
    for (let i = 0; i < 9; i++) click("Stamp a star in box 1");
    expect(container.querySelectorAll('polygon[data-stamp][data-kind="star"]')).toHaveLength(9);
    const at = (onChange.mock.calls.at(-1)![0] as { events: { at: [number, number] }[] }).events.map((e) => e.at);
    const xs = stimulus.scene.regions[0]!.polygon.map((p) => p[0]);
    const ys = stimulus.scene.regions[0]!.polygon.map((p) => p[1]);
    for (const [x, y] of at) {
      expect(x).toBeGreaterThanOrEqual(Math.min(...xs));
      expect(x).toBeLessThanOrEqual(Math.max(...xs));
      expect(y).toBeGreaterThanOrEqual(Math.min(...ys));
      expect(y).toBeLessThanOrEqual(Math.max(...ys));
    }
    expect(new Set(at.map(String)).size).toBe(9);
    unmount();
    const events = Array.from({ length: 2000 }, (_, i) => ({
      type: "fill" as const,
      object: "nothing",
      ink: "red",
      seq: i + 1,
      t: i,
    }));
    render(<PenCanvas stimulus={stimulus} defaultValue={{ kind: "canvas", version: 1, events, submittedAt: 0 }} />);
    expect(button("Clear")).toBeEnabled();
  });

  it("gives no more sticks than the spares, and takes them back", () => {
    const stimulus = {
      kind: "manipulatives",
      items: [{ kind: "stick", supply: 1 }],
      zones: [],
      sticks: {
        slots: [
          { id: "a", x1: 0, y1: 0, x2: 40, y2: 0 },
          { id: "b", x1: 0, y1: 40, x2: 40, y2: 40 },
        ],
        preset: [],
      },
    } as const;
    render(<ManipulativesBoard stimulus={stimulus} />);
    click("Sticks");
    click(/Stick place 1/);
    click(/Stick place 2/);
    expect(button(/Stick place 2/)).toHaveAccessibleName("Stick place 2, empty");
    expect(button("Sticks")).toBeDisabled();
  });

  it("does not move a preset counter for one deleted while held", () => {
    const stimulus = {
      kind: "manipulatives",
      items: [{ kind: "counter" }],
      zones: [
        { id: "a", label: "A", preset: { counter: 1 } },
        { id: "b", label: "B" },
      ],
    } as const;
    const onChange = vi.fn();
    const { container } = render(<ManipulativesBoard stimulus={stimulus} onChange={onChange} />);
    click(/^Add one to A/);
    const added = container.querySelector<HTMLButtonElement>('[data-zone="a"] li button')!;
    fireEvent.click(added);
    fireEvent.keyDown(added, { key: "Delete" });
    fireEvent.click(container.querySelector('[data-zone="b"]')!);
    expect((onChange.mock.calls.at(-1)![0] as ManipulativesResponse).zones.a).toEqual({ counter: 1 });
  });

  it("lets nought be chosen at once", () => {
    const onChange = vi.fn();
    renderWithStrata(
      <PathCountBoard stimulus={round("path_count crossings").stimulus as PathCountStimulus} onChange={onChange} />,
    );
    click("One fewer Crossings");
    expect(onChange).toHaveBeenLastCalledWith({ count: 0 });
  });
});
