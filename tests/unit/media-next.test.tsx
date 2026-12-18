import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MediaPlayer, nextCount, type MediaNextChoice } from "../../src";
import { columnsFor } from "../../src/components/media-next";
import { installFakeMedia, type FakeMedia } from "../utils/media";
import { installLayoutShims } from "../../src/testing";

// Issue #545: what a video offers when it ends. The grid is the player's; the choices and what pressing one does are the app's.

let media: FakeMedia;
let unshim: () => void;
beforeEach(() => {
  media = installFakeMedia();
  unshim = installLayoutShims({ width: 640, height: 360 });
});
afterEach(() => {
  media.uninstall();
  unshim();
});

const choices: MediaNextChoice[] = Array.from({ length: 20 }, (_, i) => ({
  id: `v${i}`,
  title: `Video ${i}`,
  subtitle: `Channel ${i}`,
  image: i % 2 ? `/t${i}.jpg` : undefined,
}));
const videoOf = (c: HTMLElement) => c.querySelector("video") as HTMLVideoElement;

describe("nextCount", () => {
  it("shows more choices as the picture grows, never fewer than one or more than fifteen", () => {
    expect(nextCount(0, 0)).toBe(1);
    expect(nextCount(300, 170)).toBe(1);
    const window = nextCount(640, 360);
    const full = nextCount(1920, 1080);
    expect(window).toBeGreaterThan(1);
    expect(full).toBeGreaterThan(window);
    expect(nextCount(5000, 5000)).toBe(15);
    expect(nextCount(640, 360)).toBeGreaterThanOrEqual(6); // a window is a grid of rows, not one row
  });
});

describe("columnsFor", () => {
  it("picks the columns whose stretched pictures come nearest 16:9", () => {
    expect(columnsFor(1, 640, 360)).toBe(1);
    expect(columnsFor(6, 640, 360)).toBe(3);
    expect(columnsFor(14, 1440, 810)).toBe(5);
  });

  it("takes the least short layout when none gives whole tiles, rather than stacking the choices", () => {
    expect(columnsFor(2, 640, 180)).toBe(2);
  });
});

describe("MediaPlayer next", () => {
  it("draws nothing while the video plays, then the choices when it ends, as many as fit", () => {
    const { container } = render(
      <MediaPlayer label="Tour" kind="video" src="/a.mp4" controls="strata" next={{ choices, onChoose: () => {} }} />,
    );
    act(() => media.loaded(videoOf(container), 60));
    expect(screen.queryByRole("group", { name: "Up next" })).toBeNull();
    act(() => media.end(videoOf(container)));
    const grid = screen.getByRole("group", { name: "Up next" });
    const tiles = grid.querySelectorAll("li");
    expect(tiles.length).toBe(nextCount(640, 360));
    expect(tiles.length).toBeLessThan(choices.length);
    expect(screen.getByRole("button", { name: /Video 0/ })).toHaveFocus();
  });

  it("tells the app which was chosen", async () => {
    const onChoose = vi.fn();
    const { container } = render(
      <MediaPlayer label="Tour" kind="video" src="/a.mp4" controls="strata" next={{ choices, onChoose }} />,
    );
    act(() => media.loaded(videoOf(container), 60));
    act(() => media.end(videoOf(container)));
    await userEvent.setup().click(screen.getByRole("button", { name: /Video 1/ }));
    expect(onChoose).toHaveBeenCalledWith(choices[1]);
  });

  it("goes away when Watch again plays the video, and uses the app's words", async () => {
    const { container } = render(
      <MediaPlayer
        label="Tour"
        kind="video"
        src="/a.mp4"
        controls="strata"
        next={{ choices, onChoose: () => {}, title: "Weiter", againLabel: "Nochmal" }}
      />,
    );
    act(() => media.loaded(videoOf(container), 60));
    act(() => media.end(videoOf(container)));
    expect(screen.getByRole("group", { name: "Weiter" })).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: "Nochmal" }));
    expect(screen.queryByRole("group", { name: "Weiter" })).toBeNull();
  });

  it("is not drawn without choices, for audio, or for a stream still being made", () => {
    const { container, rerender } = render(
      <MediaPlayer
        label="Tour"
        kind="video"
        src="/a.mp4"
        controls="strata"
        next={{ choices: [], onChoose: () => {} }}
      />,
    );
    act(() => media.loaded(videoOf(container), 60));
    act(() => media.end(videoOf(container)));
    expect(screen.queryByRole("group", { name: "Up next" })).toBeNull();
    rerender(
      <MediaPlayer label="Tour" kind="audio" src="/a.mp3" controls="strata" next={{ choices, onChoose: () => {} }} />,
    );
    expect(screen.queryByRole("group", { name: "Up next" })).toBeNull();
  });

  it("waits for the last source of a sequence", () => {
    const sources = [
      { src: "/1.mp4", title: "One", duration: 10 },
      { src: "/2.mp4", title: "Two", duration: 10 },
    ];
    const { container } = render(
      <MediaPlayer
        label="Tour"
        kind="video"
        sources={sources}
        autoAdvance={false}
        index={0}
        controls="strata"
        next={{ choices, onChoose: () => {} }}
      />,
    );
    act(() => media.loaded(videoOf(container), 10));
    act(() => media.end(videoOf(container)));
    expect(screen.queryByRole("group", { name: "Up next" })).toBeNull();
  });

  it("is drawn only when the last source ends, not for an earlier one that moved on", () => {
    const sources = [
      { src: "/1.mp4", title: "One", duration: 10 },
      { src: "/2.mp4", title: "Two", duration: 10 },
    ];
    const { container } = render(
      <MediaPlayer
        label="Tour"
        kind="video"
        sources={sources}
        controls="strata"
        next={{ choices, onChoose: () => {} }}
      />,
    );
    act(() => media.loaded(videoOf(container), 10));
    act(() => media.end(videoOf(container)));
    expect(screen.queryByRole("group", { name: "Up next" })).toBeNull();
    act(() => media.loaded(videoOf(container), 10));
    act(() => media.end(videoOf(container)));
    expect(screen.getByRole("group", { name: "Up next" })).toBeInTheDocument();
  });

  it("keeps the title of a single choice in a very small player", () => {
    unshim();
    unshim = installLayoutShims({ width: 320, height: 180 });
    const { container } = render(
      <MediaPlayer label="Tour" kind="video" src="/a.mp4" controls="strata" next={{ choices, onChoose: () => {} }} />,
    );
    act(() => media.loaded(videoOf(container), 60));
    act(() => media.end(videoOf(container)));
    const tiles = screen.getByRole("group", { name: "Up next" }).querySelectorAll("li");
    expect(tiles).toHaveLength(1);
    expect(tiles[0].querySelector("button")).toHaveClass("flex");
  });
});
