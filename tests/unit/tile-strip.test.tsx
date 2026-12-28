import * as React from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import {
  Button,
  moveTile,
  TileStrip,
  TileStripChoice,
  TileStripTrack,
  useTileStrip,
  type TileTemplatePart,
} from "../../src";

const settle = () => act(() => new Promise((done) => setTimeout(done, 10)));

function StripControls({ label = "Strip actions" }: { label?: string }) {
  const strip = useTileStrip<string>();
  return (
    <div role="group" aria-label={label}>
      <Button onClick={() => strip.remove()}>Remove</Button>
      <Button onClick={() => strip.clear()}>Clear</Button>
      <span data-testid="picked">{strip.picked === null ? "none" : String(strip.picked)}</span>
      <span data-testid="full">{String(strip.full)}</span>
    </div>
  );
}

function SequenceHarness({
  initial = [],
  max,
  fixedSlots,
  currentIndex,
  locked,
  controlled = false,
}: {
  initial?: string[];
  max?: number;
  fixedSlots?: number;
  currentIndex?: number;
  locked?: boolean;
  controlled?: boolean;
}) {
  const [items, setItems] = React.useState<string[]>(initial);
  const [picked, setPicked] = React.useState<number | null>(null);
  return (
    <TileStrip
      items={items}
      max={max}
      fixedSlots={fixedSlots}
      locked={locked}
      ghostTestId="held-tile"
      picked={controlled ? picked : undefined}
      onPick={controlled ? setPicked : undefined}
      onChange={(next, nextPicked) => {
        setItems(next);
        if (controlled) setPicked(nextPicked);
      }}
    >
      <TileStripTrack<string>
        label="Tiles in order"
        currentIndex={currentIndex}
        renderItem={(item) => item}
        itemLabel={(item, i) => `Tile ${i + 1}, ${item}`}
        itemSay={(item) => item}
        nextLabel="Next tile"
        emptyLabel="Empty square"
        renderNext={(empty) => (empty ? "Tap or drop" : "+")}
      />
      <StripControls />
      <div role="group" aria-label="Choices">
        {["bear", "frog", "duck", "cat"].map((word) => (
          <TileStripChoice key={word} value={word}>
            {({ disabled, onClick }) => (
              <Button disabled={disabled} onClick={onClick}>
                {word}
              </Button>
            )}
          </TileStripChoice>
        ))}
      </div>
    </TileStrip>
  );
}

function BlanksHarness({
  initial = [null, null],
  template,
  locked,
  onFixedPress,
}: {
  initial?: (string | null)[];
  template?: TileTemplatePart<string>[];
  locked?: boolean;
  onFixedPress?: (value: string, pos: number) => void;
}) {
  const [slots, setSlots] = React.useState<(string | null)[]>(initial);
  return (
    <TileStrip
      slots={slots}
      template={template}
      locked={locked}
      ghostTestId="held-word"
      onChange={(next) => setSlots(next)}
    >
      <TileStripTrack<string, string>
        label="Sentence blanks"
        renderItem={(item) => item}
        itemLabel={(item, i) => `Blank ${i + 1}, ${item}`}
        itemSay={(item) => item}
        fixedSay={(word) => word}
        onFixedPress={onFixedPress}
      />
      <StripControls />
      <div role="group" aria-label="Choices">
        {["cat", "dog", "jumps", "sleeps"].map((word) => (
          <TileStripChoice key={word} value={word}>
            {({ disabled, onClick }) => (
              <Button disabled={disabled} onClick={onClick}>
                {word}
              </Button>
            )}
          </TileStripChoice>
        ))}
      </div>
    </TileStrip>
  );
}

