import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { MultiTrackPlayer, syncMediaElement, type MultiTrackAudioTrack, type MultiTrackVideoLane } from "../../src";
import { gainToVolume } from "../../src/components/multi-track-player";
import { renderWithStrata } from "../../src/testing";

const baseVideos: MultiTrackVideoLane[] = [
  {
    id: 0,
    label: "Cam 1",
    clips: [
      { id: "v0", src: "/cam1.mp4", at: 0, srcStart: 1, length: 5 },
      { id: "v0b", src: "/cam1-b.mp4", at: 6, srcStart: 6, length: 2, speed: 1.5, label: "Cam 1 close-up" },
    ],
  },
  {
    id: 1,
    label: "Cam 2",
    clips: [{ id: "v1", src: "/cam2.mp4", at: 0, srcStart: 0, length: 5 }],
  },
  {
    id: 2,
    label: "Cam 3",
    clips: [{ id: "v2", src: "/cam3.mp4", at: 0, srcStart: 0, length: 5, muted: true }],
  },
];

const baseAudio: MultiTrackAudioTrack[] = [
  { id: "v0:main", gainKey: "v0", label: "Cam 1", src: "/a1.wav", at: 0, srcStart: 1, length: 5, gainDb: 0 },
  {
    id: "v0:speech",
    label: "Cam 1 · Speech",
    src: "/a1-speech.wav",
    at: 0,
    srcStart: 1,
    length: 5,
    gainDb: -6,
    speed: 1.02,
  },
  { id: "a0:main", gainKey: "a0", label: "Cam 4", src: "/a4.wav", at: 2, srcStart: 0, length: 4, gainDb: 0 },
];

