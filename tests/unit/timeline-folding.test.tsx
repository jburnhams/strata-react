import { describe, expect, it, vi } from "vite-plus/test";
import * as React from "react";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Timeline, TrackHeader, type TimelineItem, type TimelineLane } from "../../src";
import { renderWithStrata } from "../../src/testing";

// Folding child lanes, and the lane header's mute, lock and volume.

const lanes: TimelineLane[] = [
  { id: "v", label: "Video 1" },
  { id: "s", label: "Stems", parent: "v" },
  { id: "a", label: "Audio" },
];
const items: TimelineItem[] = [
  { id: "c", lane: "v", start: 0, length: 10, label: "clip" },
  { id: "st", lane: "s", start: 0, length: 10, label: "stem" },
  { id: "au", lane: "a", start: 0, length: 10, label: "bed" },
];
const tl = (props: Partial<React.ComponentProps<typeof Timeline>> = {}) => (
  <Timeline label="Edit" lanes={lanes} items={items} to={20} zoom={10} {...props} />
);

describe("folding lanes", () => {
  it("shows child lanes and a fold button on their parent", () => {
    renderWithStrata(tl());
    expect(screen.getByRole("button", { name: /^clip,/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^stem,/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Fold Video 1" })).toHaveAttribute("aria-expanded", "true");
    expect(screen.queryByRole("button", { name: "Fold Audio" })).toBeNull();
  });
  it("folds on its own, hiding the child lane and its items, and unfolds again", async () => {
    renderWithStrata(tl());
    await userEvent.click(screen.getByRole("button", { name: "Fold Video 1" }));
    expect(screen.queryByRole("button", { name: /^stem,/ })).toBeNull();
    expect(screen.queryByRole("group", { name: "Stems" })).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("Video 1 folded");
    await userEvent.click(screen.getByRole("button", { name: "Unfold Video 1" }));
    expect(screen.getByRole("button", { name: /^stem,/ })).toBeInTheDocument();
  });
  it("follows `folded` when the app holds it, and reports the press", async () => {
    const onFoldChange = vi.fn();
    renderWithStrata(tl({ folded: new Set(["v"]), onFoldChange }));
    expect(screen.queryByRole("button", { name: /^stem,/ })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Unfold Video 1" }));
    expect(onFoldChange).toHaveBeenCalledWith("v", false);
    expect(screen.queryByRole("button", { name: /^stem,/ })).toBeNull();
  });
  it("keeps the arrow keys on the lanes that show", async () => {
    renderWithStrata(tl({ folded: new Set(["v"]) }));
    screen.getByRole("button", { name: /^clip,/ }).focus();
    await userEvent.keyboard("{ArrowDown}");
    expect(screen.getByRole("button", { name: /^bed,/ })).toHaveFocus();
  });
  it("refuses a parent that is not an earlier lane", () => {
    expect(() => renderWithStrata(tl({ lanes: [{ id: "s", label: "S", parent: "v" }, lanes[0]!] }))).toThrow(/parent/);
  });
});

describe("TrackHeader", () => {
  it("names each control for its track and reports changes", async () => {
    const onMute = vi.fn();
    const onLock = vi.fn();
    const onVolume = vi.fn();
    renderWithStrata(<TrackHeader label="Audio" onMute={onMute} onLock={onLock} volume={0.5} onVolume={onVolume} />);
    await userEvent.click(screen.getByRole("button", { name: "Mute Audio" }));
    expect(onMute).toHaveBeenCalledWith(true);
    await userEvent.click(screen.getByRole("button", { name: "Lock Audio" }));
    expect(onLock).toHaveBeenCalledWith(true);
    const volume = screen.getByRole("slider", { name: "Volume of Audio" });
    expect(volume).toHaveValue("50");
    volume.focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(onVolume).toHaveBeenCalledWith(0.51);
  });
  it("draws only the controls it is given, and turns the volume off when locked", () => {
    renderWithStrata(<TrackHeader label="Kiln 1" locked onLock={() => {}} volume={1} onVolume={() => {}} />);
    expect(screen.queryByRole("button", { name: "Mute Kiln 1" })).toBeNull();
    expect(screen.getByRole("button", { name: "Lock Kiln 1" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("slider", { name: "Volume of Kiln 1" })).toBeDisabled();
  });
  it("refuses a volume outside 0 to 1", () => {
    expect(() => renderWithStrata(<TrackHeader label="x" volume={2} />)).toThrow(RangeError);
  });
});
