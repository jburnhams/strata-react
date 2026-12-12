import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { MomentRatingTrack, buildRatingSegments, cutsOf, ratingAt, type CutRange, type RatingPoint } from "../../src";
import { renderWithStrata } from "../../src/testing";

describe("rating-curve helpers", () => {
  it("tiles scenes into contiguous cut ranges including leading, middle, and trailing gaps", () => {
    expect(cutsOf([], 0)).toEqual([]);
    expect(cutsOf([], null)).toEqual([]);
    expect(cutsOf([], 60)).toEqual([{ start: 0, end: 60 }]);

    const tiled = cutsOf(
      [
        {
          cuts: [
            { start: 20, end: 35 },
            { start: 10, end: 10 }, // zero-length ignored
            { start: 5, end: 15 },
            { start: 12, end: 14 }, // fully contained in [5, 15], skipped
          ],
        },
        {
          cuts: [{ start: 30, end: 40 }], // overlapping start clamped to cursor 35
        },
      ],
      50,
    );
    expect(tiled).toEqual([
      { start: 0, end: 5 },
      { start: 5, end: 15 },
      { start: 15, end: 20 },
      { start: 20, end: 35 },
      { start: 35, end: 40 },
      { start: 40, end: 50 },
    ]);

    // When the final cut already reaches duration, no trailing gap is appended
    expect(cutsOf([{ cuts: [{ start: 0, end: 20 }] }], 20)).toEqual([{ start: 0, end: 20 }]);

    // Clips cuts to [0, dur], skipping cuts that start at or past dur
    expect(
      cutsOf(
        [
          {
            cuts: [
              { start: -5, end: 10 },
              { start: 15, end: 30 },
              { start: 20, end: 40 },
              { start: 25, end: 35 },
            ],
          },
        ],
        20,
      ),
    ).toEqual([
      { start: 0, end: 10 },
      { start: 10, end: 15 },
      { start: 15, end: 20 },
    ]);

    // When duration is 0/null, positive cuts are preserved without clipping
    expect(cutsOf([{ cuts: [{ start: 0, end: 10 }] }], null)).toEqual([{ start: 0, end: 10 }]);
  });

  it("builds flat-extended and linearly-interpolated rating segments strictly per cut", () => {
    const cuts: CutRange[] = [
      { start: 0, end: 10 },
      { start: 10, end: 20 },
      { start: 20, end: 30 },
    ];
    const points: RatingPoint[] = [
      { id: 2, at: 6, rating: 4 },
      { id: 1, at: 2, rating: 2 },
      // cut [10, 20) intentionally unrated
      { id: 3, at: 20, rating: 5 }, // exact start of last cut
      { id: 4, at: 30, rating: 3 }, // exact end of last cut
    ];
    const segs = buildRatingSegments(points, cuts);
    expect(segs).toEqual([
      {
        cutStart: 0,
        cutEnd: 10,
        points: [
          { at: 0, rating: 2 },
          { at: 2, rating: 2 },
          { at: 6, rating: 4 },
          { at: 10, rating: 4 },
        ],
      },
      {
        cutStart: 20,
        cutEnd: 30,
        points: [
          { at: 20, rating: 5 },
          { at: 30, rating: 3 },
        ],
      },
    ]);
  });

  it("breaks ties by id when two points share the exact same timestamp", () => {
    const cuts: CutRange[] = [{ start: 0, end: 10 }];
    const points: RatingPoint[] = [
      { id: 10, at: 5, rating: 4 },
      { id: 2, at: 5, rating: 2 },
    ];
    const segs = buildRatingSegments(points, cuts);
    expect(segs[0]?.points).toEqual([
      { at: 0, rating: 2 },
      { at: 5, rating: 2 },
      { at: 5, rating: 4 },
      { at: 10, rating: 4 },
    ]);
    expect(ratingAt(2, points, cuts)).toBe(2);
    expect(ratingAt(8, points, cuts)).toBe(4);
  });

  it("evaluates ratingAt within cuts, returning null outside cuts or in unrated cuts", () => {
    const cuts: CutRange[] = [
      { start: 0, end: 10 },
      { start: 10, end: 20 },
    ];
    const points: RatingPoint[] = [
      { id: 1, at: 2, rating: 1 },
      { id: 2, at: 6, rating: 5 },
      { id: 3, at: 8, rating: 3 },
    ];
    expect(ratingAt(-1, points, cuts)).toBeNull();
    expect(ratingAt(15, points, cuts)).toBeNull();
    expect(ratingAt(0, points, cuts)).toBe(1);
    expect(ratingAt(2, points, cuts)).toBe(1);
    expect(ratingAt(4, points, cuts)).toBe(3);
    expect(ratingAt(7, points, cuts)).toBe(4);
    expect(ratingAt(9, points, cuts)).toBe(3);
  });
});

