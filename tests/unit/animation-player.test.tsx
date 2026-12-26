import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { AnimationPlayer } from "../../src";
import { renderWithStrata } from "../../src/testing";
import { bounce, thud } from "../../stories/fixtures/animations";

const impacts = [
  { t: 0.5, speed: 4 },
  { t: 2, speed: 1 },
];

/** jsdom has no CSS animations: the frame's document is given one to hold. */
function animationIn(frame: HTMLIFrameElement) {
  const animation = { pause: vi.fn(), currentTime: -1 };
  Object.assign(frame.contentDocument!, { getAnimations: () => [animation] });
  act(() => void fireEvent.load(frame));
  return animation;
}

/** Nor Web Audio: the context records what it is asked to play. */
function audio() {
  const started: { when: number; rate: number; level: number; cutoff: number; stopped: number }[] = [];
  const resume = vi.fn(async () => {});
  class Context {
    currentTime = 0;
    destination = {};
    resume = resume;
    close = vi.fn(async () => {});
    decodeAudioData = async () => ({
      duration: 0.25,
      sampleRate: 4,
      getChannelData: () => new Float32Array([0.5]),
    });
    createBiquadFilter() {
      const node = { type: "", frequency: { value: 0 }, connect: (to: unknown) => to };
      return node;
    }
    createGain() {
      let level = 0;
      return {
        gain: { setValueAtTime: (v: number) => void (level ||= v), linearRampToValueAtTime: () => {} },
        get level() {
          return level;
        },
        connect: (to: unknown) => to,
      };
    }
    createBufferSource() {
      const hit = { when: 0, rate: 1, level: 0, cutoff: 0, stopped: 0 };
      let tone: { frequency: { value: number } };
      let gain: { level: number };
      const source = {
        buffer: null,
        playbackRate: { value: 1 },
        connect(node: typeof tone) {
          tone = node;
          return {
            connect: (next: typeof gain) => {
              gain = next;
              return { connect: () => {} };
            },
          };
        },
        start(when: number) {
          Object.assign(hit, {
            when,
            rate: source.playbackRate.value,
            level: gain.level,
            cutoff: tone.frequency.value,
          });
          started.push(hit);
        },
        stop: () => void hit.stopped++,
      };
      return source;
    }
  }
  vi.stubGlobal("AudioContext", Context);
  return { started, resume };
}

afterEach(() => void vi.unstubAllGlobals());

describe("AnimationPlayer", () => {
  it("shows the drawing in a frame that runs no script and loads nothing from elsewhere", () => {
    renderWithStrata(<AnimationPlayer label="Ball" svg={bounce} duration={3} />);
    const frame = screen.getByTitle<HTMLIFrameElement>("Ball");
    expect(frame.getAttribute("sandbox")).toBe("allow-same-origin");
    expect(frame.getAttribute("srcdoc")).toContain("default-src 'none'");
    expect(frame.getAttribute("srcdoc")).not.toContain("prefers-reduced-motion");
    expect(frame.getAttribute("srcdoc")).toContain("@keyframes ball");
    expect(frame.style.aspectRatio).toBe("1.5 / 1");
  });

  it("holds the animation at the clock's time", async () => {
    const user = userEvent.setup();
    renderWithStrata(<AnimationPlayer label="Ball" svg={bounce} duration={3} />);
    const animation = animationIn(screen.getByTitle("Ball"));
    expect(animation.pause).toHaveBeenCalled();
    expect(animation.currentTime).toBe(0);
    act(() => screen.getByRole("slider", { name: /Seek/ }).focus());
    await user.keyboard("{End}");
    expect(animation.currentTime).toBeCloseTo(2999);
  });

  it("plays one take at each hit, softer hits quieter, duller and higher, and stops them on pause", async () => {
    const { started, resume } = audio();
    const user = userEvent.setup();
    renderWithStrata(<AnimationPlayer label="Ball" svg={bounce} duration={3} impacts={impacts} sound={thud()} />);
    // The take is fetched and decoded before there is anything to queue.
    await act(() => new Promise((done) => setTimeout(done, 50)));
    await user.click(screen.getByRole("button", { name: "Play" }));
    expect(resume).toHaveBeenCalled();
    await waitFor(() => expect(started).toHaveLength(2));
    const [hard, soft] = started;
    expect(hard!.when).toBeCloseTo(0.5, 1);
    expect(soft!.when).toBeCloseTo(2, 1);
    expect(hard!.level).toBeGreaterThan(soft!.level);
    expect(hard!.cutoff).toBeGreaterThan(soft!.cutoff);
    expect(soft!.rate).toBeGreaterThan(hard!.rate);
    await user.click(screen.getByRole("button", { name: "Pause" }));
    // Once when it was queued to end, once by the pause.
    expect(hard!.stopped).toBe(2);
  });

  it("queues the new hits when they change during play, and not for an equal list", async () => {
    const { started } = audio();
    const user = userEvent.setup();
    const sound = thud();
    const player = (list: typeof impacts) => (
      <AnimationPlayer label="Ball" svg={bounce} duration={3} impacts={list} sound={sound} />
    );
    const { rerender } = renderWithStrata(player(impacts));
    await act(() => new Promise((done) => setTimeout(done, 50)));
    await user.click(screen.getByRole("button", { name: "Play" }));
    await waitFor(() => expect(started).toHaveLength(2));
    rerender(player([...impacts]));
    expect(started).toHaveLength(2);
    rerender(player([{ t: 2.5, speed: 2 }]));
    expect(started).toHaveLength(3);
    expect(started[0]!.stopped).toBe(2);
  });

  it("is silent without a take", async () => {
    const { started } = audio();
    const user = userEvent.setup();
    renderWithStrata(<AnimationPlayer label="Ball" svg={bounce} duration={3} impacts={impacts} />);
    await user.click(screen.getByRole("button", { name: "Play" }));
    expect(started).toHaveLength(0);
  });
});
