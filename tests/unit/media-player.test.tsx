import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { act, fireEvent, render, renderHook, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as React from "react";
import { useLocation } from "react-router";
import { MediaPlayer, SeekBar, useMediaElement, usePlayerWarnings, type MediaSource } from "../../src";
import { installFakeMedia, type FakeMedia } from "../utils/media";
import { installFakeIntersectionObserver, renderWithStrata } from "../../src/testing";
import { box } from "../../src/testing/layout";

// Issue #134. jsdom has no media engine, so tests/utils/media.ts plays the browser's decoder;
// the hook, the element's events and the components are the real ones.

let media: FakeMedia;
beforeEach(() => void (media = installFakeMedia()));
afterEach(() => media.uninstall());

const chapters: MediaSource[] = [
  { src: "/one.mp3", title: "Chapter one", duration: 600 },
  { src: "/two.mp3", title: "Chapter two", duration: 300 },
  { src: "/three.mp3", title: "Chapter three", duration: 900 },
];
const audio = (container: HTMLElement) => container.querySelector("audio") as HTMLAudioElement;

describe("useMediaElement", () => {
  function Probe() {
    const ref = React.useRef<HTMLAudioElement>(null);
    const m = useMediaElement(ref);
    return (
      <div>
        <audio ref={ref} src="/a.mp3" />
        <output aria-label="state">
          {JSON.stringify({
            playing: m.playing,
            time: m.time,
            duration: m.duration,
            volume: m.volume,
            ended: m.ended,
            error: m.error?.kind ?? null,
          })}
        </output>
        <button onClick={m.toggle}>toggle</button>
        <button onClick={() => m.seek(42)}>seek</button>
        <button onClick={() => m.setVolume(0)}>mute</button>
        <button onClick={() => m.setVolume(30)}>quiet</button>
      </div>
    );
  }
  const read = () => JSON.parse(screen.getByLabelText("state").textContent!);

  it("reports no duration until the element knows it, then follows play, time and the end", async () => {
    const user = userEvent.setup();
    const { container } = render(<Probe />);
    expect(read().duration).toBeNull();
    await act(async () => media.loaded(audio(container), 120));
    expect(read().duration).toBe(120);
    await user.click(screen.getByText("toggle"));
    expect(read().playing).toBe(true);
    act(() => media.tick(audio(container), 7.5));
    expect(read().time).toBe(7.5);
    await user.click(screen.getByText("toggle"));
    expect(read().playing).toBe(false);
    await user.click(screen.getByText("toggle"));
    act(() => media.end(audio(container)));
    expect(read()).toMatchObject({ playing: false, ended: true });
  });

  it("treats an infinite or NaN duration (a stream) as not known", () => {
    const { container } = render(<Probe />);
    act(() => media.loaded(audio(container), Infinity));
    expect(read().duration).toBeNull();
  });

  it("applies a seek made before the metadata loaded once it has", async () => {
    const user = userEvent.setup();
    const { container } = render(<Probe />);
    await user.click(screen.getByText("seek"));
    expect(read().time).toBe(0);
    act(() => media.loaded(audio(container), 120));
    expect(read().time).toBe(42);
  });

  it("mutes at 0 and unmutes at the level it is given", async () => {
    const user = userEvent.setup();
    render(<Probe />);
    await user.click(screen.getByText("mute"));
    expect(read().volume).toBe(0);
    await user.click(screen.getByText("quiet"));
    expect(read().volume).toBe(30);
  });

  it("catches a refused play() into error, and clears it when playing starts", async () => {
    const user = userEvent.setup();
    render(<Probe />);
    media.refuseNextPlay();
    await user.click(screen.getByText("toggle"));
    expect(read()).toMatchObject({ playing: false, error: "blocked" });
    await user.click(screen.getByText("toggle"));
    expect(read()).toMatchObject({ playing: true, error: null });
  });

  it("reports a load failure from the element", () => {
    const { container } = render(<Probe />);
    act(() => media.fail(audio(container), 4));
    expect(read().error).toBe("load");
  });

  it("hands back values that spread into the parts", () => {
    const { result } = renderHook(() => useMediaElement({ current: null }));
    expect(result.current).toMatchObject({ playing: false, duration: null, time: 0 });
  });
});

describe("SeekBar with an unknown duration", () => {
  it("is disabled, with no moving thumb", () => {
    render(<SeekBar time={0} duration={null} onSeek={() => {}} />);
    expect(screen.getByRole("slider", { name: "Seek" })).toBeDisabled();
  });
});

describe("MediaPlayer", () => {
  it("plays and pauses from Strata's controls, and names the play button by state", async () => {
    const user = userEvent.setup();
    const { container } = render(<MediaPlayer label="Interview" src="/a.mp3" controls="strata" />);
    act(() => media.loaded(audio(container), 125));
    expect(screen.getByRole("slider", { name: "Seek in Interview" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Play" }));
    expect(media.plays).toBe(1);
    await user.click(screen.getByRole("button", { name: "Pause" }));
    expect(screen.getByRole("button", { name: "Play" })).toBeInTheDocument();
  });

  it("disables the seek bar until the duration is known", () => {
    render(<MediaPlayer label="Interview" src="/a.mp3" controls="strata" />);
    expect(screen.getByRole("slider", { name: "Seek in Interview" })).toBeDisabled();
  });

  it("plays and pauses with the space bar, and seeks with J and L", async () => {
    const user = userEvent.setup();
    const { container } = render(<MediaPlayer label="Interview" src="/a.mp3" controls="strata" />);
    act(() => media.loaded(audio(container), 125));
    await user.keyboard(" ");
    expect(audio(container).paused).toBe(false);
    await user.keyboard("l");
    expect(audio(container).currentTime).toBe(10);
    await user.keyboard("j");
    expect(audio(container).currentTime).toBe(0);
  });

  it("leaves the keys alone when asked", async () => {
    const user = userEvent.setup();
    const { container } = render(<MediaPlayer label="Interview" src="/a.mp3" controls="strata" shortcuts={false} />);
    await user.keyboard(" ");
    expect(audio(container).paused).toBe(true);
  });

  it("names the element after its kind so the group and the element differ (issue #147)", () => {
    const { container } = render(<MediaPlayer label="Interview" src="/a.mp3" controls="strata" />);
    expect(audio(container)).toHaveAttribute("aria-label", "Interview, audio");
    expect(screen.getByRole("group", { name: "Interview" })).toBeInTheDocument();
  });

  describe("several players on one screen (issue #147)", () => {
    const two = () =>
      render(
        <div>
          <MediaPlayer label="First" src="/a.mp3" controls="strata" />
          <MediaPlayer label="Second" src="/b.mp3" controls="strata" />
        </div>,
      );
    const el = (container: HTMLElement, i: number) => container.querySelectorAll("audio")[i] as HTMLAudioElement;

    it("warns once in development that several players share the keys", () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      try {
        const first = two();
        expect(warn).toHaveBeenCalledTimes(1);
        first.unmount();
        two();
        expect(warn).toHaveBeenCalledTimes(1);
      } finally {
        warn.mockRestore();
      }
    });

    it("sends Space only to the player last played, then to the one pressed or focused", async () => {
      const user = userEvent.setup();
      const { container } = two();
      act(() => {
        media.loaded(el(container, 0), 100);
        media.loaded(el(container, 1), 100);
      });
      await user.click(
        within(screen.getByRole("group", { name: "First" })).getByRole("button", {
          name: /^play/i,
        }),
      );
      expect(el(container, 0).paused).toBe(false);
      expect(el(container, 1).paused).toBe(true);
      await user.keyboard(" ");
      expect(el(container, 0).paused).toBe(true);
      expect(el(container, 1).paused).toBe(true);
      await user.click(
        within(screen.getByRole("group", { name: "Second" })).getByRole("slider", {
          name: /seek/i,
        }),
      );
      await user.keyboard("k");
      expect(el(container, 1).paused).toBe(false);
      expect(el(container, 0).paused).toBe(true);
    });

    it("does not let a player with shortcuts off take the keys from the others", async () => {
      const user = userEvent.setup();
      const { container } = render(
        <div>
          <MediaPlayer label="First" src="/a.mp3" controls="strata" />
          <MediaPlayer label="Second" src="/b.mp3" controls="strata" />
          <MediaPlayer label="Third" src="/c.mp3" controls="strata" shortcuts={false} />
        </div>,
      );
      act(() => media.loaded(el(container, 0), 100));
      await user.click(
        within(screen.getByRole("group", { name: "First" })).getByRole("button", {
          name: /^play/i,
        }),
      );
      await user.click(within(screen.getByRole("group", { name: "Third" })).getByRole("slider", { name: /seek/i }));
      await user.keyboard(" ");
      expect(el(container, 0).paused).toBe(true);
    });

    it("leaves a player with shortcuts off out of it", async () => {
      const user = userEvent.setup();
      const { container } = render(
        <div>
          <MediaPlayer label="First" src="/a.mp3" controls="strata" />
          <MediaPlayer label="Second" src="/b.mp3" controls="strata" shortcuts={false} />
        </div>,
      );
      act(() => media.loaded(el(container, 0), 100));
      await user.keyboard(" ");
      expect(el(container, 0).paused).toBe(false);
    });
  });

  it("says a file could not be loaded and loads it again on Try again", async () => {
    const user = userEvent.setup();
    const { container } = render(<MediaPlayer label="Interview" src="/a.mp3" controls="strata" />);
    act(() => media.fail(audio(container), 4));
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Could not load this recording");
    expect(alert).toHaveTextContent("not supported or the file is not there");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(media.loads).toBe(1);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("says when the browser blocked playback, and does not offer a retry", async () => {
    const user = userEvent.setup();
    render(<MediaPlayer label="Interview" src="/a.mp3" controls="strata" />);
    media.refuseNextPlay();
    await user.click(screen.getByRole("button", { name: "Play" }));
    expect(screen.getByRole("status")).toHaveTextContent("blocked");
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("uses the browser's own bar for controls=native, and still reads the element", () => {
    const { container } = render(<MediaPlayer label="Interview" src="/a.mp3" controls="native" />);
    expect(audio(container)).toHaveAttribute("controls");
    expect(screen.queryByRole("button", { name: "Play" })).toBeNull();
  });

  it("uses the browser's bar on a touch device when controls=auto, and Strata's on a desktop", () => {
    const original = window.matchMedia;
    const query = (coarse: boolean) => (q: string) =>
      ({
        matches: coarse && q.includes("coarse"),
        media: q,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList;
    try {
      window.matchMedia = query(true);
      const touch = render(<MediaPlayer label="Interview" src="/a.mp3" />);
      expect(audio(touch.container)).toHaveAttribute("controls");
      touch.unmount();
      window.matchMedia = query(false);
      const desk = render(<MediaPlayer label="Interview" src="/a.mp3" />);
      expect(audio(desk.container)).not.toHaveAttribute("controls");
      expect(screen.getByRole("button", { name: "Play" })).toBeInTheDocument();
    } finally {
      window.matchMedia = original;
    }
  });

  it("keeps the chosen speed when another source loads", async () => {
    const user = userEvent.setup();
    const { container } = render(<MediaPlayer label="Book" sources={chapters} controls="strata" />);
    await user.click(screen.getByRole("button", { name: /Playback speed/ }));
    await user.click(await screen.findByRole("option", { name: "1.5×" }));
    expect(audio(container).playbackRate).toBe(1.5);
    await user.click(screen.getByRole("button", { name: "Next chapter" }));
    audio(container).load();
    expect(audio(container).playbackRate).toBe(1.5);
  });

  it("follows the new element when the kind changes, and still advances chapters", () => {
    const { container, rerender } = render(
      <MediaPlayer label="Book" kind="audio" sources={chapters} controls="strata" />,
    );
    rerender(<MediaPlayer label="Book" kind="video" sources={chapters} controls="strata" />);
    const video = container.querySelector("video") as HTMLVideoElement;
    expect(container.querySelector("audio")).toBeNull();
    act(() => media.loaded(video, 600));
    expect(screen.getByRole("slider", { name: "Seek in Book" })).toBeEnabled();
    act(() => media.end(video));
    expect(video.getAttribute("src")).toBe("/two.mp3");
  });

  describe("a sequence", () => {
    it("moves to the next source when one ends, on the same element, and keeps playing", async () => {
      const user = userEvent.setup();
      const { container } = render(<MediaPlayer label="Book" sources={chapters} controls="strata" />);
      const el = audio(container);
      act(() => media.loaded(el, 600));
      await user.click(screen.getByRole("button", { name: "Play" }));
      const plays = media.plays;
      act(() => media.end(el));
      expect(audio(container)).toBe(el);
      expect(el.getAttribute("src")).toBe("/two.mp3");
      expect(media.plays).toBe(plays + 1);
      expect(screen.getByText(/Chapter two \(2 of 3\)/)).toBeInTheDocument();
    });

    it("does not advance when autoAdvance is off, and says the last source ended", () => {
      let ended = 0;
      const { container } = render(
        <MediaPlayer label="Book" sources={chapters} controls="strata" autoAdvance={false} onEnded={() => ended++} />,
      );
      act(() => media.loaded(audio(container), 600));
      act(() => media.end(audio(container)));
      expect(audio(container).getAttribute("src")).toBe("/one.mp3");
      expect(ended).toBe(1);
    });

    it("spans the whole sequence on the seek bar when every source has a duration, with marks at the chapters", () => {
      const { container } = render(<MediaPlayer label="Book" sources={chapters} controls="strata" />);
      act(() => media.loaded(audio(container), 600));
      expect(screen.getByRole("slider", { name: "Seek in Book" })).toHaveAttribute("max", "1800");
      expect(screen.getByRole("button", { name: /Chapter two, / })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Chapter three, / })).toBeInTheDocument();
    });

    it("draws one file's own marks (its chapters) on the seek bar, and pressing one seeks there (#371)", async () => {
      const user = userEvent.setup();
      const marks = [
        { time: 0, label: "Morning" },
        { time: 600, label: "Dinner" },
      ];
      const { container } = render(<MediaPlayer label="Tape" src="/tape.mp4" marks={marks} controls="strata" />);
      const el = audio(container) ?? (container.querySelector("video") as HTMLMediaElement);
      act(() => media.loaded(el, 1200));
      await user.click(screen.getByRole("button", { name: /^Dinner, / }));
      expect(el.currentTime).toBe(600);
    });

    it("leaves out a mark past the end of the file, which would otherwise widen the page", () => {
      const { container } = render(
        <MediaPlayer
          label="Tape"
          src="/tape.mp4"
          marks={[
            { time: 1, label: "Morning" },
            { time: 2412, label: "Dinner" },
          ]}
          controls="strata"
        />,
      );
      act(() => media.loaded(audio(container) ?? (container.querySelector("video") as HTMLMediaElement), 2));
      expect(screen.getByRole("button", { name: /^Morning, / })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /^Dinner, / })).toBeNull();
    });

    it("keeps a window's own marks in place of the file's", () => {
      const { container } = render(
        <MediaPlayer
          label="Tape"
          src="/tape.mp4"
          window={{ start: 10, end: 20 }}
          showFull
          marks={[{ time: 600, label: "Dinner" }]}
          controls="strata"
        />,
      );
      act(() => media.loaded(audio(container) ?? (container.querySelector("video") as HTMLMediaElement), 1200));
      expect(screen.queryByRole("button", { name: /^Dinner, / })).toBeNull();
      expect(screen.getByRole("button", { name: /^Window starts, / })).toBeInTheDocument();
    });

    it("seeks into another source by changing it, and carries on playing from there", async () => {
      const user = userEvent.setup();
      const { container } = render(<MediaPlayer label="Book" sources={chapters} controls="strata" />);
      const el = audio(container);
      act(() => media.loaded(el, 600));
      await user.click(screen.getByRole("button", { name: "Play" }));
      await user.click(screen.getByRole("button", { name: /Chapter three, / }));
      expect(el.getAttribute("src")).toBe("/three.mp3");
      act(() => media.loaded(el, 900));
      expect(el.currentTime).toBe(0);
      expect(el.paused).toBe(false);
    });

    it("steps with Previous and Next chapter, disabled at the ends", async () => {
      const user = userEvent.setup();
      let at = -1;
      render(<MediaPlayer label="Book" sources={chapters} controls="strata" onIndexChange={(i) => (at = i)} />);
      expect(screen.getByRole("button", { name: "Previous chapter" })).toBeDisabled();
      await user.click(screen.getByRole("button", { name: "Next chapter" }));
      expect(at).toBe(1);
      expect(screen.getByRole("button", { name: "Previous chapter" })).toBeEnabled();
    });

    it("follows an index the app holds", () => {
      const { container, rerender } = render(
        <MediaPlayer label="Book" sources={chapters} index={2} controls="strata" />,
      );
      expect(audio(container).getAttribute("src")).toBe("/three.mp3");
      rerender(<MediaPlayer label="Book" sources={chapters} index={0} controls="strata" />);
      expect(audio(container).getAttribute("src")).toBe("/one.mp3");
    });
  });

  it("sets lock-screen metadata and clears it on unmount", () => {
    class FakeMetadata {
      constructor(public init: Record<string, unknown>) {}
    }
    const handlers = new Map<string, unknown>();
    const mediaSession = {
      metadata: null as unknown,
      setActionHandler: (a: string, h: unknown) => void (h ? handlers.set(a, h) : handlers.delete(a)),
    };
    Object.defineProperty(navigator, "mediaSession", { configurable: true, value: mediaSession });
    (globalThis as unknown as { MediaMetadata: unknown }).MediaMetadata = FakeMetadata;
    try {
      const { unmount } = render(
        <MediaPlayer
          label="Book"
          sources={chapters}
          controls="strata"
          session={{ title: "A book", artist: "Someone" }}
        />,
      );
      expect((mediaSession.metadata as FakeMetadata).init).toMatchObject({
        title: "Chapter one",
        artist: "Someone",
        album: "A book",
      });
      expect([...handlers.keys()].sort()).toEqual(["nexttrack", "pause", "play", "seekbackward", "seekforward"]);
      unmount();
      expect(mediaSession.metadata).toBeNull();
      expect(handlers.size).toBe(0);
    } finally {
      delete (navigator as unknown as Record<string, unknown>).mediaSession;
      delete (globalThis as unknown as Record<string, unknown>).MediaMetadata;
    }
  });
});

it("shows independent player warnings in windowed mode and expires them on the configured timer", () => {
  vi.useFakeTimers();
  try {
    const { result } = renderHook(() => usePlayerWarnings());
    const { rerender } = render(<MediaPlayer label="Tour" kind="video" src="/a.mp4" />);
    const message = { title: "Playback details unavailable", timeout: 900 };
    act(() => result.current.warn(message));
    rerender(<MediaPlayer label="Tour" kind="video" src="/a.mp4" warning={result.current.warning} />);
    const warning = screen.getByText(message.title);
    act(() => vi.advanceTimersByTime(899));
    expect(warning.closest("[data-leaving]")).toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(warning.closest("[data-leaving]")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(250));
    expect(warning).not.toBeInTheDocument();

    act(() => result.current.warn(message));
    rerender(<MediaPlayer label="Tour" kind="video" src="/a.mp4" warning={result.current.warning} />);
    expect(screen.getByText(message.title)).toBeVisible();
  } finally {
    vi.useRealTimers();
  }
});

it.each(["Dismiss playback warning", "Try again"])("does not show an expired warning again after %s", (button) => {
  vi.useFakeTimers();
  try {
    const retry = vi.fn();
    render(
      <MediaPlayer
        label="Tour"
        kind="video"
        src="/a.mp4"
        warning={{
          key: 1,
          title: "Playback details unavailable",
          timeout: 900,
          action: { label: "Try again", onPress: retry },
        }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: button }));
    expect(retry).toHaveBeenCalledTimes(button === "Try again" ? 1 : 0);
    act(() => vi.advanceTimersByTime(250));
    expect(screen.queryByText("Playback details unavailable")).not.toBeInTheDocument();
    act(() => vi.advanceTimersByTime(650));
    expect(screen.queryByText("Playback details unavailable")).not.toBeInTheDocument();
  } finally {
    vi.useRealTimers();
  }
});

describe("MediaPlayer full screen", () => {
  it("offers Full screen on a video by default, and F toggles it, without mounting the video again", async () => {
    const user = userEvent.setup();
    let full: Element | null = null;
    Object.defineProperty(document, "fullscreenEnabled", { value: true, configurable: true });
    Object.defineProperty(document, "fullscreenElement", { get: () => full, configurable: true });
    Element.prototype.requestFullscreen = function (this: Element) {
      full = this;
      return Promise.resolve();
    };
    document.exitFullscreen = () => {
      full = null;
      document.dispatchEvent(new Event("fullscreenchange"));
      return Promise.resolve();
    };
    try {
      const { container } = render(
        <MediaPlayer
          label="Tour"
          kind="video"
          src="/a.mp4"
          controls="strata"
          status={<p role="status">Reading playback details</p>}
        />,
      );
      const video = container.querySelector("video");
      await user.click(await screen.findByRole("button", { name: "Full screen" }));
      expect(full).not.toBeNull();
      expect(container.querySelector("video")).toBe(video);
      await user.click(screen.getByRole("button", { name: "Leave full screen" }));
      expect(full).toBeNull();
      await user.keyboard("f");
      expect(full).not.toBeNull();
      expect(container.querySelector("video")).toBe(video);
      // The speed's list opens inside the full-screen element, the only part of the page the browser shows.
      await user.click(screen.getByRole("button", { name: /Playback speed/ }));
      expect((full as Element | null)?.contains(await screen.findByRole("listbox"))).toBe(true);
      await user.keyboard("{Escape}");

      vi.useFakeTimers();
      try {
        const controls = screen.getByText("Reading playback details").parentElement!;
        expect(within(controls).getByRole("button", { name: "Leave full screen" })).toBeInTheDocument();
        const el = video!;
        act(() => media.loaded(el, 60));
        act(() => void el.play());
        act(() => vi.advanceTimersByTime(2999));
        expect(controls).not.toHaveClass("opacity-0");
        act(() => vi.advanceTimersByTime(1));
        expect(controls).toHaveClass("opacity-0");

        fireEvent.mouseMove(el);
        expect(controls).not.toHaveClass("opacity-0");
        act(() => vi.advanceTimersByTime(3000));
        expect(controls).toHaveClass("opacity-0");

        // The active player also handles shortcuts when focus is outside its group.
        fireEvent.keyDown(document.body, { key: "m" });
        expect(el.muted).toBe(true);
        expect(controls).not.toHaveClass("opacity-0");
        act(() => vi.advanceTimersByTime(3000));
        expect(controls).toHaveClass("opacity-0");

        act(() => el.pause());
        expect(controls).not.toHaveClass("opacity-0");
        act(() => void el.play());
        act(() => vi.advanceTimersByTime(3000));
        expect(controls).toHaveClass("opacity-0");

        act(() => void document.exitFullscreen());
        act(() => vi.advanceTimersByTime(3000));
        expect(controls).not.toHaveClass("opacity-0");
      } finally {
        vi.useRealTimers();
      }
    } finally {
      delete (document as { fullscreenEnabled?: unknown }).fullscreenEnabled;
      delete (document as { fullscreenElement?: unknown }).fullscreenElement;
      delete (Element.prototype as { requestFullscreen?: unknown }).requestFullscreen;
      delete (document as { exitFullscreen?: unknown }).exitFullscreen;
    }
  });

  it("hands full screen to an app that holds it: the button, f and a double click ask, and the layout follows", async () => {
    const user = userEvent.setup();
    const asked = vi.fn();
    function App() {
      const [active, setActive] = React.useState(false);
      return (
        <MediaPlayer
          label="Tour"
          kind="video"
          src="/a.mp4"
          controls="strata"
          fullscreen={{ active, onActiveChange: (a) => (asked(a), setActive(a)) }}
        />
      );
    }
    const { container } = render(<App />);
    const video = container.querySelector("video")!;
    const stage = video.parentElement!;
    expect(stage).not.toHaveClass("flex-1");
    await user.click(screen.getByRole("button", { name: "Full screen" }));
    expect(screen.getByRole("button", { name: "Leave full screen" })).toBeInTheDocument();
    // The full-screen layout in the app's box: the frame fills it and the picture takes what the controls leave.
    expect(container.firstElementChild).toHaveClass("h-full");
    expect(screen.getByRole("group", { name: "Tour" })).toHaveClass("h-full", "flex-col");
    expect(stage).toHaveClass("flex-1");
    screen.getByRole("group", { name: "Tour" }).focus();
    await user.keyboard("f");
    expect(screen.getByRole("button", { name: "Full screen" })).toBeInTheDocument();
    fireEvent.doubleClick(video);
    expect(asked.mock.calls).toEqual([[true], [false], [true]]);
    expect(container.querySelector("video")).toBe(video);
  });

  it("ends its own full screen when the app takes it, and does not ask again when it gets it back", async () => {
    const user = userEvent.setup();
    let full: Element | null = null;
    Object.defineProperty(document, "fullscreenEnabled", { value: true, configurable: true });
    Object.defineProperty(document, "fullscreenElement", { get: () => full, configurable: true });
    const request = vi.fn(function (this: Element) {
      full = this;
      return Promise.resolve();
    });
    Element.prototype.requestFullscreen = request;
    document.exitFullscreen = () => {
      full = null;
      document.dispatchEvent(new Event("fullscreenchange"));
      return Promise.resolve();
    };
    try {
      const player = (fullscreen: true | { active: boolean; onActiveChange: () => void }) => (
        <MediaPlayer label="Tour" kind="video" src="/a.mp4" controls="strata" fullscreen={fullscreen} />
      );
      const { rerender } = render(player(true));
      await user.click(await screen.findByRole("button", { name: "Full screen" }));
      rerender(player({ active: false, onActiveChange: () => {} }));
      expect(full).toBeNull();
      rerender(player(true));
      expect(screen.getByRole("button", { name: "Full screen" })).toBeInTheDocument();
      expect(request).toHaveBeenCalledTimes(1);
    } finally {
      delete (document as { fullscreenEnabled?: unknown }).fullscreenEnabled;
      delete (document as { fullscreenElement?: unknown }).fullscreenElement;
      delete (Element.prototype as { requestFullscreen?: unknown }).requestFullscreen;
      delete (document as { exitFullscreen?: unknown }).exitFullscreen;
    }
  });

  it("has none without the Fullscreen API, on audio, with fullscreen={false}, or with the browser's own controls", () => {
    const { unmount } = render(<MediaPlayer label="Tour" kind="video" src="/a.mp4" controls="strata" />);
    expect(screen.queryByRole("button", { name: "Full screen" })).not.toBeInTheDocument();
    unmount();
    const { rerender } = render(<MediaPlayer label="Tour" src="/a.mp3" controls="strata" />);
    expect(screen.queryByRole("button", { name: "Full screen" })).not.toBeInTheDocument();
    rerender(<MediaPlayer label="Tour" kind="video" src="/a.mp4" controls="strata" fullscreen={false} />);
    expect(screen.queryByRole("button", { name: "Full screen" })).not.toBeInTheDocument();
    rerender(<MediaPlayer label="Tour" kind="video" src="/a.mp4" controls="native" />);
    expect(screen.queryByRole("button", { name: "Full screen" })).not.toBeInTheDocument();
  });
});

describe("MediaPlayer on the picture", () => {
  const videoOf = (c: HTMLElement) => c.querySelector("video") as HTMLVideoElement;

  it("plays and pauses on a click, and leaves playback as it was on a double click", async () => {
    const user = userEvent.setup();
    const { container } = render(<MediaPlayer label="Tour" kind="video" src="/a.mp4" controls="strata" />);
    act(() => media.loaded(videoOf(container), 60));
    await user.click(videoOf(container));
    expect(videoOf(container).paused).toBe(false);
    await user.click(videoOf(container));
    expect(videoOf(container).paused).toBe(true);
    await user.dblClick(videoOf(container));
    expect(videoOf(container).paused).toBe(true);
  });

  it("sets the volume with the wheel only while the player has focus", async () => {
    const user = userEvent.setup();
    const { container } = render(<MediaPlayer label="Tour" kind="video" src="/a.mp4" controls="strata" />);
    act(() => media.loaded(videoOf(container), 60));
    const wheel = (deltaY: number) => {
      const e = new WheelEvent("wheel", { deltaY, bubbles: true, cancelable: true });
      act(() => void videoOf(container).dispatchEvent(e));
      return e.defaultPrevented;
    };
    expect(wheel(-100)).toBe(false); // not focused: the page scrolls
    expect(Math.round(videoOf(container).volume * 100)).toBe(100);
    await user.click(videoOf(container)); // focuses the picture (and plays)
    expect(wheel(100)).toBe(true);
    expect(Math.round(videoOf(container).volume * 100)).toBe(95);
    expect(wheel(-100)).toBe(true);
    expect(Math.round(videoOf(container).volume * 100)).toBe(100);
  });
});

describe("MediaPlayer heading (issue #329)", () => {
  const heading = {
    title: "Glazing a celadon bowl",
    to: "/watch/7",
    subtitle: "Kiln room",
    subtitleTo: "/makers/kiln-room",
    avatar: null,
  };
  const band = () => screen.getByText("Glazing a celadon bowl").closest("[class*='picture-shade']") as HTMLElement;

  it("names what is playing and whose it is, with links to each, over a video", () => {
    renderWithStrata(<MediaPlayer label="Tour" kind="video" src="/a.mp4" controls="strata" heading={heading} />);
    expect(screen.getByRole("link", { name: "Glazing a celadon bowl" })).toHaveAttribute("href", "/watch/7");
    expect(screen.getAllByRole("link", { name: "Kiln room" }).map((a) => a.getAttribute("href"))).toEqual([
      "/makers/kiln-room",
      "/makers/kiln-room",
    ]);
    // No picture: the subtitle's first letter.
    expect(within(band()).getByText("K")).toBeInTheDocument();
    expect(band()).toHaveAttribute("data-shown");
  });

  it("carries the app's router state on its links (#333)", async () => {
    function Arrived() {
      return <output data-testid="state">{JSON.stringify(useLocation().state)}</output>;
    }
    renderWithStrata(
      <>
        <MediaPlayer
          label="Tour"
          kind="video"
          src="/a.mp4"
          controls="strata"
          heading={{ ...heading, state: { from: "watch" } }}
        />
        <Arrived />
      </>,
    );
    await userEvent.click(screen.getAllByRole("link", { name: "Kiln room" })[1]);
    expect(screen.getByTestId("state")).toHaveTextContent('{"from":"watch"}');
  });

  it("draws plain words without routes, and nothing on audio", () => {
    const { unmount } = renderWithStrata(
      <MediaPlayer
        label="Tour"
        kind="video"
        src="/a.mp4"
        controls="strata"
        heading={{ title: "Only words", subtitle: "By someone" }}
      />,
    );
    expect(screen.getByText("Only words").tagName).toBe("P");
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    unmount();
    renderWithStrata(<MediaPlayer label="Tour" src="/a.mp3" controls="strata" heading={{ title: "Only words" }} />);
    expect(screen.queryByText("Only words")).not.toBeInTheDocument();
  });

  it("stays while paused, fades 3 s into playing or when the pointer leaves, and comes back on a move", () => {
    const { container } = renderWithStrata(
      <MediaPlayer label="Tour" kind="video" src="/a.mp4" controls="strata" heading={heading} />,
    );
    const el = container.querySelector("video")!;
    const group = screen.getByRole("group", { name: "Tour" });
    vi.useFakeTimers();
    try {
      act(() => media.loaded(el, 60));
      act(() => vi.advanceTimersByTime(5000));
      expect(band()).toHaveAttribute("data-shown");
      act(() => void el.play());
      act(() => vi.advanceTimersByTime(2999));
      expect(band()).toHaveAttribute("data-shown");
      act(() => vi.advanceTimersByTime(1));
      expect(band()).not.toHaveAttribute("data-shown");
      expect(band()).toHaveClass("opacity-0");

      fireEvent.mouseMove(el);
      expect(band()).toHaveAttribute("data-shown");
      fireEvent.mouseLeave(group);
      expect(band()).not.toHaveAttribute("data-shown");

      fireEvent.mouseMove(el);
      act(() => vi.advanceTimersByTime(3000));
      expect(band()).not.toHaveAttribute("data-shown");
      act(() => el.pause());
      expect(band()).toHaveAttribute("data-shown");
    } finally {
      vi.useRealTimers();
    }
  });
});

it("leaves the picture unlinked when no subtitle names the link (Codex on #330)", () => {
  renderWithStrata(
    <MediaPlayer
      label="Tour"
      kind="video"
      src="/a.mp4"
      controls="strata"
      heading={{ title: "Only a title", subtitleTo: "/makers/1", avatar: null }}
    />,
  );
  expect(screen.queryAllByRole("link")).toEqual([]);
});

describe("skip and frame buttons (#387)", () => {
  const tape = [
    { time: 0, label: "Morning" },
    { time: 30, label: "Stockings", kind: "scene" as const },
    { time: 90, label: "Presents", kind: "scene" as const },
    { time: 600, label: "Dinner" },
  ];
  const video = (container: HTMLElement) => container.querySelector("video") as HTMLVideoElement;
  const playback = () => within(screen.getByRole("toolbar", { name: "Playback" }));

  it("skips by a file's scenes and chapters, each button named for where it goes", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <MediaPlayer label="Tape" kind="video" src="/tape.mp4" marks={tape} controls="strata" />,
    );
    const el = video(container);
    act(() => media.loaded(el, 1200));
    act(() => media.tick(el, 40));
    await user.click(playback().getByRole("button", { name: "Next scene" }));
    expect(el.currentTime).toBe(90);
    await user.click(playback().getByRole("button", { name: "Next chapter" }));
    expect(el.currentTime).toBe(600);
    act(() => media.tick(el, 700));
    await user.click(playback().getByRole("button", { name: "Previous chapter" }));
    expect(el.currentTime).toBe(600);
    expect(playback().getByRole("button", { name: "Next chapter" })).toBeDisabled();
  });

  it("skips 10 s and 1 min in a file with no marks, and draws no frame buttons without a frame rate", async () => {
    const user = userEvent.setup();
    const { container } = render(<MediaPlayer label="Clip" kind="video" src="/clip.mp4" controls="strata" />);
    const el = video(container);
    act(() => media.loaded(el, 300));
    expect(playback().getByRole("button", { name: "Back 10 s" })).toBeDisabled();
    await user.click(playback().getByRole("button", { name: "Forward 1 min" }));
    expect(el.currentTime).toBe(60);
    await user.click(playback().getByRole("button", { name: "Back 10 s" }));
    expect(el.currentTime).toBe(50);
    expect(playback().queryByRole("button", { name: "Forward one frame" })).toBeNull();
  });

  it("takes the app's steps, and draws none with skip={false}", () => {
    const { container, rerender } = render(
      <MediaPlayer label="Clip" kind="video" src="/clip.mp4" controls="strata" skip={{ small: 5, large: 30 }} />,
    );
    act(() => media.loaded(video(container), 300));
    expect(playback().getByRole("button", { name: "Forward 5 s" })).toBeInTheDocument();
    expect(playback().getByRole("button", { name: "Forward 30 s" })).toBeInTheDocument();
    rerender(<MediaPlayer label="Clip" kind="video" src="/clip.mp4" controls="strata" skip={false} />);
    expect(
      playback()
        .getAllByRole("button")
        .map((b) => b.getAttribute("aria-label")),
    ).toEqual(["Play"]);
  });

  it("keeps a sequence's large skip as its previous and next source", () => {
    render(<MediaPlayer label="Book" sources={chapters} controls="strata" />);
    expect(
      playback()
        .getAllByRole("button")
        .map((b) => b.getAttribute("aria-label")),
    ).toEqual(["Previous chapter", "Back 10 s", "Play", "Forward 10 s", "Next chapter"]);
  });

  it("steps one frame with the buttons and the , and . keys, pausing first", async () => {
    const user = userEvent.setup();
    const { container } = render(<MediaPlayer label="Tape" kind="video" src="/tape.mp4" fps={25} controls="strata" />);
    const el = video(container);
    act(() => media.loaded(el, 60));
    await user.click(playback().getByRole("button", { name: "Play" }));
    act(() => media.tick(el, 2.02));
    await user.click(playback().getByRole("button", { name: "Forward one frame" }));
    expect(el.paused).toBe(true);
    expect(el.currentTime).toBeCloseTo(51.5 / 25);
    await user.keyboard(",");
    expect(el.currentTime).toBeCloseTo(50.5 / 25);
    await user.keyboard(".");
    expect(el.currentTime).toBeCloseTo(51.5 / 25);
  });

  it("steps from where the video is, not from the last time drawn", async () => {
    const user = userEvent.setup();
    const { container } = render(<MediaPlayer label="Tape" kind="video" src="/tape.mp4" fps={25} controls="strata" />);
    const el = video(container);
    act(() => media.loaded(el, 60));
    act(() => media.tick(el, 2));
    // Playing on with no event yet: the element is at 2.24 s while the player last drew 2 s.
    Object.defineProperty(el, "currentTime", {
      configurable: true,
      get: () => 2.24,
      set: (v: number) => {
        Object.defineProperty(el, "currentTime", { configurable: true, value: v, writable: true });
      },
    });
    await user.click(playback().getByRole("button", { name: "Forward one frame" }));
    expect(el.currentTime).toBeCloseTo(57.5 / 25);
  });
});

describe("a player that floats when scrolled past (#387)", () => {
  let io: ReturnType<typeof installFakeIntersectionObserver>;
  beforeEach(() => void (io = installFakeIntersectionObserver()));
  afterEach(() => io.uninstall());
  const end = (container: HTMLElement) => container.querySelector("[data-player-end]") as HTMLElement;
  const scrollPast = (container: HTMLElement, gone: boolean) => {
    const el = end(container);
    el.getBoundingClientRect = () => box(0, gone ? -50 : 400, 0, 0);
    io.intersect(el, !gone);
  };

  it("moves the same video to the corner once it has played and gone off the top, and back when scrolled to", async () => {
    const user = userEvent.setup();
    const { container } = render(<MediaPlayer label="Tape" kind="video" src="/tape.mp4" controls="strata" float />);
    const el = container.querySelector("video")!;
    act(() => media.loaded(el, 600));
    scrollPast(container, true);
    // Not started: it stays where it is.
    expect(container.querySelector("[data-floating]")).toBeNull();
    scrollPast(container, false);
    await user.click(screen.getByRole("button", { name: "Play" }));
    scrollPast(container, true);
    const group = screen.getByRole("group", { name: "Tape" });
    expect(group).toHaveAttribute("data-floating");
    expect(container.querySelector("video")).toBe(el);
    expect(container.querySelector("[data-player-place]")).toBeInTheDocument();
    expect(within(group).getByRole("slider", { name: "Seek in Tape" })).toBeInTheDocument();
    expect(within(group).queryByRole("toolbar", { name: "Playback" })).toBeNull();
    scrollPast(container, false);
    expect(group).not.toHaveAttribute("data-floating");
    expect(container.querySelector("[data-player-place]")).toBeNull();
  });

  it("stays in place after Close until the player is scrolled back to", async () => {
    const user = userEvent.setup();
    const { container } = render(<MediaPlayer label="Tape" kind="video" src="/tape.mp4" controls="strata" float />);
    act(() => media.loaded(container.querySelector("video")!, 600));
    await user.click(screen.getByRole("button", { name: "Play" }));
    scrollPast(container, true);
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.getByRole("group", { name: "Tape" })).not.toHaveAttribute("data-floating");
    scrollPast(container, false);
    scrollPast(container, true);
    expect(screen.getByRole("group", { name: "Tape" })).toHaveAttribute("data-floating");
  });

  it("scrolls back to the player with Back to the player", async () => {
    const user = userEvent.setup();
    const scrolled = vi.fn();
    const saved = Object.getOwnPropertyDescriptor(Element.prototype, "scrollIntoView");
    Element.prototype.scrollIntoView = scrolled;
    try {
      const { container } = render(<MediaPlayer label="Tape" kind="video" src="/tape.mp4" controls="strata" float />);
      act(() => media.loaded(container.querySelector("video")!, 600));
      await user.click(screen.getByRole("button", { name: "Play" }));
      scrollPast(container, true);
      await user.click(screen.getByRole("button", { name: "Back to the player" }));
      expect(scrolled).toHaveBeenCalled();
      expect(screen.getByRole("group", { name: "Tape" })).not.toHaveAttribute("data-floating");
    } finally {
      if (saved) Object.defineProperty(Element.prototype, "scrollIntoView", saved);
      else delete (Element.prototype as Partial<Element>).scrollIntoView;
    }
  });

  it("does nothing for audio, or without float", () => {
    const { container } = render(<MediaPlayer label="Talk" src="/talk.mp3" controls="strata" float />);
    expect(end(container)).toBeNull();
  });
});

describe("MediaPlayer captions", () => {
  const tracks = [{ src: "/en.vtt", srclang: "en", label: "English" }];
  // jsdom gives a <track> no TextTrack: stand one in, holding its mode.
  beforeEach(() => {
    const made = new WeakMap<Element, { mode: string }>();
    Object.defineProperty(HTMLTrackElement.prototype, "track", {
      configurable: true,
      get(this: Element) {
        if (!made.has(this)) made.set(this, { mode: "disabled" });
        return made.get(this);
      },
    });
  });
  const mode = (c: HTMLElement) => c.querySelector("track")!.track.mode;

  it("starts off, and the button and c turn them on and off", async () => {
    const onChange = vi.fn();
    const { container } = render(
      <MediaPlayer
        label="Talk"
        kind="video"
        controls="strata"
        src="/a.mp4"
        tracks={tracks}
        onCaptionsChange={onChange}
      />,
    );
    expect(mode(container)).toBe("disabled");
    await userEvent.click(screen.getByRole("button", { name: "Show captions" }));
    expect(mode(container)).toBe("showing");
    expect(onChange).toHaveBeenLastCalledWith(true, tracks[0]);
    await userEvent.keyboard("c");
    expect(mode(container)).toBe("disabled");
    expect(onChange).toHaveBeenLastCalledWith(false, tracks[0]);
  });

  it("starts on when asked, also for tracks that arrive late", () => {
    const props = { label: "Talk", kind: "video", controls: "strata", src: "/a.mp4", defaultCaptions: true } as const;
    const { container, rerender } = render(<MediaPlayer {...props} />);
    expect(screen.queryByRole("button", { name: /captions/ })).toBeNull();
    rerender(<MediaPlayer {...props} tracks={tracks} />);
    expect(mode(container)).toBe("showing");
  });

  it("follows the browser's menu, also after switching to its controls", () => {
    const list = new EventTarget();
    Object.defineProperty(HTMLMediaElement.prototype, "textTracks", { configurable: true, get: () => list });
    const onChange = vi.fn();
    const props = { label: "Talk", kind: "video", src: "/a.mp4", tracks, onCaptionsChange: onChange } as const;
    const { container, rerender } = render(<MediaPlayer {...props} controls="strata" />);
    rerender(<MediaPlayer {...props} controls="native" />);
    container.querySelector("track")!.track.mode = "showing";
    act(() => void list.dispatchEvent(new Event("change")));
    expect(onChange).toHaveBeenLastCalledWith(true, tracks[0]);
    delete (HTMLMediaElement.prototype as { textTracks?: unknown }).textTracks;
  });

  it("offers a menu of several, starting from the preferred one, and remembers it through off", async () => {
    const two = [...tracks, { src: "/sdh.vtt", srclang: "en", label: "English (SDH)" }];
    const onChange = vi.fn();
    const { container } = render(
      <MediaPlayer
        label="Talk"
        kind="video"
        controls="strata"
        src="/a.mp4"
        tracks={two}
        preferredCaptions="English (SDH)"
        onCaptionsChange={onChange}
      />,
    );
    const modes = () => [...container.querySelectorAll("track")].map((t) => t.track.mode);
    await userEvent.click(screen.getByRole("button", { name: "Show captions" }));
    expect(modes()).toEqual(["disabled", "showing"]);
    await userEvent.click(screen.getByRole("button", { name: "Choose captions" }));
    await userEvent.click(screen.getByRole("menuitemcheckbox", { name: "English" }));
    expect(modes()).toEqual(["showing", "disabled"]);
    expect(onChange).toHaveBeenLastCalledWith(true, two[0]);
    await userEvent.click(screen.getByRole("button", { name: "Choose captions" }));
    await userEvent.click(screen.getByRole("menuitemcheckbox", { name: "Off" }));
    expect(modes()).toEqual(["disabled", "disabled"]);
    expect(onChange).toHaveBeenLastCalledWith(false, two[0]);
  });

  it("draws no button without tracks or for audio", () => {
    render(<MediaPlayer label="Talk" controls="strata" src="/a.mp3" tracks={tracks} />);
    expect(screen.queryByRole("button", { name: /captions/ })).toBeNull();
  });
});
