import { fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { ExerciseBoard, MEP_BOARD_KINDS, type ExerciseStimulus } from "../../src";
import { withoutToken, withToken } from "../../src/components/times-composer";
import { renderWithStrata } from "../../src/testing";
import rounds from "../../stories/fixtures/list-rounds.json";

// Rounds built by strata-python (stimulus and the generator's own right answer): each board, worked through its
// controls, must report what the server's `check` reads.
type Name = keyof typeof rounds;
const stimulus = (name: Name) => rounds[name].stimulus as unknown as ExerciseStimulus;
const answer = (name: Name) => (rounds[name] as { answer?: unknown }).answer as Record<string, unknown>;
const tap = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const type = (name: string, text: string) =>
  fireEvent.change(screen.getByRole("textbox", { name }), { target: { value: text } });

function board(name: Name) {
  const onChange = vi.fn();
  const onSubmit = vi.fn();
  const view = renderWithStrata(<ExerciseBoard stimulus={stimulus(name)} onChange={onChange} onSubmit={onSubmit} />);
  const sent = () => {
    tap("Check");
    return onSubmit.mock.calls.at(-1)![0] as Record<string, never>;
  };
  return { ...view, onChange, onSubmit, sent };
}

describe("list boards are registered", () => {
  it("has a board for every kind", () => {
    for (const name of Object.keys(rounds) as Name[]) expect(MEP_BOARD_KINDS).toContain(stimulus(name).kind);
  });
});

describe("chance lists", () => {
  it("records tally marks as pen-canvas events, totals and the chosen row", () => {
    const { sent } = board("tally");
    tap("100 to 110 cm: add one mark");
    tap("100 to 110 cm: add one mark");
    type("Total for 100 to 110 cm", "2");
    tap("Which group has the most? 110 to 120 cm");
    const r = sent() as unknown as {
      tally: Record<string, { events: { kind: string }[]; total: number }>;
      questions: object;
    };
    expect(r.tally.r0!.total).toBe(2);
    expect(r.tally.r0!.events.map((e) => e.kind)).toEqual(["tally", "tally"]);
    expect(r.questions).toEqual({ a: "r1" });
  });

  it("will not throw again until the last throw is written, then reports cells and totals", () => {
    const { sent } = board("coin");
    const results = (rounds.coin.stimulus as { results: { row: string }[] }).results;
    const throwing = () => screen.getByRole("button", { name: "Throw" });
    results.forEach((r, i) => {
      fireEvent.click(throwing());
      if (i < results.length - 1) expect(throwing()).toHaveProperty("disabled", true);
      tap(`Throw ${i + 1}, ${r.row === "H" ? "Heads" : "Tails"}`);
    });
    type("Total for Heads", "4");
    type("Total for Tails", "2");
    expect(sent()).toEqual(answer("coin"));
  });

  it("cuts stairs into blocks and writes their sizes", () => {
    const { sent } = board("sequence");
    tap("Line 1: cut after 1");
    type("Line 1, size of block 1", "1");
    type("Line 1, size of block 2", "2");
    type("Line 2, size of block 1", "3");
    expect(sent()).toEqual({
      ways: [
        { blocks: [1, 2], sizes: [1, 2] },
        { blocks: [3], sizes: [3] },
      ],
    });
  });

  it("stamps orders", () => {
    const { sent } = board("order");
    for (const t of ["circle", "square", "circle", "square"]) tap(`Stamp a ${t}`);
    expect(sent()).toEqual({ ways: ["CSCS"] });
  });

  it("keeps blank column lines so line numbers match", () => {
    const { sent } = board("columns");
    type("Column 2, entry 4, second number", "3");
    const r = sent() as unknown as { ways: number[][] };
    expect(r.ways.at(-1)).toEqual([2, 3]);
    expect(r.ways.slice(0, -1).every((w) => w.length === 0)).toBe(true);
  });

  it("writes dice pairs", () => {
    const { sent } = board("pairs");
    type("Line 1, die 1", "2");
    type("Line 1, die 2", "1");
    expect(sent()).toEqual({ ways: [[2, 1]] });
  });
});

describe("own sort", () => {
  it("sorts by tapping a card then a box, twice", () => {
    const { sent } = board("sort_numbers");
    const [first, second] = (answer("sort_numbers") as { sorts: string[][][] }).sorts;
    const put = (boxes: string[][]) =>
      boxes.forEach((ids, b) =>
        ids.forEach((id) => {
          tap(`Card ${id.slice(1)}`);
          tap(`Put in box ${b + 1}`);
        }),
      );
    put(first!);
    tap("Keep this way, then sort again");
    put(second!);
    const r = sent() as unknown as { sorts: string[][][] };
    const norm = (sort: string[][]) => sort.map((b) => [...b].sort()).sort();
    expect(r.sorts.map(norm)).toEqual([first!, second!].map(norm));
  });
});

describe("heard count", () => {
  class Node {
    frequency = { value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() };
    gain = { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() };
    Q = { value: 0 };
    onended: (() => void) | null = null;
    connect = (next: Node) => next;
    // A source sounds, then says it has ended.
    start = () => setTimeout(() => this.onended?.(), 500);
    stop = vi.fn();
  }
  class Audio {
    state = "running";
    currentTime = 0;
    sampleRate = 100;
    destination = new Node();
    createOscillator = () => new Node();
    createGain = () => new Node();
    createBiquadFilter = () => new Node();
    createBufferSource = () => new Node();
    createBuffer = (_: number, n: number) => ({ getChannelData: () => new Float32Array(n) });
  }
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("says so when there is no sound, and tells the app to skip", () => {
    const skip = vi.fn();
    renderWithStrata(<ExerciseBoard stimulus={stimulus("heard")} onUnavailable={skip} />);
    tap("Play");
    expect(skip).toHaveBeenCalledOnce();
    expect(screen.getByText(/Sound is not available/)).toBeTruthy();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("opens the box after one whole play", async () => {
    // A browser edge jsdom does not have.
    vi.stubGlobal("AudioContext", Audio);
    const { act } = await import("@testing-library/react");
    const { sent } = board("heard");
    const box = () => screen.getByRole("textbox", { name: "Your number" });
    expect(box()).toHaveProperty("disabled", true);
    tap("Play");
    act(() => void vi.advanceTimersByTime(3000));
    expect(box()).toHaveProperty("disabled", false);
    type("Your number", "9");
    expect(sent()).toEqual(answer("heard"));
  });
});

describe("mark and correct", () => {
  it("crosses a statement and puts it right", () => {
    const { sent } = board("mark");
    tap("Cross 26 cl + 28 cl > 62 cl");
    tap("Statement 1: equals");
    type("Statement 1: new number", "54");
    tap("Tick 73 m − 24 m = 49 m");
    tap("Cross 64 kg − 37 kg < 18 kg");
    tap("Statement 3: equals");
    type("Statement 3: new number", "27");
    expect(sent()).toEqual(answer("mark"));
  });
});

describe("basket", () => {
  it("puts things in a box and writes the addition", () => {
    const { sent } = board("basket");
    tap("apple, 20p");
    tap("Put it in box 1");
    tap("bun, 70p");
    tap("Put it in box 1");
    type("Box 1, number 1, pence", "20");
    type("Box 1, number 2, pence", "70");
    type("Box 1, total, pence", "90");
    expect(sent()).toEqual({
      b1: { items: ["apple", "bun"], terms: [{ pence: 20 }, { pence: 70 }], total: { pence: 90 } },
    });
  });
});

describe("number crossword", () => {
  it("reports a digit a square", () => {
    const { sent } = board("crossword");
    [6, 9, 3, 9].forEach((d, i) => type(`Square ${i + 1}, row ${i < 2 ? 1 : 2}, column ${(i % 2) + 1}`, String(d)));
    expect(sent()).toEqual(answer("crossword"));
  });
});

describe("round route", () => {
  it("takes only joined places and reports the walk and its length", () => {
    const { sent } = board("route");
    const walk = screen.getByRole("region", { name: "Walk a" });
    const go = (place: string) =>
      fireEvent.click([...walk.querySelectorAll("button")].find((b) => b.getAttribute("aria-label") === place)!);
    go("Start");
    go("Lions");
    expect(screen.getByText("There is no path from Start to Lions.")).toBeTruthy();
    for (const p of ["Rhinos", "Lions", "Giraffes", "Elephants", "Monkeys", "Start"]) go(p);
    type("Walk a: length in metres", "96");
    expect(sent()).toEqual({ a: (answer("route") as { a: object }).a });
  });
});

describe("product puzzles", () => {
  it("fills a pyramid", () => {
    const { sent } = board("pyramid");
    const values = (answer("pyramid") as { values: Record<string, number> }).values;
    const boxes = screen.getAllByRole("textbox");
    Object.values(values).forEach((v, i) => fireEvent.change(boxes[i]!, { target: { value: String(v) } }));
    expect(sent()).toEqual({ values });
  });

  it("finds several numbers", () => {
    const { sent } = board("several");
    for (const [i, v] of [0, 1, 2].entries()) type(`Number ${i + 1}`, String(v));
    expect(sent()).toEqual(answer("several"));
  });

  it("places a shape by colouring its squares and writes its numbers", () => {
    const { sent } = board("shapes");
    tap("Row 2, column 2: 6");
    tap("Row 2, column 3: 4");
    type("Shape 1, number 1", "6");
    type("Shape 1, number 2", "4");
    expect(sent()).toEqual({ placements: { across: { at: [1, 1], numbers: [6, 4] } } });
  });

  it("says no route", () => {
    const { sent } = board("lattice");
    tap("No route");
    expect(sent()).toEqual({ no_route: true });
  });
});

describe("times composer", () => {
  it("runs digits into one number", () => {
    expect(withToken(["4"], "0")).toEqual(["40"]);
    expect(withToken(["4", "+"], "0")).toEqual(["4", "+", "0"]);
    expect(withoutToken(["40"])).toEqual(["4"]);
  });

  it("writes a free line", () => {
    const { sent } = board("times_picture");
    for (const t of ["4", "times", "2", "equals", "8"]) tap(`Tile ${t}`);
    expect((sent() as unknown as { lines: string[][] }).lines[0]).toEqual(["4", "×", "2", "=", "8"]);
  });

  it("puts signs only in the gaps", () => {
    const { sent } = board("times_signs");
    tap("Sentence 1, gap 1: empty");
    tap("Tile plus");
    tap("Sentence 1, gap 2: empty");
    tap("Tile plus");
    expect((sent() as unknown as { lines: string[][] }).lines[0]).toEqual(["40", "+", "4", "+", "5", "=", "49"]);
  });

  it("reports the learner's own columns", () => {
    const { sent } = board("times_table");
    type("Column 1, g", "8");
    type("Column 1, n", "3");
    type("Column 1, s", "0");
    expect(sent()).toEqual({ columns: [{ g: 8, n: 3, s: 0 }] });
  });
});

describe("ring groups", () => {
  it("draws the printed loop and coin, locked, and stamps a coin beside a drawn line", () => {
    const stim = stimulus("exchange");
    const { container } = renderWithStrata(
      <ExerciseBoard
        stimulus={stim}
        defaultValue={{
          kind: "canvas",
          version: 1,
          submittedAt: 0,
          events: [
            {
              seq: 1,
              t: 0,
              type: "stroke",
              pointer: "mouse",
              ink: "black",
              points: [
                [100, 100, 0, 0.5],
                [200, 200, 8, 0.5],
              ],
            },
          ],
        }}
      />,
    );
    expect(container.querySelectorAll("[data-given-loop]")).toHaveLength(1);
    expect(container.querySelector("[data-given-loop] [data-kind='2p']")).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "2p coin" }));
    fireEvent.click(screen.getByRole("button", { name: "Put a 2p beside line 1" }), { detail: 0 });
    expect(container.querySelectorAll("svg [data-kind='2p']")).toHaveLength(2);
  });
});
