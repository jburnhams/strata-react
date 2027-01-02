// A file of its own: `playTone` keeps its first `AudioContext`, and this one counts the notes.
import { act, fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { renderWithStrata } from "../../src/testing";
import { PitchLadder } from "../../src/index";

describe("PitchLadder beats", () => {
  it("plays a run of beats, gap apart, and another Hear takes its place", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: false });
    let sounded = 0;
    let silenced = 0;
    vi.stubGlobal(
      "AudioContext",
      class {
        currentTime = 0;
        destination = {};
        createOscillator = () => ({
          frequency: {},
          connect: (to: unknown) => to,
          start: () => sounded++,
          stop: (at?: number) => (silenced += at === undefined ? 1 : 0),
        });
        createGain = () => ({
          gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
          connect: (to: unknown) => to,
        });
      },
    );
    const beat = { frequency: 330, volume: 0.5, ms: 150, beats: 4 };
    const ladder = (muted: boolean, byEar = true) => (
      <PitchLadder
        muted={muted}
        label="Which is faster?"
        tones={[
          { key: "a", ...beat, gap: 300 },
          { key: "b", ...beat },
        ]}
        byEar={byEar}
        onPick={() => {}}
        marks={{ picked: "P", right: "R", wrong: "W" }}
      />
    );
    const { unmount, rerender, container } = renderWithStrata(ladder(false));
    const hear = (n: number) => act(() => fireEvent.click(screen.getByRole("button", { name: `Hear sound ${n}` })));
    hear(1);
    act(() => vi.advanceTimersByTime(300));
    expect(sounded).toBe(2);
    hear(2); // with no gap given, the beats touch
    act(() => vi.advanceTimersByTime(1000));
    expect(sounded).toBe(6);
    hear(1);
    const before = silenced;
    rerender(ladder(true)); // muting ends the note and the beats to come
    expect(silenced).toBe(before + 1);
    act(() => vi.advanceTimersByTime(2000));
    expect(sounded).toBe(7);
    rerender(ladder(false, false)); // with the drawing on, speed is seen and said
    expect(container.querySelectorAll("[data-beats] span")).toHaveLength(8);
    expect(screen.getByRole("button", { name: /Pick sound 1,.*, slow/ })).toBeInTheDocument();
    hear(1);
    unmount();
    vi.advanceTimersByTime(2000);
    expect(sounded).toBe(8);
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
});