function drag(from: HTMLElement, x: number, y: number, testId: string) {
  fireEvent.pointerDown(from, { button: 0, isPrimary: true, pointerId: 1, clientX: 500, clientY: 500 });
  fireEvent.pointerMove(window, { pointerId: 1, clientX: x, clientY: y });
  expect(screen.getByTestId(testId)).toBeInTheDocument();
  fireEvent.pointerUp(window, { pointerId: 1, clientX: x, clientY: y });
  fireEvent.click(from);
  expect(screen.queryByTestId(testId)).not.toBeInTheDocument();
}

describe("moveTile", () => {
  it("moves items without mutating and clamps out-of-bounds targets", () => {
    const src = ["a", "b", "c", "d"];
    expect(moveTile(src, 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(moveTile(src, 2, 0)).toEqual(["c", "a", "b", "d"]);
    expect(moveTile(src, 1, 99)).toEqual(["a", "c", "d", "b"]);
    expect(moveTile(src, 3, -5)).toEqual(["d", "a", "b", "c"]);
    expect(moveTile(src, 1, 1)).toEqual(["a", "b", "c", "d"]);
    expect(moveTile([], 0, 1)).toEqual([]);
    expect(src).toEqual(["a", "b", "c", "d"]);
  });
});

describe("TileStrip context guard", () => {
  it("throws when useTileStrip is called outside <TileStrip>", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(() => render(<StripControls />)).toThrow(/must be used inside <TileStrip>/);
    spy.mockRestore();
  });
});

describe("TileStrip sequence mode", () => {
  it("appends, highlights, replaces in place keeping highlight, removes on second click, and returns to appending", async () => {
    const user = userEvent.setup();
    render(<SequenceHarness max={3} controlled />);
    const choices = screen.getByRole("group", { name: "Choices" });

    expect(screen.getByRole("button", { name: "Next tile" })).toHaveAttribute("aria-pressed", "true");
    await user.click(within(choices).getByRole("button", { name: "bear" }));
    await user.click(within(choices).getByRole("button", { name: "frog" }));
    await user.click(within(choices).getByRole("button", { name: "duck" }));
    expect(screen.getByTestId("full")).toHaveTextContent("true");
    expect(screen.queryByRole("button", { name: "Next tile" })).not.toBeInTheDocument();
    expect(within(choices).getByRole("button", { name: "cat" })).toBeDisabled();

    // Highlight second tile: enables choice replacement, sets aria-description, renders danger removal badge.
    const frog = screen.getByRole("button", { name: "Tile 2, frog" });
    await user.click(frog);
    expect(frog).toHaveAttribute("aria-pressed", "true");
    expect(frog).toHaveAttribute("aria-description", "Press again to take it off");
    expect(frog.querySelector("[data-remove]")).toBeInTheDocument();
    expect(within(choices).getByRole("button", { name: "cat" })).toBeEnabled();

    // Replace keeps the highlight on slot 2.
    await user.click(within(choices).getByRole("button", { name: "cat" }));
    const cat = screen.getByRole("button", { name: "Tile 2, cat" });
    expect(cat).toHaveAttribute("aria-pressed", "true");

    // Clicking the already-highlighted tile removes it.
    await user.click(cat);
    const list = within(screen.getByRole("list", { name: "Tiles in order" }));
    expect(list.getAllByRole("button", { name: /^Tile / }).map((b) => b.getAttribute("aria-label"))).toEqual([
      "Tile 1, bear",
      "Tile 2, duck",
    ]);

    // Highlight tile 1, then click Next tile to return to appending.
    await user.click(screen.getByRole("button", { name: "Tile 1, bear" }));
    await user.click(screen.getByRole("button", { name: "Next tile" }));
    expect(screen.getByRole("button", { name: "Next tile" })).toHaveAttribute("aria-pressed", "true");
    await user.click(within(choices).getByRole("button", { name: "frog" }));
    expect(list.getAllByRole("button", { name: /^Tile / }).map((b) => b.getAttribute("aria-label"))).toEqual([
      "Tile 1, bear",
      "Tile 2, duck",
      "Tile 3, frog",
    ]);

    // Context remove and clear helpers.
    await user.click(screen.getByRole("button", { name: "Remove" }));
    expect(list.getAllByRole("button", { name: /^Tile / })).toHaveLength(2);
    await user.click(screen.getByRole("button", { name: "Clear" }));
    expect(list.queryAllByRole("button", { name: /^Tile / })).toHaveLength(0);
  });

  it("renders fixedSlots, currentIndex aria-current, and locked read-only tiles", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<SequenceHarness initial={["bear", "frog"]} fixedSlots={4} currentIndex={1} />);
    expect(screen.getByRole("button", { name: "Tile 2, frog" })).toHaveAttribute("aria-current", "step");
    expect(screen.getByRole("button", { name: "Next tile" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Empty square" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Tile 1, bear" }));
    await user.click(screen.getByRole("button", { name: "Empty square" }));
    expect(screen.getByTestId("picked")).toHaveTextContent("none");

    rerender(<SequenceHarness initial={["bear", "frog"]} fixedSlots={4} currentIndex={0} locked />);
    expect(screen.getByRole("img", { name: "Tile 1, bear" })).toHaveAttribute("aria-current", "step");
    expect(screen.queryByRole("button", { name: "Next tile" })).not.toBeInTheDocument();
    expect(within(screen.getByRole("group", { name: "Choices" })).getByRole("button", { name: "duck" })).toBeDisabled();
  });

  it("drags choices onto slots and reorders placed tiles without colliding with numeric values", async () => {
    const NumericHarness = () => {
      const [items, setItems] = React.useState<number[]>([0, 1, 2]);
      return (
        <TileStrip items={items} ghostTestId="held-num" onChange={(next) => setItems(next)}>
          <TileStripTrack<number>
            label="Numbers"
            renderItem={(n) => String(n)}
            itemLabel={(n, i) => `Num ${i + 1}, ${n}`}
          />
          <div role="group" aria-label="Number choices">
            {[0, 3].map((n) => (
              <TileStripChoice key={n} value={n}>
                {({ disabled, onClick }) => (
                  <Button disabled={disabled} onClick={onClick}>
                    {String(n)}
                  </Button>
                )}
              </TileStripChoice>
            ))}
          </div>
        </TileStrip>
      );
    };
    render(<NumericHarness />);
    const place = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
      this: HTMLElement,
    ) {
      const at = this.tagName === "LI" ? [...this.parentElement!.children].indexOf(this) : 0;
      return new DOMRect(at * 70, 0, 60, 60);
    });
    const labels = () =>
      within(screen.getByRole("list", { name: "Numbers" }))
        .getAllByRole("button", { name: /^Num / })
        .map((b) => b.getAttribute("aria-label"));

    drag(screen.getByRole("button", { name: "Num 1, 0" }), 150, 30, "held-num");
    expect(labels()).toEqual(["Num 1, 1", "Num 2, 2", "Num 3, 0"]);
    await settle();

    // Same slot drop is a no-op.
    drag(screen.getByRole("button", { name: "Num 1, 1" }), 20, 30, "held-num");
    expect(labels()).toEqual(["Num 1, 1", "Num 2, 2", "Num 3, 0"]);
    await settle();

    // Drag choice onto existing slot replaces it; drag off-target does nothing.
    drag(
      within(screen.getByRole("group", { name: "Number choices" })).getByRole("button", { name: "3" }),
      20,
      30,
      "held-num",
    );
    expect(labels()).toEqual(["Num 1, 3", "Num 2, 2", "Num 3, 0"]);
    await settle();

    // Drag onto trailing empty slot appends.
    drag(
      within(screen.getByRole("group", { name: "Number choices" })).getByRole("button", { name: "0" }),
      220,
      30,
      "held-num",
    );
    expect(labels()).toEqual(["Num 1, 3", "Num 2, 2", "Num 3, 0", "Num 4, 0"]);
    await settle();

    drag(screen.getByRole("button", { name: "Num 1, 3" }), 20, 900, "held-num");
    expect(labels()).toEqual(["Num 1, 3", "Num 2, 2", "Num 3, 0", "Num 4, 0"]);
    place.mockRestore();
  });
});

