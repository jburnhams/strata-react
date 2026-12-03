import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { holdSpeechStill } from "../../src/visual/capture";

// `strata-visual` holds speech still (issue #431): the function the runner injects into every page.

const originalPlay = HTMLMediaElement.prototype.play;
afterEach(() => {
  HTMLMediaElement.prototype.play = originalPlay;
  vi.unstubAllGlobals();
});

describe("holdSpeechStill", () => {
  it("makes play() a promise that never settles and speak() do nothing", async () => {
    const spoken: string[] = [];
    vi.stubGlobal("speechSynthesis", { speak: (u: string) => spoken.push(u) });
    holdSpeechStill();

    let settled = false;
    new Audio().play().then(
      () => (settled = true),
      () => (settled = true),
    );
    speechSynthesis.speak("hello" as unknown as SpeechSynthesisUtterance);
    await new Promise((r) => setTimeout(r, 20));

    expect(settled).toBe(false);
    expect(spoken).toEqual([]);
  });

  it("can be released, for a state about a later moment", async () => {
    const spoken: string[] = [];
    vi.stubGlobal("speechSynthesis", { speak: (u: string) => spoken.push(u) });
    holdSpeechStill();
    (window as unknown as { __strataVisualReleaseSpeech: () => void }).__strataVisualReleaseSpeech();
    speechSynthesis.speak("again" as unknown as SpeechSynthesisUtterance);
    expect(spoken).toEqual(["again"]);
    expect(HTMLMediaElement.prototype.play).toBe(originalPlay);
  });

  it("runs on a page with no speechSynthesis", () => {
    vi.stubGlobal("speechSynthesis", undefined);
    expect(() => holdSpeechStill()).not.toThrow();
  });
});