describe("MultiTrackPlayer", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("converts gain dB to volume and syncs media elements safely", async () => {
    expect(gainToVolume(0)).toBe(1);
    expect(gainToVolume(-6)).toBeCloseTo(0.501, 2);
    expect(gainToVolume(12)).toBe(1);
    expect(gainToVolume(-Infinity)).toBe(0);

    // Null/undefined element is a no-op
    syncMediaElement(null, 1, true, 0.5);
    syncMediaElement(undefined, 1, false);

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    let rejectPlay!: (err: Error) => void;
    const play = vi.fn().mockImplementation(
      () =>
        new Promise<void>((_, reject) => {
          rejectPlay = reject;
        }),
    );
    const pause = vi.fn();
    const el = {
      volume: 1,
      playbackRate: 1,
      currentTime: 0,
      paused: true,
      play,
      pause,
    } as unknown as HTMLMediaElement;

    syncMediaElement(el, 2.0, true, 0.5, 0.998);
    expect(el.volume).toBe(0.5);
    expect(el.playbackRate).toBe(0.998);
    expect(el.currentTime).toBe(2.0);
    expect(play).toHaveBeenCalledTimes(1);

    // While play() is still in-flight, subsequent frames do not call play() again
    syncMediaElement(el, 2.05, true, 0.5, 0.998);
    expect(play).toHaveBeenCalledTimes(1);

    // Reject play() -> warns once, and subsequent frames do not retry or spam warnings
    rejectPlay(new Error("autoplay"));
    await Promise.resolve();
    await Promise.resolve();
    expect(warnSpy).toHaveBeenCalledTimes(1);

    syncMediaElement(el, 2.5, true, 0.5, 0.998);
    syncMediaElement(el, 2.6, true, 0.5, 0.998);
    await Promise.resolve();
    expect(play).toHaveBeenCalledTimes(1);
    expect(warnSpy).toHaveBeenCalledTimes(1);

    // Pausing clears the failure so pressing Play again retries
    syncMediaElement(el, -1, false, undefined, 0.998);
    expect(el.currentTime).toBe(0);

    play.mockResolvedValueOnce(undefined);
    syncMediaElement(el, 2.0, true, 0.5, 1);
    expect(play).toHaveBeenCalledTimes(2);
    await Promise.resolve();
    await Promise.resolve();

    // Within 0.15 s and already playing -> no seek, no third play
    el.currentTime = 2.0;
    (el as unknown as { paused: boolean }).paused = false;
    syncMediaElement(el, 2.05, true);
    expect(el.currentTime).toBe(2.0);
    expect(play).toHaveBeenCalledTimes(2);

    // Explicit exact seek while playing updates currentTime even for a 0.05 s step
    syncMediaElement(el, 2.05, true, undefined, 1, true);
    expect(el.currentTime).toBe(2.05);

    // Stop playing -> pause() called once and paused small step (0.05 s) seeks immediately
    syncMediaElement(el, 2.1, false);
    expect(el.currentTime).toBe(2.1);
    expect(pause).toHaveBeenCalledTimes(1);
    (el as unknown as { paused: boolean }).paused = true;
    syncMediaElement(el, 2.1, false);
    expect(pause).toHaveBeenCalledTimes(1);

    // AbortError (from pause/src-change interrupting play) does not warn or block subsequent play() calls
    const abortErr = new DOMException("aborted", "AbortError");
    const abortPlay = vi.fn().mockRejectedValueOnce(abortErr).mockResolvedValueOnce(undefined);
    const abortEl = {
      currentTime: 0,
      volume: 1,
      playbackRate: 1,
      paused: true,
      src: "/media/a.flac",
      currentSrc: "",
      play: abortPlay,
      pause: vi.fn(),
    } as unknown as HTMLMediaElement;
    warnSpy.mockClear();
    syncMediaElement(abortEl, 0, true);
    await Promise.resolve();
    await Promise.resolve();
    expect(warnSpy).not.toHaveBeenCalled();
    syncMediaElement(abortEl, 0, true);
    expect(abortPlay).toHaveBeenCalledTimes(2);

    // Changing src clears a prior non-AbortError play failure
    const failThenNewSrc = vi.fn().mockRejectedValueOnce(new Error("decode")).mockResolvedValueOnce(undefined);
    const srcEl = {
      currentTime: 0,
      volume: 1,
      playbackRate: 1,
      paused: true,
      src: "/media/bad.flac",
      currentSrc: "/media/bad.flac",
      play: failThenNewSrc,
      pause: vi.fn(),
    } as unknown as HTMLMediaElement;
    syncMediaElement(srcEl, 0, true);
    await Promise.resolve();
    await Promise.resolve();
    syncMediaElement(srcEl, 0, true);
    expect(failThenNewSrc).toHaveBeenCalledTimes(1);
    (srcEl as unknown as { currentSrc: string }).currentSrc = "/media/good.flac";
    syncMediaElement(srcEl, 0, true);
    expect(failThenNewSrc).toHaveBeenCalledTimes(2);
  });

  it("switches cameras, scrubs, plays through RAF ticks to end of timeline, and restarts from 0", () => {
    const playSpy = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    const pauseSpy = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});

    let rafCb: FrameRequestCallback | null = null;
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      rafCb = cb;
      return 1;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});
    let now = 1000;
    vi.spyOn(performance, "now").mockImplementation(() => now);

    const onPositionChange = vi.fn();
    const onActiveVideoLaneChange = vi.fn();

    const { rerender } = renderWithStrata(
      <MultiTrackPlayer
        videos={baseVideos}
        audioTracks={baseAudio}
        duration={8}
        position={0}
        onPositionChange={onPositionChange}
        activeVideoLane={null}
        onActiveVideoLaneChange={onActiveVideoLaneChange}
      />,
    );

    expect(screen.getByRole("group", { name: "Multi-track preview" })).toBeInTheDocument();
    expect(screen.getByText("Video 1: Cam 1")).toBeInTheDocument();
    expect(screen.getByText("Audio mix (3): Cam 1, Cam 1 · Speech, Cam 4")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cam 1" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Cam 2" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "Cam 3" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "Cam 3" })).toBeDisabled();

    // Switch camera to lane 1
    fireEvent.click(screen.getByRole("button", { name: "Cam 2" }));
    expect(onActiveVideoLaneChange).toHaveBeenCalledWith(1);

    // Controlled activeVideoLane selects lane 1; non-1 speed audio track (speed 1.02) computes localT = 1 + (1 - 0) * 1.02 = 2.02
    rerender(
      <MultiTrackPlayer
        videos={baseVideos}
        audioTracks={baseAudio}
        duration={8}
        position={1}
        onPositionChange={onPositionChange}
        activeVideoLane={1}
        onActiveVideoLaneChange={onActiveVideoLaneChange}
      />,
    );
    expect(screen.getByText("Video 2: Cam 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cam 1" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "Cam 2" })).toHaveAttribute("aria-pressed", "true");
    const speechAudio = Array.from(document.querySelectorAll("audio")).find((a) => a.src.includes("a1-speech.wav"));
    expect(speechAudio?.playbackRate).toBe(1.02);
    expect(speechAudio?.currentTime).toBeCloseTo(2.02, 3);

    // When preferred lane does not cover position (t=6.5), falls back to first covering lane and uses clip label override;
    // non-1 speed video clip (speed 1.5, at=6, srcStart=6) computes localT = 6 + (6.5 - 6) * 1.5 = 6.75
    rerender(
      <MultiTrackPlayer
        videos={baseVideos}
        audioTracks={baseAudio}
        duration={8}
        position={6.5}
        onPositionChange={onPositionChange}
        activeVideoLane={1}
        onActiveVideoLaneChange={onActiveVideoLaneChange}
      />,
    );
    expect(screen.getByText("Video 1: Cam 1 close-up")).toBeInTheDocument();
    const videoEl = document.querySelector("video");
    expect(videoEl?.playbackRate).toBe(1.5);
    expect(videoEl?.currentTime).toBeCloseTo(6.75, 3);

    // Unknown preferred lane falls back cleanly
    rerender(
      <MultiTrackPlayer
        videos={baseVideos}
        audioTracks={baseAudio}
        duration={8}
        position={3}
        onPositionChange={onPositionChange}
        activeVideoLane={99}
        onActiveVideoLaneChange={onActiveVideoLaneChange}
      />,
    );
    expect(screen.getByText("Video 1: Cam 1")).toBeInTheDocument();

    // Scrub timeline position via SeekBar slider
    const slider = screen.getByRole("slider", { name: "Preview timeline position" });
    fireEvent.change(slider, { target: { value: "4" } });
    expect(onPositionChange).toHaveBeenCalledWith(4);

    // Play and step two RAF frames: mid-timeline (t=5.5, gap with no video), then past duration (stops at 8)
    fireEvent.click(screen.getByRole("button", { name: "Play preview" }));
    expect(screen.getByRole("button", { name: "Pause preview" })).toBeInTheDocument();

    act(() => {
      now = 3500;
      rafCb?.(now);
    });
    expect(onPositionChange).toHaveBeenLastCalledWith(5.5);
    expect(playSpy).toHaveBeenCalled();

    act(() => {
      now = 12000;
      rafCb?.(now);
    });
    expect(onPositionChange).toHaveBeenLastCalledWith(8);
    expect(screen.getByRole("button", { name: "Play preview" })).toBeInTheDocument();

    // Pressing Play at end of timeline restarts from 0
    rerender(
      <MultiTrackPlayer
        videos={baseVideos}
        audioTracks={baseAudio}
        duration={8}
        position={8}
        onPositionChange={onPositionChange}
        activeVideoLane={null}
        onActiveVideoLaneChange={onActiveVideoLaneChange}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Play preview" }));
    expect(onPositionChange).toHaveBeenLastCalledWith(0);
    fireEvent.click(screen.getByRole("button", { name: "Pause preview" }));
    expect(pauseSpy).toHaveBeenCalled();
  });

  it("supports uncontrolled lane switching and hides switcher for a single camera", () => {
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    const onPositionChange = vi.fn();

    const { rerender } = renderWithStrata(
      <MultiTrackPlayer
        videos={baseVideos}
        audioTracks={[]}
        duration={5}
        position={1}
        onPositionChange={onPositionChange}
      />,
    );

    expect(screen.getByText("Video 1: Cam 1")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cam 2" }));
    expect(screen.getByText("Video 2: Cam 2")).toBeInTheDocument();

    // Single camera hides the switcher fieldset
    rerender(
      <MultiTrackPlayer
        videos={[baseVideos[0]]}
        audioTracks={[]}
        duration={5}
        position={1}
        onPositionChange={onPositionChange}
        mutedLabel="Muted (enable an audio track below)"
      />,
    );
    expect(screen.queryByText("Show video:")).not.toBeInTheDocument();
    expect(screen.getByText("Audio mix (0): Muted (enable an audio track below)")).toBeInTheDocument();
  });

  it("mixes split clean/bleed audio in real time without remounting audio elements and snaps bleed drift", () => {
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => 1);
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});

    const splitTracks: MultiTrackAudioTrack[] = [
      {
        id: "v0:main",
        gainKey: "v0",
        label: "Cam 1",
        src: "/cam1.wav",
        at: 0,
        srcStart: 0,
        length: 5,
        gainDb: 0,
        splitSig: "a0:0:0:5:1:0:5",
        cleanSrc: "/split/v0?part=clean&sig=a0",
        bleedSrc: "/split/v0?part=bleed&sig=a0",
      },
      {
        id: "a0:main",
        label: "Backing track",
        src: "/backing.wav",
        at: 0,
        srcStart: 0,
        length: 5,
        gainDb: 0,
      },
    ];

    const onPositionChange = vi.fn();
    const { rerender } = renderWithStrata(
      <MultiTrackPlayer
        videos={[baseVideos[0]]}
        audioTracks={splitTracks}
        duration={5}
        position={0}
        onPositionChange={onPositionChange}
        subtractAmount={0.75}
        gainOverrides={{ "a0:main": -6 }}
      />,
    );

    expect(screen.getByText("-75% backing")).toBeInTheDocument();

    const audios = Array.from(document.querySelectorAll("audio"));
    const cleanEl = audios.find((a) => a.src.includes("part=clean"));
    const bleedEl = audios.find((a) => a.src.includes("part=bleed"));
    const backingEl = audios.find((a) => a.src.includes("backing.wav"));
    expect(cleanEl).toBeTruthy();
    expect(bleedEl).toBeTruthy();
    expect(backingEl).toBeTruthy();

    expect(cleanEl?.volume).toBeCloseTo(1, 2);
    expect(bleedEl?.volume).toBeCloseTo(0.25, 2);
    expect(backingEl?.volume).toBeCloseTo(0.501, 2);

    // Changing subtractAmount and gainOverrides updates volume in place without remounting <audio> elements
    rerender(
      <MultiTrackPlayer
        videos={[baseVideos[0]]}
        audioTracks={splitTracks}
        duration={5}
        position={0}
        onPositionChange={onPositionChange}
        subtractAmount={0.4}
        gainOverrides={{ v0: -6, "a0:main": -12 }}
      />,
    );
    const audiosAfter = Array.from(document.querySelectorAll("audio"));
    expect(audiosAfter.find((a) => a.src.includes("part=clean"))).toBe(cleanEl);
    expect(audiosAfter.find((a) => a.src.includes("part=bleed"))).toBe(bleedEl);
    expect(audiosAfter.find((a) => a.src.includes("backing.wav"))).toBe(backingEl);
    expect(cleanEl?.volume).toBeCloseTo(0.501, 2);
    expect(bleedEl?.volume).toBeCloseTo(0.501 * 0.6, 2);
    expect(backingEl?.volume).toBeCloseTo(0.251, 2);

    // Bleed snaps to clean if drifted > 0.02 s while playing
    if (cleanEl && bleedEl) {
      cleanEl.currentTime = 0;
      bleedEl.currentTime = 0.05;
    }
    fireEvent.click(screen.getByRole("button", { name: "Play preview" }));
    expect(bleedEl?.currentTime).toBe(0);
    fireEvent.click(screen.getByRole("button", { name: "Pause preview" }));

    // Out-of-range position pauses split tracks and shows empty video gap message
    rerender(
      <MultiTrackPlayer
        videos={[baseVideos[0]]}
        audioTracks={splitTracks}
        duration={5}
        position={5.5}
        onPositionChange={onPositionChange}
        subtractAmount={0.4}
      />,
    );
    expect(screen.getByText("No video enabled at 0:05")).toBeInTheDocument();
  });

  it("keeps audio refs isolated when a single track id matches a split track's :clean suffix", () => {
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});

    const tracks: MultiTrackAudioTrack[] = [
      {
        id: "voice",
        label: "Voice (split)",
        src: "/voice.wav",
        at: 0,
        srcStart: 0,
        length: 5,
        gainDb: 0,
        splitSig: "sig1",
        cleanSrc: "/voice-clean.wav",
        bleedSrc: "/voice-bleed.wav",
      },
      {
        id: "voice:clean",
        label: "Voice clean stem",
        src: "/voice-clean-single.wav",
        at: 0,
        srcStart: 1,
        length: 5,
        gainDb: -6,
      },
    ];

    const { rerender, unmount } = renderWithStrata(
      <MultiTrackPlayer
        videos={[baseVideos[0]]}
        audioTracks={tracks}
        duration={5}
        position={1.25}
        onPositionChange={vi.fn()}
        subtractAmount={0.5}
      />,
    );

    const audios = Array.from(document.querySelectorAll("audio"));
    const splitClean = audios.find((a) => a.src.includes("voice-clean.wav"));
    const splitBleed = audios.find((a) => a.src.includes("voice-bleed.wav"));
    const singleTrack = audios.find((a) => a.src.includes("voice-clean-single.wav"));
    expect(splitClean).toBeTruthy();
    expect(splitBleed).toBeTruthy();
    expect(singleTrack).toBeTruthy();

    expect(splitClean?.volume).toBeCloseTo(1, 2);
    expect(splitBleed?.volume).toBeCloseTo(0.5, 2);
    expect(singleTrack?.volume).toBeCloseTo(0.501, 2);
    expect(splitClean?.currentTime).toBeCloseTo(1.25, 3);
    expect(splitBleed?.currentTime).toBeCloseTo(1.25, 3);
    expect(singleTrack?.currentTime).toBeCloseTo(2.25, 3);

    // Small 0.05 s paused scrub updates all elements immediately without collision
    rerender(
      <MultiTrackPlayer
        videos={[baseVideos[0]]}
        audioTracks={tracks}
        duration={5}
        position={1.3}
        onPositionChange={vi.fn()}
        subtractAmount={0.5}
      />,
    );
    expect(splitClean?.currentTime).toBeCloseTo(1.3, 3);
    expect(splitBleed?.currentTime).toBeCloseTo(1.3, 3);
    expect(singleTrack?.currentTime).toBeCloseTo(2.3, 3);

    unmount();
  });

  it("hides backing badge when no split tracks exist and stops playback when duration is 0", () => {
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    const rafSpy = vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => 1);
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});

    const onPositionChange = vi.fn();
    const { rerender } = renderWithStrata(
      <MultiTrackPlayer
        videos={[baseVideos[0]]}
        audioTracks={baseAudio}
        duration={0}
        position={0}
        onPositionChange={onPositionChange}
        subtractAmount={0.75}
      />,
    );

    // subtractAmount > 0 with no split tracks does not render the backing-subtraction badge
    expect(screen.queryByText(/-75% backing/)).not.toBeInTheDocument();

    // Play button is disabled when duration <= 0 and no RAF loop starts
    expect(screen.getByRole("button", { name: "Play preview" })).toBeDisabled();
    expect(rafSpy).not.toHaveBeenCalled();

    // Start playing with positive duration, then drop duration to 0 -> stops immediately without scheduling RAF
    rerender(
      <MultiTrackPlayer
        videos={[baseVideos[0]]}
        audioTracks={baseAudio}
        duration={8}
        position={1}
        onPositionChange={onPositionChange}
        subtractAmount={0.75}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Play preview" }));
    expect(screen.getByRole("button", { name: "Pause preview" })).toBeInTheDocument();
    const rafCallsBeforeZero = rafSpy.mock.calls.length;

    rerender(
      <MultiTrackPlayer
        videos={[baseVideos[0]]}
        audioTracks={baseAudio}
        duration={0}
        position={1}
        onPositionChange={onPositionChange}
        subtractAmount={0.75}
      />,
    );
    expect(screen.getByRole("button", { name: "Play preview" })).toBeDisabled();
    expect(rafSpy).toHaveBeenCalledTimes(rafCallsBeforeZero);
  });
});
