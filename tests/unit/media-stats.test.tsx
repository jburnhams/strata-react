import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { act, fireEvent, renderHook, screen } from "@testing-library/react";
import { format, mediaStatRows, MediaPlayer, NBSP, useMediaStats, type MediaStats } from "../../src";
import { renderWithStrata } from "../../src/testing";
import { installFakeMedia, type FakeMedia } from "../utils/media";

// Issue #414: playback stats. jsdom has no decoder, so the figures a browser keeps (frames decoded and
// dropped, Chromium's decoded byte counts, the picture's size, what is buffered) are set on the element
// by the test; the sampling, the rates and the panel are the real ones.

let media: FakeMedia;
beforeEach(() => void (media = installFakeMedia()));
afterEach(() => media.uninstall());

/** A video whose decoder counts the test moves on: `at` seconds into the file, `frames` decoded, `bytes` handed to the decoders. */
function decoding(el: HTMLVideoElement) {
  const now = { frames: 0, dropped: 0, bytes: 0, ahead: 0 };
  const own = (name: string, get: () => unknown) => Object.defineProperty(el, name, { configurable: true, get });
  own("videoWidth", () => 1920);
  own("videoHeight", () => 1080);
  own("clientWidth", () => 960);
  own("clientHeight", () => 600);
  own("webkitVideoDecodedByteCount", () => now.bytes);
  own("webkitAudioDecodedByteCount", () => 0);
  own("buffered", () => ({ length: 1, start: () => 0, end: () => el.currentTime + now.ahead }));
  el.getVideoPlaybackQuality = () =>
    ({ totalVideoFrames: now.frames, droppedVideoFrames: now.dropped }) as VideoPlaybackQuality;
  return now;
}

const blank: MediaStats = {
  width: null,
  height: null,
  shownWidth: null,
  shownHeight: null,
  fps: null,
  frames: null,
  dropped: null,
  ahead: 0,
  decodedBitrate: null,
};