describe("TileStrip blanks mode", () => {
  it("fills blanks in order, replaces when full, clears on second click, and renders fixed template tiles", async () => {
    const user = userEvent.setup();
    const onFixedPress = vi.fn();
    const template: TileTemplatePart<string>[] = [
      { kind: "fixed", key: "f0", value: "the" },
      { kind: "blank", index: 0 },
      { kind: "blank", index: 1 },
    ];
    render(<BlanksHarness template={template} onFixedPress={onFixedPress} />);
    const choices = screen.getByRole("group", { name: "Choices" });

    await user.click(screen.getByRole("button", { name: "the" }));
    expect(onFixedPress).toHaveBeenCalledWith("the", 0);

    // Fill blank 1 -> auto-advances to blank 2.
    await user.click(within(choices).getByRole("button", { name: "cat" }));
    expect(screen.getByRole("button", { name: "Blank 1, cat" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Blank 2" })).toHaveAttribute("aria-pressed", "true");

    // Fill blank 2 -> stays highlighted because no empty blank remains.
    await user.click(within(choices).getByRole("button", { name: "jumps" }));
    expect(screen.getByRole("button", { name: "Blank 2, jumps" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Blank 2, jumps" })).toHaveAttribute(
      "aria-description",
      "Press again to clear",
    );

    // Highlight blank 1, replace it, then press again to clear.
    await user.click(screen.getByRole("button", { name: "Blank 1, cat" }));
    await user.click(within(choices).getByRole("button", { name: "dog" }));
    expect(screen.getByRole("button", { name: "Blank 1, dog" })).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByRole("button", { name: "Blank 1, dog" }));
    expect(screen.getByRole("button", { name: "Blank 1" })).toHaveAttribute("aria-pressed", "true");

    // Select blank 2 and use context Remove, then refill and Clear.
    await user.click(screen.getByRole("button", { name: "Blank 2, jumps" }));
    await user.click(screen.getByRole("button", { name: "Remove" }));
    expect(screen.getByRole("button", { name: "Blank 2" })).toBeInTheDocument();
    await user.click(within(choices).getByRole("button", { name: "cat" }));
    await user.click(within(choices).getByRole("button", { name: "sleeps" }));
    await user.click(screen.getByRole("button", { name: "Clear" }));
    expect(screen.getByRole("button", { name: "Blank 1" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Blank 2" })).toBeInTheDocument();
  });

  it("drags choices into blanks and swaps filled blanks", async () => {
    render(<BlanksHarness initial={["cat", null]} />);
    const place = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
      this: HTMLElement,
    ) {
      const at = this.tagName === "LI" ? [...this.parentElement!.children].indexOf(this) : 0;
      return new DOMRect(at * 80, 0, 70, 70);
    });
    const choices = screen.getByRole("group", { name: "Choices" });

    drag(screen.getByRole("button", { name: "Blank 1, cat" }), 100, 30, "held-word");
    expect(screen.getByRole("button", { name: "Blank 1" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Blank 2, cat" })).toBeInTheDocument();
    await settle();

    drag(within(choices).getByRole("button", { name: "sleeps" }), 20, 30, "held-word");
    expect(screen.getByRole("button", { name: "Blank 1, sleeps" })).toBeInTheDocument();
    await settle();

    // Swap two filled blanks.
    drag(screen.getByRole("button", { name: "Blank 1, sleeps" }), 100, 30, "held-word");
    expect(screen.getByRole("button", { name: "Blank 1, cat" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Blank 2, sleeps" })).toBeInTheDocument();
    await settle();

    // Same blank drop is a no-op.
    drag(screen.getByRole("button", { name: "Blank 1, cat" }), 20, 30, "held-word");
    expect(screen.getByRole("button", { name: "Blank 1, cat" })).toBeInTheDocument();
    place.mockRestore();
  });

  it("renders read-only blanks when locked", () => {
    render(<BlanksHarness initial={["cat", null]} locked />);
    expect(screen.getByRole("img", { name: "Blank 1, cat" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Blank 2" })).toBeInTheDocument();
  });
});

describe("TileStrip edge-case invariants", () => {
  it("throws when two distinct object values collide on the default valueKey", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const a = { id: "a" };
    const b = { id: "b" };
    expect(() =>
      render(
        <TileStrip items={[]} onChange={() => undefined}>
          <TileStripChoice value={a}>{({ onClick }) => <Button onClick={onClick}>A</Button>}</TileStripChoice>
          <TileStripChoice value={b}>{({ onClick }) => <Button onClick={onClick}>B</Button>}</TileStripChoice>
        </TileStrip>,
      ),
    ).toThrow(/unique valueKey/);
    spy.mockRestore();
  });

  it("reconciles selection when items shrink, notifies onPick on uncontrolled edits, and restores focus on removal", async () => {
    const user = userEvent.setup();
    const onPick = vi.fn();
    const ShrinkHarness = () => {
      const [items, setItems] = React.useState(["a", "b", "c"]);
      return (
        <TileStrip items={items} onPick={onPick} onChange={(next) => setItems(next)}>
          <TileStripTrack<string>
            label="Tiles"
            renderItem={(x) => x}
            itemLabel={(x, i) => `Tile ${i + 1}, ${x}`}
            nextLabel="Next tile"
          />
          <Button onClick={() => setItems(["a"])}>Shrink</Button>
          <Button onClick={() => setItems(["a", "b", "c"])}>Grow</Button>
          <TileStripChoice value="x">{({ onClick }) => <Button onClick={onClick}>x</Button>}</TileStripChoice>
        </TileStrip>
      );
    };
    render(<ShrinkHarness />);
    await user.click(screen.getByRole("button", { name: "Tile 3, c" }));
    expect(onPick).toHaveBeenLastCalledWith(2);
    await user.click(screen.getByRole("button", { name: "Shrink" }));
    expect(onPick).toHaveBeenLastCalledWith(null);
    // Growing back before another edit must not resurrect the stale highlight at index 2.
    await user.click(screen.getByRole("button", { name: "Grow" }));
    expect(screen.getByRole("button", { name: "Tile 3, c" })).toHaveAttribute("aria-pressed", "false");
    await user.click(screen.getByRole("button", { name: "Shrink" }));
    await user.click(screen.getByRole("button", { name: "x" }));
    expect(screen.getByRole("button", { name: "Tile 2, x" })).toBeInTheDocument();

    // Remove the lone remaining tile via keyboard-style activation and verify focus moves to Next tile.
    await user.click(screen.getByRole("button", { name: "Shrink" }));
    const first = screen.getByRole("button", { name: "Tile 1, a" });
    await user.click(first);
    await user.click(first);
    expect(screen.getByRole("button", { name: "Next tile" })).toHaveFocus();
    expect(onPick).toHaveBeenLastCalledWith(null);
  });

  it("hides trailing append targets when full even if fixedSlots > max", () => {
    render(<SequenceHarness initial={["bear", "frog"]} max={2} fixedSlots={4} />);
    expect(screen.queryByRole("button", { name: "Next tile" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Empty square" })).not.toBeInTheDocument();
  });

  it("notifies onPick when uncontrolled blanks advance", async () => {
    const user = userEvent.setup();
    const onPick = vi.fn();
    const UncontrolledBlanks = () => {
      const [slots, setSlots] = React.useState<(string | null)[]>([null, null]);
      return (
        <TileStrip slots={slots} onPick={onPick} onChange={(next) => setSlots(next)}>
          <TileStripTrack<string> label="Blanks" renderItem={(x) => x} itemLabel={(x, i) => `Blank ${i + 1}, ${x}`} />
          <TileStripChoice value="cat">{({ onClick }) => <Button onClick={onClick}>cat</Button>}</TileStripChoice>
        </TileStrip>
      );
    };
    render(<UncontrolledBlanks />);
    await user.click(screen.getByRole("button", { name: "cat" }));
    expect(onPick).toHaveBeenCalledWith(1);
  });

  it("supports dropToRemove bin slot, inert, slotClassName, slotProps, wrapperProps, and disabled drag guard", async () => {
    const user = userEvent.setup();
    const BinHarness = ({
      initial = ["bear", "frog"],
      max = 3,
      fixedSlots,
      locked = false,
      inert = false,
    }: {
      initial?: string[];
      max?: number;
      fixedSlots?: number;
      locked?: boolean;
      inert?: boolean;
    }) => {
      const [items, setItems] = React.useState<string[]>(initial);
      const [picked, setPicked] = React.useState<number | null>(null);
      return (
        <TileStrip
          items={items}
          max={max}
          fixedSlots={fixedSlots}
          locked={locked}
          dropToRemove
          picked={picked}
          onPick={setPicked}
          ghostTestId="held-bin"
          onChange={(next, nextPicked) => {
            setItems(next);
            setPicked(nextPicked);
          }}
        >
          <TileStripTrack<string>
            label="Cards"
            inert={inert}
            slotClassName={(i) => `slot-${i}`}
            slotProps={(i) => ({ "data-teach": `square ${i}`, className: "from-props" })}
            renderItem={(x) => x}
            itemLabel={(x, i) => `Card ${i + 1}, ${x}`}
            nextLabel="Next card"
            binLabel="Take off"
            binClassName="size-12 p-0"
          />
          <div role="group" aria-label="Deck">
            {["bear", "frog", "duck", "cat"].map((w) => (
              <TileStripChoice
                key={w}
                value={w}
                disabled={w === "cat"}
                wrapperProps={{ "data-teach": w, className: "wrap-extra" }}
              >
                {({ disabled, onClick }) => (
                  <Button disabled={disabled} onClick={onClick}>
                    {w}
                  </Button>
                )}
              </TileStripChoice>
            ))}
          </div>
        </TileStrip>
      );
    };

    const { rerender } = render(<BinHarness initial={[]} max={2} />);
    expect(screen.queryByRole("button", { name: "Take off" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next card" })).toBeInTheDocument();
    const list = screen.getByRole("list", { name: "Cards" });
    expect(list.children[0]).toHaveAttribute("data-teach", "square 0");
    expect(list.children[0]).toHaveClass("slot-0", "from-props");
    expect(document.querySelector('[data-teach="duck"]')).toHaveClass("wrap-extra");

    // Explicitly disabled choice cannot start a drag (no ghost).
    fireEvent.pointerDown(within(screen.getByRole("group", { name: "Deck" })).getByRole("button", { name: "cat" }), {
      button: 0,
      isPrimary: true,
      pointerId: 1,
      clientX: 500,
      clientY: 500,
    });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 20, clientY: 20 });
    expect(screen.queryByTestId("held-bin")).not.toBeInTheDocument();
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 20, clientY: 20 });

    // Add 1 item -> trailing slot becomes plain Take off button (no aria-pressed).
    await user.click(screen.getByRole("button", { name: "bear" }));
    const bin = screen.getByRole("button", { name: "Take off" });
    expect(bin).not.toHaveAttribute("aria-pressed");

    // Selecting a tile while not full flips trailing slot back to Next card.
    await user.click(screen.getByRole("button", { name: "Card 1, bear" }));
    expect(screen.getByRole("button", { name: "Next card" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next card" }));
    expect(screen.getByRole("button", { name: "Take off" })).toBeInTheDocument();

    // Fill to max=2 with distinct items -> bin-only trailing slot remains, and enabled choice can still drag to replace.
    await user.click(screen.getByRole("button", { name: "frog" }));
    expect(screen.getByRole("button", { name: "Take off" })).toBeInTheDocument();
    expect(within(screen.getByRole("group", { name: "Deck" })).getByRole("button", { name: "duck" })).toBeDisabled();

    const place = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
      this: HTMLElement,
    ) {
      const at = this.tagName === "LI" ? [...this.parentElement!.children].indexOf(this) : 0;
      return new DOMRect(at * 70, 0, 60, 60);
    });
    // Drag choice onto bin slot while full -> blocked (no append).
    drag(
      within(screen.getByRole("group", { name: "Deck" })).getByRole("button", { name: "duck" }),
      150,
      30,
      "held-bin",
    );
    expect(screen.getAllByRole("button", { name: /^Card / }).map((b) => b.getAttribute("aria-label"))).toEqual([
      "Card 1, bear",
      "Card 2, frog",
    ]);
    await settle();

    // Drag first placed tile onto bin slot (to === items.length) -> removes the dragged tile ("bear"), not the last.
    drag(screen.getByRole("button", { name: "Card 1, bear" }), 150, 30, "held-bin");
    expect(screen.getAllByRole("button", { name: /^Card / }).map((b) => b.getAttribute("aria-label"))).toEqual([
      "Card 1, frog",
    ]);
    await settle();

    // Drag choice onto bin slot while not full -> appends that exact choice value.
    drag(within(screen.getByRole("group", { name: "Deck" })).getByRole("button", { name: "duck" }), 80, 30, "held-bin");
    expect(screen.getAllByRole("button", { name: /^Card / }).map((b) => b.getAttribute("aria-label"))).toEqual([
      "Card 1, frog",
      "Card 2, duck",
    ]);
    place.mockRestore();

    // Click Take off removes last item ("duck").
    await user.click(screen.getByRole("button", { name: "Take off" }));
    expect(screen.getAllByRole("button", { name: /^Card / }).map((b) => b.getAttribute("aria-label"))).toEqual([
      "Card 1, frog",
    ]);

    // Dragging the lone focused tile onto the bin restores focus to Next card.
    const lone = screen.getByRole("button", { name: "Card 1, frog" });
    lone.focus();
    const placeLone = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
      this: HTMLElement,
    ) {
      const at = this.tagName === "LI" ? [...this.parentElement!.children].indexOf(this) : 0;
      return new DOMRect(at * 70, 0, 60, 60);
    });
    drag(lone, 80, 30, "held-bin");
    expect(screen.queryAllByRole("button", { name: /^Card / })).toHaveLength(0);
    expect(screen.getByRole("button", { name: "Next card" })).toHaveFocus();
    placeLone.mockRestore();
    await settle();

    // inert propagates onto <ol>, and locked hides bin.
    rerender(<BinHarness initial={["bear", "frog"]} max={2} inert />);
    expect(screen.getByRole("list", { name: "Cards" })).toHaveAttribute("inert");
    rerender(<BinHarness initial={["bear", "frog"]} max={2} locked />);
    expect(screen.queryByRole("button", { name: "Take off" })).not.toBeInTheDocument();
  });

  it("reorders instead of removing when dropping on the trailing Next slot while a tile is selected", async () => {
    const user = userEvent.setup();
    const Harness = () => {
      const [items, setItems] = React.useState(["bear", "frog"]);
      const [picked, setPicked] = React.useState<number | null>(null);
      return (
        <TileStrip
          items={items}
          max={3}
          dropToRemove
          picked={picked}
          onPick={setPicked}
          ghostTestId="held-reorder"
          onChange={(next, nextPicked) => {
            setItems(next);
            setPicked(nextPicked);
          }}
        >
          <TileStripTrack<string>
            label="Cards"
            nextLabel="Next card"
            binLabel="Take off"
            renderItem={(x) => x}
            itemLabel={(x, i) => `Card ${i + 1}, ${x}`}
          />
        </TileStrip>
      );
    };
    render(<Harness />);
    // Select first tile so the trailing slot displays Next card instead of Take off.
    await user.click(screen.getByRole("button", { name: "Card 1, bear" }));
    expect(screen.getByRole("button", { name: "Next card" })).toBeInTheDocument();
    const place = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
      this: HTMLElement,
    ) {
      const at = this.tagName === "LI" ? [...this.parentElement!.children].indexOf(this) : 0;
      return new DOMRect(at * 70, 0, 60, 60);
    });
    drag(screen.getByRole("button", { name: "Card 1, bear" }), 150, 30, "held-reorder");
    place.mockRestore();
    expect(screen.getAllByRole("button", { name: /^Card / }).map((b) => b.getAttribute("aria-label"))).toEqual([
      "Card 1, frog",
      "Card 2, bear",
    ]);
  });

  it("rejects drops onto inert sequence and blanks tracks", async () => {
    const seqChange = vi.fn();
    const blanksChange = vi.fn();
    const place = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
      this: HTMLElement,
    ) {
      const at = this.tagName === "LI" ? [...this.parentElement!.children].indexOf(this) : 0;
      return new DOMRect(at * 70, 0, 60, 60);
    });
    try {
      const seq = render(
        <TileStrip items={["bear"]} max={3} dropToRemove ghostTestId="held-seq" onChange={seqChange}>
          <TileStripTrack<string> label="Seq" inert renderItem={(x) => x} itemLabel={(x, i) => `Card ${i + 1}, ${x}`} />
          <TileStripChoice value="duck">{({ onClick }) => <button onClick={onClick}>duck</button>}</TileStripChoice>
        </TileStrip>,
      );
      drag(screen.getByRole("button", { name: "duck" }), 20, 30, "held-seq");
      drag(screen.getByRole("button", { name: "duck" }), 80, 30, "held-seq");
      expect(seqChange).not.toHaveBeenCalled();
      seq.unmount();
      await settle();

      render(
        <TileStrip slots={["cat", null]} ghostTestId="held-blanks" onChange={blanksChange}>
          <TileStripTrack<string>
            label="Blanks"
            inert
            renderItem={(x) => x}
            itemLabel={(x, i) => `Blank ${i + 1}, ${x}`}
          />
          <TileStripChoice value="frog">{({ onClick }) => <button onClick={onClick}>frog</button>}</TileStripChoice>
        </TileStrip>,
      );
      drag(screen.getByRole("button", { name: "frog" }), 20, 30, "held-blanks");
      drag(screen.getByRole("button", { name: "frog" }), 80, 30, "held-blanks");
      expect(blanksChange).not.toHaveBeenCalled();
    } finally {
      place.mockRestore();
    }
  });

  it("forwards inert, slotClassName, and slotProps in blanks mode", () => {
    render(
      <TileStrip slots={["cat", null]} onChange={() => undefined}>
        <TileStripTrack<string>
          label="Blanks"
          inert
          slotClassName={(i) => `b-${i}`}
          slotProps={(i) => ({ "data-teach": `blank ${i}` })}
          renderItem={(x) => x}
          itemLabel={(x, i) => `Blank ${i + 1}, ${x}`}
        />
      </TileStrip>,
    );
    const list = screen.getByRole("list", { name: "Blanks" });
    expect(list).toHaveAttribute("inert");
    expect(list.children[0]).toHaveAttribute("data-teach", "blank 0");
    expect(list.children[0]).toHaveClass("b-0");
    expect(list.children[1]).toHaveAttribute("data-teach", "blank 1");
    expect(list.children[1]).toHaveClass("b-1");
  });
});