describe("MomentRatingTrack", () => {
  const cuts: CutRange[] = [
    { start: 0, end: 30 },
    { start: 30, end: 60 },
  ];
  const ratings: RatingPoint[] = [
    { id: 1, at: 10, rating: 2 },
    { id: 2, at: 20, rating: 4 },
  ];

  it("renders score buttons, current rating caption, SVG graph, and dot controls", () => {
    renderWithStrata(
      <MomentRatingTrack
        duration={60}
        time={15}
        cuts={cuts}
        ratings={ratings}
        onAdd={vi.fn()}
        onUpdate={vi.fn()}
        onDelete={vi.fn()}
        onSeek={vi.fn()}
      />,
    );

    expect(screen.getByText("Rate moment")).toBeInTheDocument();
    expect(screen.getByText("Now: 3.0 / 5 · 1 worst · 5 best")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Rate 1 (worst)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Rate 5 (best)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Rating 2 at 0:10" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "Rating 4 at 0:20" })).toHaveAttribute("aria-pressed", "false");
  });

  it("handles zero duration, custom labels, empty ratings, and inline errors", () => {
    renderWithStrata(
      <MomentRatingTrack
        duration={0}
        time={0}
        cuts={[]}
        ratings={[]}
        onAdd={vi.fn()}
        onUpdate={vi.fn()}
        onDelete={vi.fn()}
        onSeek={vi.fn()}
        label="Score clip"
        lowLabel="1"
        highLabel="5"
        error="Could not save rating."
      />,
    );

    expect(screen.getByText("Score clip")).toBeInTheDocument();
    expect(screen.getByText("1 · 5")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Rate 1 (1)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Rate 5 (5)" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Could not save rating.");
  });

  it("adds a rating using getPlayheadTime (or time fallback) when no dot is selected", () => {
    const onAdd = vi.fn();
    const { rerender } = renderWithStrata(
      <MomentRatingTrack
        duration={60}
        time={12}
        getPlayheadTime={() => 18.5}
        cuts={cuts}
        ratings={ratings}
        onAdd={onAdd}
        onUpdate={vi.fn()}
        onDelete={vi.fn()}
        onSeek={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Rate 5 (best)" }));
    expect(onAdd).toHaveBeenCalledWith(18.5, 5);

    rerender(
      <MomentRatingTrack
        duration={60}
        time={12}
        cuts={cuts}
        ratings={ratings}
        onAdd={onAdd}
        onUpdate={vi.fn()}
        onDelete={vi.fn()}
        onSeek={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Rate 3" }));
    expect(onAdd).toHaveBeenCalledWith(12, 3);
  });

  it("selects a dot, seeks to it, updates synchronously or asynchronously keeping returned id selected, and deletes", async () => {
    const onSeek = vi.fn();
    const onUpdateSync = vi.fn(() => ({ id: 2 }));
    const onDeleteSync = vi.fn();

    const { rerender } = renderWithStrata(
      <MomentRatingTrack
        duration={60}
        time={15}
        cuts={cuts}
        ratings={ratings}
        onAdd={vi.fn()}
        onUpdate={onUpdateSync}
        onDelete={onDeleteSync}
        onSeek={onSeek}
      />,
    );

    const dot1 = screen.getByRole("button", { name: "Rating 2 at 0:10" });
    fireEvent.click(dot1);
    expect(onSeek).toHaveBeenCalledWith(10);
    expect(dot1).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Rating at 0:10")).toBeInTheDocument();

    // Update synchronously, returning { id: 2 } -> selection moves to dot 2
    fireEvent.click(screen.getByRole("button", { name: "Change rating to 5 (best)" }));
    expect(onUpdateSync).toHaveBeenCalledWith(1, 5);
    expect(screen.getByRole("button", { name: "Rating 4 at 0:20" })).toHaveAttribute("aria-pressed", "true");

    // Clicking the already-selected dot toggles it off
    fireEvent.click(screen.getByRole("button", { name: "Rating 4 at 0:20" }));
    expect(screen.getByText("Rate moment")).toBeInTheDocument();

    // Async update returning { id: 1 } and async delete
    const onUpdateAsync = vi.fn(async () => ({ id: 1 }));
    const onDeleteAsync = vi.fn(async () => undefined);
    rerender(
      <MomentRatingTrack
        duration={60}
        time={15}
        cuts={cuts}
        ratings={ratings}
        onAdd={vi.fn()}
        onUpdate={onUpdateAsync}
        onDelete={onDeleteAsync}
        onSeek={onSeek}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Rating 4 at 0:20" }));
    fireEvent.click(screen.getByRole("button", { name: "Change rating to 3" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Rating 2 at 0:10" })).toHaveAttribute("aria-pressed", "true");
    });

    // Async update returning undefined keeps existing selection
    const onUpdateVoidAsync = vi.fn(async () => undefined);
    rerender(
      <MomentRatingTrack
        duration={60}
        time={15}
        cuts={cuts}
        ratings={ratings}
        onAdd={vi.fn()}
        onUpdate={onUpdateVoidAsync}
        onDelete={onDeleteAsync}
        onSeek={onSeek}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Change rating to 4" }));
    await waitFor(() => expect(onUpdateVoidAsync).toHaveBeenCalledWith(1, 4));
    expect(screen.getByRole("button", { name: "Rating 2 at 0:10" })).toHaveAttribute("aria-pressed", "true");

    // Async delete clears selection when resolved
    fireEvent.click(screen.getByRole("button", { name: "Delete rating" }));
    await waitFor(() => {
      expect(onDeleteAsync).toHaveBeenCalledWith(1);
      expect(screen.getByText("Rate moment")).toBeInTheDocument();
    });

    // Sync delete clears selection immediately, and sync void update keeps existing selection
    const onUpdateVoidSync = vi.fn();
    rerender(
      <MomentRatingTrack
        duration={60}
        time={15}
        cuts={cuts}
        ratings={ratings}
        onAdd={vi.fn()}
        onUpdate={onUpdateVoidSync}
        onDelete={onDeleteSync}
        onSeek={onSeek}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Rating 2 at 0:10" }));
    fireEvent.click(screen.getByRole("button", { name: "Change rating to 1 (worst)" }));
    expect(onUpdateVoidSync).toHaveBeenCalledWith(1, 1);
    expect(screen.getByRole("button", { name: "Rating 2 at 0:10" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Delete rating" }));
    expect(onDeleteSync).toHaveBeenCalledWith(1);
    expect(screen.getByText("Rate moment")).toBeInTheDocument();
  });

  it("handles async delete when selection changes before delete resolves", async () => {
    let resolveDelete!: () => void;
    const onDelete = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveDelete = resolve;
        }),
    );

    renderWithStrata(
      <MomentRatingTrack
        duration={60}
        time={15}
        cuts={cuts}
        ratings={ratings}
        onAdd={vi.fn()}
        onUpdate={vi.fn()}
        onDelete={onDelete}
        onSeek={vi.fn()}
        defaultSelectedId={1}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Delete rating" }));
    // Switch selection to dot 2 before delete of dot 1 finishes
    fireEvent.click(screen.getByRole("button", { name: "Rating 4 at 0:20" }));
    resolveDelete();
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Rating 4 at 0:20" })).toHaveAttribute("aria-pressed", "true");
    });
  });

  it("seeks on graph background click and ignores zero-width layout", () => {
    const onSeek = vi.fn();
    renderWithStrata(
      <MomentRatingTrack
        duration={60}
        time={15}
        cuts={cuts}
        ratings={ratings}
        onAdd={vi.fn()}
        onUpdate={vi.fn()}
        onDelete={vi.fn()}
        onSeek={onSeek}
        defaultSelectedId={1}
      />,
    );

    const bg = screen.getByRole("button", { name: "Moment ratings over video timeline" });
    const plotDiv = bg.parentElement!;

    // Zero-width rect -> no seek, still deselects
    vi.spyOn(plotDiv, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      width: 0,
      height: 96,
      right: 0,
      bottom: 96,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    fireEvent.click(bg, { clientX: 100 });
    expect(onSeek).not.toHaveBeenCalled();
    expect(screen.getByText("Rate moment")).toBeInTheDocument();

    // Real rect (600px wide: PAD_L=22, PLOT_W=570 -> midpoint is 22 + 285 = 307)
    vi.spyOn(plotDiv, "getBoundingClientRect").mockReturnValue({
      left: 10,
      top: 0,
      width: 600,
      height: 96,
      right: 610,
      bottom: 96,
      x: 10,
      y: 0,
      toJSON: () => ({}),
    });
    fireEvent.click(bg, { clientX: 10 + 307 });
    expect(onSeek).toHaveBeenCalledWith(30);
  });

  it("handles 1-5, Delete/Backspace, and Escape shortcuts and ignores repeat/modifiers/editable targets/busy/disabled", () => {
    const onAdd = vi.fn();
    const onUpdate = vi.fn();
    const onDelete = vi.fn();

    const { rerender } = renderWithStrata(
      <div>
        <input aria-label="Note" />
        <MomentRatingTrack
          duration={60}
          time={15}
          cuts={cuts}
          ratings={ratings}
          onAdd={onAdd}
          onUpdate={onUpdate}
          onDelete={onDelete}
          onSeek={vi.fn()}
        />
      </div>,
    );

    // Ignored: repeat, modifiers, editable target, non-matching key
    fireEvent.keyDown(window, { key: "3", repeat: true });
    fireEvent.keyDown(window, { key: "3", metaKey: true });
    fireEvent.keyDown(window, { key: "3", ctrlKey: true });
    fireEvent.keyDown(window, { key: "3", altKey: true });
    fireEvent.keyDown(screen.getByLabelText("Note"), { key: "3" });
    fireEvent.keyDown(window, { key: "9" });
    expect(onAdd).not.toHaveBeenCalled();

    // Valid 1-5 adds rating
    fireEvent.keyDown(window, { key: "4" });
    expect(onAdd).toHaveBeenCalledWith(15, 4);

    // Select dot 1, non-matching key is ignored, then Escape deselects
    fireEvent.click(screen.getByRole("button", { name: "Rating 2 at 0:10" }));
    fireEvent.keyDown(window, { key: "x" });
    expect(screen.getByRole("button", { name: "Rating 2 at 0:10" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.getByText("Rate moment")).toBeInTheDocument();
    // Escape when nothing is selected is a no-op
    fireEvent.keyDown(window, { key: "Escape" });

    // Select dot 1, then Delete deletes it
    fireEvent.click(screen.getByRole("button", { name: "Rating 2 at 0:10" }));
    fireEvent.keyDown(window, { key: "Delete" });
    expect(onDelete).toHaveBeenCalledWith(1);

    // Select dot 2, then Backspace deletes it
    fireEvent.click(screen.getByRole("button", { name: "Rating 4 at 0:20" }));
    fireEvent.keyDown(window, { key: "Backspace" });
    expect(onDelete).toHaveBeenCalledWith(2);

    // Busy ignores 1-5 and Delete shortcuts without calling preventDefault
    onAdd.mockClear();
    onUpdate.mockClear();
    onDelete.mockClear();
    rerender(
      <MomentRatingTrack
        duration={60}
        time={15}
        cuts={cuts}
        ratings={ratings}
        onAdd={onAdd}
        onUpdate={onUpdate}
        onDelete={onDelete}
        onSeek={vi.fn()}
        busy
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Rating 2 at 0:10" }));
    const busyNumEvent = new KeyboardEvent("keydown", { key: "5", cancelable: true });
    window.dispatchEvent(busyNumEvent);
    expect(busyNumEvent.defaultPrevented).toBe(false);
    const busyDelEvent = new KeyboardEvent("keydown", { key: "Delete", cancelable: true });
    window.dispatchEvent(busyDelEvent);
    expect(busyDelEvent.defaultPrevented).toBe(false);
    expect(onUpdate).not.toHaveBeenCalled();
    expect(onDelete).not.toHaveBeenCalled();

    // Already defaultPrevented or IME composing events are ignored
    rerender(
      <MomentRatingTrack
        duration={60}
        time={15}
        cuts={cuts}
        ratings={ratings}
        onAdd={onAdd}
        onUpdate={onUpdate}
        onDelete={onDelete}
        onSeek={vi.fn()}
      />,
    );
    const preventedEvent = new KeyboardEvent("keydown", { key: "2", cancelable: true });
    preventedEvent.preventDefault();
    window.dispatchEvent(preventedEvent);
    const composingEvent = new KeyboardEvent("keydown", { key: "2", isComposing: true });
    window.dispatchEvent(composingEvent);
    expect(onAdd).not.toHaveBeenCalled();
    expect(onUpdate).not.toHaveBeenCalled();

    // shortcuts={false} disables window listener completely
    rerender(
      <MomentRatingTrack
        duration={60}
        time={15}
        cuts={cuts}
        ratings={ratings}
        onAdd={onAdd}
        onUpdate={onUpdate}
        onDelete={onDelete}
        onSeek={vi.fn()}
        shortcuts={false}
      />,
    );
    fireEvent.keyDown(window, { key: "2" });
    expect(onAdd).not.toHaveBeenCalled();
  });

  it("swallows rejected async onAdd, onUpdate, and onDelete promises and preserves selection on failed delete", async () => {
    const onAdd = vi.fn(() => Promise.reject(new Error("add failed")));
    const onUpdate = vi.fn(() => Promise.reject(new Error("update failed")));
    const onDelete = vi.fn(() => Promise.reject(new Error("delete failed")));

    renderWithStrata(
      <MomentRatingTrack
        duration={60}
        time={15}
        cuts={cuts}
        ratings={ratings}
        onAdd={onAdd}
        onUpdate={onUpdate}
        onDelete={onDelete}
        onSeek={vi.fn()}
      />,
    );

    // Rejected async add
    fireEvent.click(screen.getByRole("button", { name: "Rate 3" }));
    expect(onAdd).toHaveBeenCalledWith(15, 3);

    // Select dot 1, then trigger rejected async update and rejected async delete
    const dot1 = screen.getByRole("button", { name: "Rating 2 at 0:10" });
    fireEvent.click(dot1);
    fireEvent.click(screen.getByRole("button", { name: "Change rating to 5 (best)" }));
    expect(onUpdate).toHaveBeenCalledWith(1, 5);
    fireEvent.click(screen.getByRole("button", { name: "Delete rating" }));
    expect(onDelete).toHaveBeenCalledWith(1);

    // Let promise rejections settle; selection must remain intact because delete failed
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(dot1).toHaveAttribute("aria-pressed", "true");
  });
});