describe("useMediaStats", () => {
  it("measures the picture, the size it is drawn at, the frame rate and the bitrate from a second of playing", () => {
    vi.useFakeTimers();
    try {
      const el = document.createElement("video");
      document.body.append(el);
      const now = decoding(el);
      const ref = { current: el };
      const { result } = renderHook(() => useMediaStats(ref));
      expect(result.current).toMatchObject({ width: 1920, height: 1080, fps: null, decodedBitrate: null });
      // Drawn in a 960×600 box: fitted to 960×540, at a device pixel ratio of 1.
      expect(result.current).toMatchObject({ shownWidth: 960, shownHeight: 540 });
      media.loaded(el, 60);
      void el.play();
      for (let s = 1; s <= 2; s++) {
        Object.assign(now, { frames: 25 * s, dropped: s, bytes: 500_000 * s, ahead: 8 });
        media.tick(el, s);
        act(() => vi.advanceTimersByTime(1000));
      }
      expect(result.current.fps).toBeCloseTo(25);
      expect(result.current.decodedBitrate).toBe(4_000_000);
      expect(result.current).toMatchObject({ frames: 50, dropped: 2, ahead: 8 });
      // A seek back breaks the run: no rate until there is a second of playing again.
      media.tick(el, 0.2);
      act(() => vi.advanceTimersByTime(1000));
      expect(result.current.fps).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps measuring with a long interval or a fast rate, which move the file more than 3 s between readings (Codex on #415)", () => {
    vi.useFakeTimers();
    try {
      const el = document.createElement("video");
      document.body.append(el);
      const now = decoding(el);
      const ref = { current: el };
      const { result } = renderHook(() => useMediaStats(ref, { every: 5000 }));
      media.loaded(el, 120);
      void el.play();
      for (let s = 1; s <= 2; s++) {
        Object.assign(now, { frames: 125 * s, bytes: 2_500_000 * s });
        media.tick(el, 5 * s);
        act(() => vi.advanceTimersByTime(5000));
      }
      expect(result.current.fps).toBeCloseTo(25);
      // A jump far past what playing could reach in a reading's time is still a seek.
      media.tick(el, 60);
      act(() => vi.advanceTimersByTime(5000));
      expect(result.current.fps).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("does nothing while it is not wanted", () => {
    const el = document.createElement("video");
    decoding(el);
    const { result } = renderHook(() => useMediaStats({ current: el }, { enabled: false }));
    expect(result.current.width).toBeNull();
  });
});

describe("mediaStatRows", () => {
  it("names each figure known, leaving out the rest, and prefers the decoder's bitrate", () => {
    const rows = mediaStatRows(
      {
        ...blank,
        width: 1920,
        height: 1080,
        fps: 29.97,
        frames: 4512,
        dropped: 3,
        ahead: 12,
        videoCodec: "avc1.640028",
        audioCodec: "mp4a.40.2",
        bitrate: 8e6,
        decodedBitrate: 4.2e6,
        bandwidth: 35e6,
        loaded: 120e6,
      },
      { gain: 1.5 },
    );
    expect(rows).toEqual([
      { label: "Resolution", value: `1920${NBSP}×${NBSP}1080` },
      { label: "Frame rate", value: `30${NBSP}fps`, live: true },
      { label: "Dropped frames", value: "3 of 4,512", live: true },
      { label: "Codecs", value: "avc1.640028, mp4a.40.2" },
      { label: "Bitrate", value: format.bitrate(4.2e6), live: true },
      { label: "Connection", value: format.bitrate(35e6), live: true },
      { label: "Buffer", value: `${format.duration(12)} ahead`, live: true },
      { label: "Fetched", value: format.bytes(120e6), live: true },
      { label: "Sound gain", value: `+3.5${NBSP}dB` },
    ]);
    expect(mediaStatRows({ ...blank, loaded: 1e6, loadedSeconds: 4 }, { gain: 0.5 })).toContainEqual({
      label: "Sound gain",
      value: `−6${NBSP}dB`,
    });
    expect(mediaStatRows({ ...blank, loaded: 1e6, loadedSeconds: 4 })).toContainEqual({
      label: "Bitrate",
      value: format.bitrate(2e6),
      live: true,
    });
    expect(mediaStatRows(blank, { gain: 1 }).map((r) => r.label)).toEqual(["Buffer"]);
  });
});

describe("MediaPlayer stats", () => {
  const panel = () => document.querySelector("dl[aria-label='Playback stats']") as HTMLElement | null;

  it("is off unless asked for, and adds the app's own lines after the measured ones", () => {
    const { rerender } = renderWithStrata(<MediaPlayer label="Tour" kind="video" src="/a.mp4" controls="strata" />);
    expect(panel()).toBeNull();
    rerender(
      <MediaPlayer
        label="Tour"
        kind="video"
        src="/a.mp4"
        controls="strata"
        gain={2}
        stats={[{ label: "Source", value: "Kiln camera" }]}
      />,
    );
    expect(panel()).toHaveTextContent("Sound gain+6 dB");
    expect(panel()!.lastElementChild).toHaveTextContent("SourceKiln camera");
    expect(screen.getByText("Kiln camera").tagName).toBe("DD");
    // A screenshot hides what moves while it plays: the buffer is marked, the gain and the app's line are not.
    expect(screen.getByText("Buffer").parentElement).toHaveAttribute("data-live");
    expect(screen.getByText("Sound gain").parentElement).not.toHaveAttribute("data-live");
    expect(screen.getByText("Source").parentElement).not.toHaveAttribute("data-live");
  });

  it("shows with the heading: while paused, fading 3 s into playing, back on a pointer move", () => {
    const { container } = renderWithStrata(
      <MediaPlayer label="Tour" kind="video" src="/a.mp4" controls="strata" stats />,
    );
    const el = container.querySelector("video")!;
    vi.useFakeTimers();
    try {
      act(() => media.loaded(el, 60));
      expect(panel()).toHaveAttribute("data-shown");
      act(() => void el.play());
      act(() => vi.advanceTimersByTime(3000));
      expect(panel()).not.toHaveAttribute("data-shown");
      expect(panel()).toHaveClass("opacity-0");
      fireEvent.mouseMove(el);
      expect(panel()).toHaveAttribute("data-shown");
    } finally {
      vi.useRealTimers();
    }
  });

  it("draws nothing on audio", () => {
    renderWithStrata(<MediaPlayer label="Tour" src="/a.mp3" controls="strata" stats />);
    expect(panel()).toBeNull();
  });
});
