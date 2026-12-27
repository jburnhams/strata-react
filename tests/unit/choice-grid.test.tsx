import { describe, expect, it, vi } from "vite-plus/test";
import * as React from "react";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ChoiceGrid, ChoiceGridSkeleton, cn, type ChoiceState } from "../../src";
import { renderWithStrata } from "../../src/testing";

// A grid of picture tiles for answering one question with a tap (Flashtap's rounds).

type Animal = { id: string; picture: string; word: string };
const animals: Animal[] = [
  { id: "pig", picture: "🐖", word: "pig" },
  { id: "cow", picture: "🐄", word: "cow" },
  { id: "duck", picture: "🦆", word: "duck" },
  { id: "lion", picture: "🦁", word: "lion" },
];
const marks = { wrong: "Not this one", right: "Right", answer: "This one" };

// The app's side of a round: it knows the answer and keeps each tile's state.
function Round({
  answer = "cow",
  tries,
  onChoose = () => {},
  beckon,
  stretch,
}: {
  answer?: string;
  tries?: number;
  onChoose?: (a: Animal) => void;
  beckon?: boolean;
  stretch?: boolean;
}) {
  const [tapped, setTapped] = React.useState<string[]>([]);
  const missed = tries !== undefined && !tapped.includes(answer) && tapped.length >= tries;
  const state = (a: Animal): ChoiceState =>
    tapped.includes(a.id) ? (a.id === answer ? "right" : "wrong") : missed && a.id === answer ? "answer" : "open";
  return (
    <ChoiceGrid
      label="Find the cow"
      items={animals}
      itemKey={(a) => a.id}
      itemLabel={(a) => a.word}
      renderPicture={(a) => a.picture}
      state={state}
      marks={marks}
      onChoose={(a) => {
        onChoose(a);
        setTapped((t) => [...t, a.id]);
      }}
      beckon={beckon}
      beckonMs={100}
      stretch={stretch}
    />
  );
}

const grid = () => screen.getByRole("grid", { name: "Find the cow" });
const tile = (name: string) => within(grid()).getByRole("row", { name });

