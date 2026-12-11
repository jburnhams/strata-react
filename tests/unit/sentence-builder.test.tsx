import { describe, expect, it, vi } from "vite-plus/test";
import * as React from "react";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CAPITAL_KEY, SentenceBuilder, STOP_KEY, orderOf } from "../../src";
import { renderWithStrata } from "../../src/testing";

// Word tiles put in order (issue #529): PlaceBoard's `tile="word"` with a sentence's own parts.

const tiles = [
  { key: "w2", text: "ran" },
  { key: "w1", text: "duck" },
  { key: "w0", text: "the" },
];
const marks = { held: "Picked up", right: "Right", wrong: "Not yet" };

function Round({
  onSayWord,
  onCheck,
  extras = {},
}: {
  onSayWord?: (text: string) => void;
  onCheck?: (order: (string | null)[]) => void;
  extras?: { capital?: boolean; stop?: boolean };
}) {
  const [placement, setPlacement] = React.useState<Record<string, string | undefined>>({});
  const count = tiles.length + (extras.capital ? 1 : 0) + (extras.stop ? 1 : 0);
  return (
    <SentenceBuilder
      label="Build the sentence"
      tiles={tiles}
      {...extras}
      placement={placement}
      onMove={(tile, slot) => setPlacement((p) => ({ ...p, [tile]: slot ?? undefined }))}
      onSayWord={onSayWord && ((t) => onSayWord(t.say ?? t.text))}
      check={{ label: "Check", onCheck: () => onCheck?.(orderOf(placement, count)) }}
      marks={marks}
    />
  );
}

describe("SentenceBuilder", () => {
  it("draws each word as a tile as wide as its word, not a square", () => {
    renderWithStrata(<Round />);
    const tile = screen.getByRole("button", { name: "duck" });
    expect(tile).not.toHaveClass("aspect-square");
    expect(tile.querySelector("[data-word]")).toHaveTextContent("duck");
  });

  it("says a word when it is picked up, and gives the order of the slots to the app", async () => {
    const user = userEvent.setup();
    const said: string[] = [];
    const onCheck = vi.fn();
    renderWithStrata(<Round onSayWord={(w) => said.push(w)} onCheck={onCheck} />);
    for (const [word, slot] of [
      ["the", 1],
      ["duck", 2],
      ["ran", 3],
    ] as const) {
      await user.click(screen.getByRole("button", { name: word }));
      await user.click(screen.getByRole("button", { name: `Put ${word} in word ${slot}` }));
    }
    expect(said).toEqual(["the", "duck", "ran"]);
    await user.click(screen.getByRole("button", { name: "Check" }));
    expect(onCheck).toHaveBeenCalledWith(["w0", "w1", "w2"]);
  });

  it("greys the Check out until every tile is placed", async () => {
    const user = userEvent.setup();
    renderWithStrata(<Round />);
    expect(screen.getByRole("button", { name: "Check" })).toBeDisabled();
    for (const [word, slot] of [
      ["the", 1],
      ["duck", 2],
      ["ran", 3],
    ] as const) {
      await user.click(screen.getByRole("button", { name: word }));
      await user.click(screen.getByRole("button", { name: `Put ${word} in word ${slot}` }));
    }
    expect(screen.getByRole("button", { name: "Check" })).toBeEnabled();
  });

  it("adds a capital letter and a full stop as tiles of their own, named in words", async () => {
    const user = userEvent.setup();
    const said: string[] = [];
    renderWithStrata(<Round extras={{ capital: true, stop: true }} onSayWord={(w) => said.push(w)} />);
    expect(screen.getByRole("button", { name: "capital letter" })).toHaveTextContent("Aa");
    await user.click(screen.getByRole("button", { name: "full stop" }));
    expect(said).toEqual(["full stop"]);
  });

  it("reports the reserved keys of the capital and the stop in the order, in the slots they were put in", async () => {
    const user = userEvent.setup();
    const onCheck = vi.fn();
    renderWithStrata(<Round extras={{ capital: true, stop: true }} onCheck={onCheck} />);
    for (const [name, slot] of [
      ["capital letter", 1],
      ["the", 2],
      ["duck", 3],
      ["ran", 4],
      ["full stop", 5],
    ] as const) {
      await user.click(screen.getByRole("button", { name }));
      await user.click(screen.getByRole("button", { name: `Put ${name} in word ${slot}` }));
    }
    await user.click(screen.getByRole("button", { name: "Check" }));
    expect(onCheck).toHaveBeenCalledWith([CAPITAL_KEY, "w0", "w1", "w2", STOP_KEY]);
    expect([CAPITAL_KEY, STOP_KEY]).toEqual(["capital", "stop"]);
  });

  it("gives a button to hear the whole sentence again when it has onSay", async () => {
    const onSay = vi.fn();
    renderWithStrata(
      <SentenceBuilder label="Build" tiles={tiles} placement={{}} onMove={() => {}} onSay={onSay} marks={marks} />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Hear the sentence" }));
    expect(onSay).toHaveBeenCalled();
  });
});

describe("orderOf", () => {
  it("lists the keys by slot, null for an empty one, and ignores places that are not slots", () => {
    expect(orderOf({ a: "slot-2", b: "slot-0", c: "elsewhere", d: undefined }, 3)).toEqual(["b", null, "a"]);
  });
});
