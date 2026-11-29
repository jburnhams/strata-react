import { describe, expect, it } from "vite-plus/test";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { ChoiceGrid, PlaceBoard, useReadAloud, type ReadAloud } from "../../src";
import { renderWithStrata } from "../../src/testing";

// Reading a grid's tiles aloud once, each lit while it is said, and hearing a tile on hover (Flashtap's day and
// month tiles, for a learner who cannot read them yet).

type Day = { id: string; name: string; n: number };
const days: Day[] = [
  { id: "mon", name: "Monday", n: 1 },
  { id: "tue", name: "Tuesday", n: 2 },
  { id: "wed", name: "Wednesday", n: 3 },
];
const marks = { wrong: "Not this one", right: "Right", answer: "This one" };

// The app's speech, by hand: each say is kept, and finishes when the test says so.
function voice() {
  const said: string[] = [];
  const pending: (() => void)[] = [];
  return {
    said,
    say: (key: string, done: () => void) => {
      said.push(key);
      pending.push(done);
      return true;
    },
    finish: () => act(() => pending.shift()?.()),
  };
}

function Grid({
  v,
  onReady,
  hovered,
}: {
  v: ReturnType<typeof voice>;
  onReady: (r: ReadAloud) => void;
  hovered?: string[];
}) {
  const read = useReadAloud({ keys: days.map((d) => d.id), say: v.say, gapMs: 0 });
  onReady(read);
  return (
    <ChoiceGrid
      label="What day is tomorrow?"
      items={days}
      itemKey={(d) => d.id}
      itemLabel={(d) => d.name}
      renderPicture={(d) => d.name}
      renderCaption={(d) => String(d.n)}
      state={() => "open"}
      marks={marks}
      onChoose={() => read.stop()}
      onHover={(d) => hovered?.push(d.name)}
      reading={read.reading}
    />
  );
}

const lit = () =>
  within(screen.getByRole("grid"))
    .getAllByRole("row")
    .filter((r) => r.hasAttribute("data-reading"))
    .map((r) => r.getAttribute("aria-label"));

describe("useReadAloud", () => {
  it("reads each tile in turn, lighting the one being said, then stops", async () => {
    const v = voice();
    let read!: ReadAloud;
    renderWithStrata(<Grid v={v} onReady={(r) => (read = r)} />);
    expect(lit()).toEqual([]);
    act(() => read.start());
    expect(v.said).toEqual(["mon"]);
    expect(lit()).toEqual(["Monday"]);
    v.finish();
    await waitFor(() => expect(lit()).toEqual(["Tuesday"]));
    v.finish();
    await waitFor(() => expect(lit()).toEqual(["Wednesday"]));
    v.finish();
    await waitFor(() => expect(lit()).toEqual([]));
    expect(v.said).toEqual(["mon", "tue", "wed"]);
  });

  it("reads once: a stop ends it, and a late done or a second start does nothing", async () => {
    const v = voice();
    let read!: ReadAloud;
    renderWithStrata(<Grid v={v} onReady={(r) => (read = r)} />);
    act(() => read.start());
    act(() => read.stop());
    expect(lit()).toEqual([]);
    v.finish(); // the cut-off Monday still says it is done
    act(() => read.start());
    await new Promise((r) => setTimeout(r, 10));
    expect(v.said).toEqual(["mon"]);
    expect(lit()).toEqual([]);
  });

  it("stops when a tile cannot be said", () => {
    let read!: ReadAloud;
    function Mute() {
      read = useReadAloud({ keys: ["a", "b"], say: () => false });
      return <span>{read.reading ?? "none"}</span>;
    }
    renderWithStrata(<Mute />);
    act(() => read.start());
    expect(screen.getByText("none")).toBeInTheDocument();
  });

  it("reads a new set of tiles again", async () => {
    const v = voice();
    let read!: ReadAloud;
    function Keys({ keys }: { keys: string[] }) {
      read = useReadAloud({ keys, say: v.say, gapMs: 0 });
      return null;
    }
    const { rerender } = renderWithStrata(<Keys keys={["a"]} />);
    act(() => read.start());
    v.finish();
    rerender(<Keys keys={["b"]} />);
    act(() => read.start());
    expect(v.said).toEqual(["a", "b"]);
  });
});

describe("ChoiceGrid captions and hover", () => {
  it("draws the caption under the picture, hidden from the tile's name", () => {
    renderWithStrata(<Grid v={voice()} onReady={() => {}} />);
    const monday = screen.getByRole("row", { name: "Monday" });
    expect(monday.querySelector("[data-caption]")).toHaveTextContent("1");
  });

  it("says a tile's word when a mouse comes over it, not a touch", () => {
    const hovered: string[] = [];
    renderWithStrata(<Grid v={voice()} onReady={() => {}} hovered={hovered} />);
    const tuesday = screen.getByRole("row", { name: "Tuesday" });
    fireEvent.pointerEnter(tuesday, { pointerType: "touch" });
    fireEvent.pointerEnter(tuesday, { pointerType: "mouse" });
    expect(hovered).toEqual(["Tuesday"]);
  });
});

describe("PlaceBoard captions, hover and reading", () => {
  it("captions each piece, says pieces and places on hover and lights the piece being read", () => {
    const heard: string[] = [];
    renderWithStrata(
      <PlaceBoard
        label="Put the days in order"
        pieces={days}
        pieceKey={(d) => d.id}
        pieceLabel={(d) => d.name}
        renderPiece={(d) => d.name}
        renderCaption={(d) => String(d.n)}
        places={["first", "second", "third"]}
        placeKey={(s) => s}
        placeLabel={(s) => s}
        placement={{}}
        onMove={() => {}}
        pileLabel="Days"
        marks={{ held: "Picked up", right: "Right", wrong: "Not yet" }}
        onHover={(d) => heard.push(d.name)}
        onHoverPlace={(s) => heard.push(s)}
        reading="tue"
      />,
    );
    const tuesday = screen.getByRole("button", { name: "Tuesday" });
    expect(tuesday.querySelector("[data-caption]")).toHaveTextContent("2");
    expect(tuesday.closest("[data-reading]")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Monday" }).closest("[data-reading]")).toBeNull();
    fireEvent.pointerEnter(tuesday.closest("[data-piece]")!, { pointerType: "mouse" });
    fireEvent.pointerEnter(screen.getByRole("button", { name: "second" }).closest("[data-place]")!, {
      pointerType: "pen",
    });
    fireEvent.pointerEnter(tuesday.closest("[data-piece]")!, { pointerType: "touch" });
    expect(heard).toEqual(["Tuesday", "second"]);
  });
});