describe("ChoiceGrid", () => {
  it("is a named grid of tiles named by what they show, with no word drawn on an open tile", () => {
    renderWithStrata(<Round />);
    expect(within(grid()).getAllByRole("row")).toHaveLength(4);
    expect(tile("cow")).toHaveTextContent("🐄");
    expect(tile("cow")).not.toHaveTextContent("cow");
    expect(within(grid()).queryByRole("checkbox")).toBeNull();
  });

  it("marks a wrong tap with its word, and that tile cannot be pressed again", async () => {
    const user = userEvent.setup();
    const onChoose = vi.fn();
    renderWithStrata(<Round onChoose={onChoose} />);
    await user.click(tile("pig"));
    const pig = tile("pig, not this one");
    expect(pig).toHaveTextContent("Not this one");
    expect(pig).toHaveAttribute("aria-disabled", "true");
    await user.click(pig);
    expect(onChoose).toHaveBeenCalledTimes(1);
    expect(tile("cow")).not.toHaveAttribute("aria-disabled");
  });

  it("closes every tile once the right one is tapped", async () => {
    const user = userEvent.setup();
    const onChoose = vi.fn();
    renderWithStrata(<Round onChoose={onChoose} />);
    await user.click(tile("cow"));
    expect(tile("cow, right")).toHaveTextContent("Right");
    for (const row of within(grid()).getAllByRole("row")) expect(row).toHaveAttribute("aria-disabled", "true");
    await user.click(tile("duck"));
    expect(onChoose).toHaveBeenCalledTimes(1);
  });

  it("shows the answer when the app says the tries ran out, and closes the rest", async () => {
    const user = userEvent.setup();
    renderWithStrata(<Round tries={1} />);
    await user.click(tile("lion"));
    expect(tile("cow, this one")).toHaveTextContent("This one");
    expect(tile("duck")).toHaveAttribute("aria-disabled", "true");
  });

  it("answers from the keyboard: arrows move across, Enter taps", async () => {
    const user = userEvent.setup();
    const onChoose = vi.fn();
    renderWithStrata(<Round onChoose={onChoose} />);
    await user.tab();
    expect(tile("pig")).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(tile("cow")).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onChoose).toHaveBeenCalledWith(animals[1]);
  });

  it("skips answered tiles when moving by keyboard", async () => {
    const user = userEvent.setup();
    renderWithStrata(<Round />);
    await user.click(tile("cow"));
    // cow is right: everything is closed, so nothing in the grid takes focus.
    await user.tab();
    expect(grid().contains(document.activeElement)).toBe(false);
  });

  it("has a skeleton of the same tiles, hidden from assistive technology", () => {
    const { container } = renderWithStrata(<ChoiceGridSkeleton count={6} size="lg" />);
    const skeleton = container.querySelector("[aria-hidden]")!;
    expect(skeleton.children).toHaveLength(6);
    expect((skeleton as HTMLElement).style.gridTemplateColumns).toContain("160px");
  });

  it("teaches cn that type-picture is a type step", () => {
    expect(cn("type-body", "type-picture")).toBe("type-picture");
  });

  it("draws a picked tile neutrally with its word and closes the grid, for a choice with no answer key (#306)", async () => {
    const user = userEvent.setup();
    const onChoose = vi.fn();
    function Pick() {
      const [picked, setPicked] = React.useState<string | null>(null);
      return (
        <ChoiceGrid
          label="Which one next?"
          items={animals.slice(0, 2)}
          itemKey={(a) => a.id}
          itemLabel={(a) => a.word}
          renderPicture={(a) => a.picture}
          state={(a) => (picked === a.id ? "picked" : "open")}
          marks={{ picked: "Picked" }}
          onChoose={(a) => {
            onChoose(a);
            setPicked(a.id);
          }}
        />
      );
    }
    renderWithStrata(<Pick />);
    const g = screen.getByRole("grid", { name: "Which one next?" });
    await user.click(within(g).getByRole("row", { name: "pig" }));
    const pig = within(g).getByRole("row", { name: "pig, picked" });
    expect(pig).toHaveTextContent("Picked");
    expect(pig).toHaveAttribute("data-choice", "picked");
    expect(pig.className).not.toMatch(/success/);
    // A second tap cannot land while the app's request runs.
    expect(within(g).getByRole("row", { name: "cow" }).getAttribute("aria-disabled")).toBe("true");
    expect(onChoose).toHaveBeenCalledTimes(1);
  });

  it("stretches its tiles to share the row only when asked", () => {
    const { unmount } = renderWithStrata(<Round />);
    expect(grid().style.gridTemplateColumns).toContain("auto-fill");
    unmount();
    renderWithStrata(<Round stretch />);
    expect(grid().style.gridTemplateColumns).toContain("auto-fit");
    renderWithStrata(<ChoiceGridSkeleton stretch />);
    expect(document.querySelector("[aria-hidden] > span")?.parentElement?.style.gridTemplateColumns).toContain(
      "auto-fit",
    );
  });

  it("beckons with one open tile at a time, never the same twice running, and never a tried one", async () => {
    const lit = () =>
      within(grid())
        .queryAllByRole("row")
        .filter((r) => r.hasAttribute("data-beckon"));
    const user = userEvent.setup();
    renderWithStrata(<Round beckon />);
    expect(lit()).toHaveLength(0); // the first pulse waits a beat
    await user.click(tile("duck"));
    const seen: string[] = [];
    for (let i = 0; i < 12; i++) {
      await vi.waitFor(() => {
        expect(lit()).toHaveLength(1);
        expect(lit()[0]?.getAttribute("aria-label")).not.toBe(seen.at(-1));
      });
      seen.push(lit()[0]?.getAttribute("aria-label") ?? "");
      expect(lit()[0]?.className).toMatch(/\bbeckon(-again)?\b/);
    }
    expect(seen).not.toContain("duck, not this one");
    expect(new Set(seen).size).toBeGreaterThan(1);
    await user.click(tile("cow"));
    expect(lit()).toHaveLength(0); // closed: no more pulses
    await new Promise((r) => setTimeout(r, 250));
    expect(lit()).toHaveLength(0);
  });

  it("beckons the last open tile again and again, and not at all unless asked", async () => {
    const user = userEvent.setup();
    const { unmount } = renderWithStrata(<Round beckon />);
    for (const name of ["pig", "duck", "lion"]) await user.click(tile(name));
    // Lit beat after beat, it alternates the pulse's two names, so the animation runs again each time.
    const names = new Set<string>();
    for (let i = 0; i < 4; i++) {
      await vi.waitFor(() => expect(grid().querySelector("[data-beckon]")).toBe(tile("cow")));
      names.add(tile("cow").classList.contains("beckon-again") ? "beckon-again" : "beckon");
      await new Promise((r) => setTimeout(r, 110));
    }
    expect(names).toEqual(new Set(["beckon", "beckon-again"]));
    unmount();
    renderWithStrata(<Round />);
    await new Promise((r) => setTimeout(r, 250));
    expect(grid().querySelector("[data-beckon]")).toBeNull();
  });

  it("does not beckon at all under reduced motion, so no tile is lit, border or pulse", async () => {
    vi.stubGlobal("matchMedia", (q: string) => ({
      matches: q.includes("reduce"),
      addEventListener() {},
      removeEventListener() {},
    }));
    try {
      renderWithStrata(<Round beckon />);
      await new Promise((r) => setTimeout(r, 250));
      expect(grid().querySelector("[data-beckon]")).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("caps each picture at its tile, so a large picture step cannot push it out", () => {
    renderWithStrata(<Round />);
    expect((tile("cow").querySelector("span[aria-hidden]") as HTMLElement).style.fontSize).toContain("75cqi");
    expect(tile("cow")).toHaveClass("@container");
  });
});

describe("ChoiceGrid fitLine", () => {
  const sums = ["3 + 4 = 7", "3 + 4 = 8"];
  const grid = (fitLine?: boolean | { min?: number }) => (
    <ChoiceGrid
      label="Which is right?"
      items={sums}
      itemKey={(s) => s}
      itemLabel={(s) => s}
      renderPicture={(s) => s}
      state={() => "open"}
      marks={marks}
      onChoose={() => {}}
      fitLine={fitLine}
    />
  );

  it("keeps a number sentence on one line, scaled to its length, when asked", () => {
    const { container } = renderWithStrata(grid(true));
    const picture = container.querySelector<HTMLElement>("[data-choice] .type-picture");
    expect(picture?.style.whiteSpace).toBe("nowrap");
    expect(picture?.style.fontSize).toContain("16.7cqi");
  });

  it("takes the smallest size from `min`, and does nothing unless asked", () => {
    const small = renderWithStrata(grid({ min: 20 }));
    expect(small.container.querySelector<HTMLElement>("[data-choice] .type-picture")?.style.fontSize).toContain(
      "max(20px,",
    );
    small.unmount();
    const off = renderWithStrata(grid());
    expect(off.container.querySelector<HTMLElement>("[data-choice] .type-picture")?.style.whiteSpace).toBe("");
  });
});

// Issues #533 and #530: a done badge for a choice that can be made again (a story's cover), and a fixed row.
describe("ChoiceGrid badge and columns", () => {
  const covers = [
    { id: "duck", title: "The duck's bag" },
    { id: "bell", title: "The bell" },
    { id: "fox", title: "The fox" },
  ];
  const grid = (badge: (c: (typeof covers)[number]) => string | null, onChoose = () => {}) => (
    <ChoiceGrid
      label="Choose a story"
      items={covers}
      itemKey={(c) => c.id}
      itemLabel={(c) => c.title}
      renderPicture={() => "📖"}
      state={() => "open"}
      marks={{ picked: "Picked" }}
      onChoose={onChoose}
      badge={badge}
      columns={3}
    />
  );

  it("draws a tick and the word on a badged tile, says it in the name, and still lets the tile be chosen", async () => {
    const onChoose = vi.fn();
    const { container } = renderWithStrata(grid((c) => (c.id === "bell" ? "Heard" : null), onChoose));
    const tile = screen.getByRole("row", { name: "The bell, heard" });
    expect(within(tile).getByText("Heard")).toBeInTheDocument();
    expect(container.querySelectorAll("[data-badge]")).toHaveLength(1);
    expect(container.querySelector("[data-badge] svg")).not.toBeNull(); // the tick
    expect(screen.getByRole("row", { name: "The fox" })).toBeInTheDocument();
    await userEvent.click(tile);
    expect(onChoose).toHaveBeenCalledWith(covers[1]);
  });

  it("keeps the badge beside a closed state's word in the name", () => {
    renderWithStrata(
      <ChoiceGrid
        label="Choose a story"
        items={covers}
        itemKey={(c) => c.id}
        itemLabel={(c) => c.title}
        renderPicture={() => "📖"}
        state={(c) => (c.id === "bell" ? "picked" : "open")}
        marks={{ picked: "Picked" }}
        onChoose={() => {}}
        badge={() => "Heard"}
      />,
    );
    expect(screen.getByRole("row", { name: "The bell, heard, picked" })).toBeInTheDocument();
  });

  it("puts exactly `columns` tiles in a row, not as many as fit", () => {
    renderWithStrata(grid(() => null));
    expect(screen.getByRole("grid", { name: "Choose a story" }).style.gridTemplateColumns).toBe(
      "repeat(3, minmax(0px, 1fr))",
    );
  });

  it("refuses a column count that is not a whole number from 1, and the skeleton takes the same count", () => {
    for (const bad of [0, 1.5, Number.NaN])
      expect(() =>
        renderWithStrata(
          <ChoiceGrid
            label="x"
            items={covers}
            itemKey={(c) => c.id}
            itemLabel={(c) => c.title}
            renderPicture={() => "📖"}
            state={() => "open"}
            marks={{ picked: "Picked" }}
            onChoose={() => {}}
            columns={bad}
          />,
        ),
      ).toThrow(RangeError);
    const { container } = renderWithStrata(<ChoiceGridSkeleton count={3} columns={3} />);
    expect((container.firstChild as HTMLElement).style.gridTemplateColumns).toBe("repeat(3, minmax(0px, 1fr))");
  });
});

describe("ChoiceGrid fitText", () => {
  const answers = [
    { id: "a", text: "a shoebox" },
    { id: "b", text: "The glue held it" },
    { id: "c", text: "she put it in a pot on the red stove and shut the lid" },
    { id: "d", text: "because it was raining hard all day" },
  ];
  const render = (items = answers, fitText?: boolean | { min?: number }) =>
    renderWithStrata(
      <ChoiceGrid
        label="What was it?"
        items={items}
        itemKey={(a) => a.id}
        itemLabel={(a) => a.text}
        renderPicture={(a) => a.text}
        state={() => "open"}
        marks={{ wrong: "Not this one", right: "Right", answer: "This one" }}
        onChoose={() => {}}
        fitText={fitText}
      />,
    );
  const words = () => Array.from(document.querySelectorAll<HTMLElement>("[role=row] .type-picture"));
  const size = (el: HTMLElement) => el.style.fontSize;

  it("shows every answer whole, whatever its length, and never truncates one", () => {
    render(answers, true);
    expect(words().map((w) => w.textContent)).toEqual(answers.map((a) => a.text));
    for (const w of words()) expect(w.className).not.toMatch(/truncate/);
  });

  it("wraps and balances the text at spaces and never breaks a word", () => {
    render(answers, true);
    for (const w of words()) {
      expect(w.style.textWrap).toBe("balance");
      expect(w.style.overflowWrap).toBe("normal");
      expect(w.style.display).toBe("block");
    }
  });

  it("gives every tile of one question the size of the longest answer, between the minimum and the picture step", () => {
    render(answers, true);
    const sizes = new Set(words().map(size));
    expect(sizes.size).toBe(1);
    const only = [...sizes][0] ?? "";
    expect(only).toMatch(/^min\(clamp\(16px, calc\(100cqi \* 1\.3 \/ /);
    expect(only).toContain("var(--type-picture-size");
    const longest = Math.max(...answers.map((a) => a.text.length));
    expect(only).toContain(`/ ${Math.sqrt(longest).toFixed(3)})`);
    // the longest word ("shoebox", "afternoon") must fit across too, so it is never cut mid-word, even below the minimum size
    const word = Math.max(...answers.flatMap((a) => a.text.split(" ").map((w) => w.length)));
    expect(only).toContain(`calc(100cqi / ${(word * 0.6).toFixed(2)})`);
  });

  it("makes the size smaller as the longest answer grows, and honours a smaller minimum", () => {
    const { unmount } = render(
      [
        { id: "a", text: "a shoebox" },
        { id: "b", text: "a tin" },
      ],
      { min: 12 },
    );
    const short = size(words()[0]!);
    expect(short).toContain("clamp(12px");
    unmount();
    render(answers, { min: 12 });
    const long = size(words()[0]!);
    const root = (s: string) => Number(/\* 1\.3 \/ ([\d.]+)\)/.exec(s)?.[1]);
    expect(root(long)).toBeGreaterThan(root(short));
  });

  it("widens the smallest tile so a phone shows one column when two answers would not fit", () => {
    const { container } = render(answers, true);
    const template = (container.querySelector("[role=grid]") as HTMLElement).style.gridTemplateColumns;
    expect(template).toContain("minmax(min(160px, 100%), 1fr)");
  });

  it("makes the columns wide enough for the longest word at the minimum text size", () => {
    const { container } = render(
      [
        { id: "a", text: "a grandmother" },
        { id: "b", text: "a tin" },
      ],
      { min: 24 },
    );
    const template = (container.querySelector("[role=grid]") as HTMLElement).style.gridTemplateColumns;
    // 11 letters * 0.6 * 24px + 32px padding
    expect(template).toContain("minmax(min(191px, 100%), 1fr)");
  });

  it("leaves a picture that is not text, and a grid without it, as they were", () => {
    renderWithStrata(
      <ChoiceGrid
        label="Find the cat"
        items={[{ id: "cat" }]}
        itemKey={(a) => a.id}
        itemLabel={(a) => a.id}
        renderPicture={() => <img alt="" src="data:," />}
        state={() => "open"}
        marks={{ wrong: "Not this one", right: "Right", answer: "This one" }}
        onChoose={() => {}}
        fitText
      />,
    );
    expect(words()[0]!.style.textWrap).toBe("");
    document.body.innerHTML = "";
    render(answers);
    expect(words()[0]!.style.textWrap).toBe("");
  });
});

it("hears a tile without choosing it", async () => {
  const user = userEvent.setup();
  const heard = vi.fn();
  const chosen = vi.fn();
  renderWithStrata(
    <ChoiceGrid
      label="Pick"
      items={["cat", "dog"]}
      itemKey={(s) => s}
      itemLabel={(s) => s}
      renderPicture={(s) => s}
      state={() => "open"}
      marks={marks}
      onChoose={chosen}
      onHear={heard}
    />,
  );
  await user.click(screen.getByRole("button", { name: "Hear dog" }));
  expect(heard).toHaveBeenCalledWith("dog");
  expect(chosen).not.toHaveBeenCalled();
});

it("has no speaker without onHear, and no speaker on a closed tile", async () => {
  const user = userEvent.setup();
  const heard = vi.fn();
  const props = {
    label: "Pick",
    items: ["cat", "dog"],
    itemKey: (s: string) => s,
    itemLabel: (s: string) => s,
    renderPicture: (s: string) => s,
    marks,
    onChoose: () => {},
  };
  const { rerender } = renderWithStrata(<ChoiceGrid {...props} state={() => "open"} />);
  expect(screen.queryByRole("button", { name: /Hear/ })).toBeNull();
  rerender(<ChoiceGrid {...props} state={(s) => (s === "cat" ? "wrong" : "open")} onHear={heard} />);
  // A closed tile takes no presses, so it offers none.
  expect(screen.queryByRole("button", { name: "Hear cat" })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Hear dog" }));
  expect(heard.mock.calls).toEqual([["dog"]]);
});
