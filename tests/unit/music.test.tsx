import * as React from "react";
import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { renderWithStrata } from "../../src/testing";
import { BeatTap, PitchLadder, playTone, scoreTaps, StepSequencer } from "../../src/index";

const rows = [{ label: "Drum", frequency: 120 }];

function Seq({ onPlay }: { onPlay?: () => void }) {
  const [steps, set] = React.useState([[false, false, false, false]]);
  return (
    <StepSequencer label="Make a rhythm" rows={rows} steps={steps} onChange={set} muted onPlay={onPlay} active={1} />
  );
}

afterEach(() => vi.useRealTimers());

describe("playTone", () => {
  it("says false when there is no audio, true when there is", () => {
    expect(playTone(440)).toBe(false);
    const osc = {
      frequency: { value: 0 },
      connect: vi.fn(() => ({ connect: vi.fn() })),
      start: vi.fn(),
      stop: vi.fn(),
    };
    const param = { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() };
    vi.stubGlobal(
      "AudioContext",
      class {
        currentTime = 0;
        destination = {};
        createOscillator = () => osc;
        createGain = () => ({ gain: param, connect: () => ({ connect: vi.fn() }) });
      },
    );
    expect(playTone(440, 100, 2)).toBe(true);
    expect(osc.start).toHaveBeenCalled();
    vi.stubGlobal(
      "AudioContext",
      class {
        constructor() {
          throw new Error("no");
        }
      },
    );
    vi.unstubAllGlobals();
  });
});

describe("StepSequencer", () => {
  it("switches beats on and off, names them, marks the playing one and plays", async () => {
    const onPlay = vi.fn();
    renderWithStrata(<Seq onPlay={onPlay} />);
    const beat = screen.getByRole("button", { name: "Drum, beat 3, off" });
    await userEvent.click(beat);
    expect(screen.getByRole("button", { name: "Drum, beat 3, on" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Drum, beat 2, off" })).toHaveAttribute("data-active");
    await userEvent.click(screen.getByRole("button", { name: "Play" }));
    expect(onPlay).toHaveBeenCalled();
  });
  it("sounds a beat when it goes on unless muted", async () => {
    const onChange = vi.fn();
    renderWithStrata(<StepSequencer label="Tune" rows={rows} steps={[[false, false]]} onChange={onChange} />);
    await userEvent.click(screen.getByRole("button", { name: "Drum, beat 1, off" }));
    expect(onChange).toHaveBeenCalledWith([[true, false]]);
  });
  it("refuses ragged or empty steps", () => {
    expect(() => renderWithStrata(<StepSequencer label="x" rows={rows} steps={[]} onChange={() => {}} />)).toThrow(
      RangeError,
    );
  });
});

describe("scoreTaps", () => {
  it("matches each beat to its nearest tap within the tolerance", () => {
    const s = scoreTaps([10, 510, 1300], 500, 3, 100);
    expect(s.map((x) => x.hit)).toEqual([true, true, false]);
    expect(s[1]!.offset).toBe(10);
    expect(s[2]!.offset).toBeNull();
  });
  it("uses a tap once and refuses nonsense", () => {
    expect(scoreTaps([0], 100, 2).map((x) => x.hit)).toEqual([true, false]);
    expect(() => scoreTaps([], 0, 1)).toThrow(RangeError);
  });
});

describe("BeatTap", () => {
  it("lights the beats, times taps and reports them at the end", () => {
    vi.useFakeTimers();
    const onFinish = vi.fn();
    renderWithStrata(<BeatTap label="Tap with the beat" pulse={500} beats={3} muted onFinish={onFinish} />);
    expect(screen.getByRole("button", { name: "Tap" })).toBeDisabled();
    act(() => screen.getByRole("button", { name: "Start" }).click());
    expect(screen.getByRole("listitem", { name: "Beat 1, now" })).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(screen.getByRole("listitem", { name: "Beat 2, now" })).toBeInTheDocument();
    act(() => screen.getByRole("button", { name: "Tap" }).click());
    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish.mock.calls[0]![0]).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Start" })).toBeEnabled();
  });
});

const tones = [
  { key: "a", frequency: 220, volume: 0.6, ms: 300 },
  { key: "b", frequency: 880, volume: 0.1, ms: 600 },
];

describe("PitchLadder", () => {
  it("names each sound in words, picks one and shows states", async () => {
    const onPick = vi.fn();
    renderWithStrata(
      <PitchLadder
        label="Which is higher?"
        tones={tones}
        onPick={onPick}
        marks={{ picked: "Picked", right: "Right", wrong: "Not this one" }}
        state={(k) => (k === "a" ? "wrong" : "open")}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Pick sound 2, high, quiet and long" }));
    expect(onPick).toHaveBeenCalledWith("b");
    expect(
      screen.getByRole("button", { name: "Pick sound 1, low, loud and medium length: Not this one" }),
    ).toHaveTextContent("Not this one");
    await userEvent.click(screen.getByRole("button", { name: "Hear sound 1" }));
  });
  it("is locked when asked and needs two sounds", () => {
    renderWithStrata(
      <PitchLadder
        label="x"
        tones={tones}
        onPick={() => {}}
        marks={{ picked: "a", right: "b", wrong: "c" }}
        locked
        muted
      />,
    );
    expect(screen.getByRole("button", { name: /Pick sound 1/ })).toBeDisabled();
    expect(() =>
      renderWithStrata(
        <PitchLadder
          label="x"
          tones={tones.slice(0, 1)}
          onPick={() => {}}
          marks={{ picked: "a", right: "b", wrong: "c" }}
        />,
      ),
    ).toThrow(RangeError);
  });
});

describe("PitchLadder by ear", () => {
  it("draws no rung and names no quality, so the sound has to be heard", () => {
    const tones = [
      { key: "a", frequency: 220, volume: 0.1, ms: 300 },
      { key: "b", frequency: 880, volume: 0.8, ms: 900 },
    ];
    const { container } = renderWithStrata(
      <PitchLadder
        label="Which is higher?"
        tones={tones}
        byEar
        onPick={() => {}}
        marks={{ picked: "P", right: "R", wrong: "W" }}
      />,
    );
    expect(container.querySelector("[data-rung]")).toBeNull();
    expect(screen.getByRole("button", { name: "Pick sound 2" })).toBeInTheDocument();
  });
});

describe("review fixes", () => {
  it("keeps the beat clock when muted changes mid-run", () => {
    vi.useFakeTimers();
    const onFinish = vi.fn();
    const { rerender } = renderWithStrata(
      <BeatTap label="t" pulse={500} beats={3} muted={false} onFinish={onFinish} />,
    );
    act(() => screen.getByRole("button", { name: "Start" }).click());
    act(() => {
      vi.advanceTimersByTime(750);
    });
    rerender(<BeatTap label="t" pulse={500} beats={3} muted onFinish={onFinish} />);
    expect(screen.getByRole("listitem", { name: "Beat 2, now" })).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(onFinish).toHaveBeenCalledTimes(1);
  });
});
