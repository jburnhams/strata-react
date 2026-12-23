import { describe, expect, it, vi } from "vite-plus/test";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  ANGLES_SHOWING,
  type BookAngle,
  BookScene,
  CLOSED_ANGLES,
  OPEN_ANGLES,
  bookPartKind,
  bookParts,
} from "../../src";
import { renderWithStrata } from "../../src/testing";

// A book whose parts are tappable by id.

const text = ["tep dib.", "sun"];

function expectInside(p: { id: string; shape: { kind: string; points?: readonly (readonly [number, number])[] } }) {
  expect(p.shape.kind).toBe("polygon");
  const pts = p.shape.points!;
  for (const [x, y] of pts) {
    expect(x, p.id).toBeGreaterThanOrEqual(0);
    expect(x, p.id).toBeLessThanOrEqual(1);
    expect(y, p.id).toBeGreaterThanOrEqual(0);
    expect(y, p.id).toBeLessThanOrEqual(1);
  }
  const area =
    Math.abs(
      pts.reduce((a, [x, y], i) => a + x * pts[(i + 1) % pts.length]![1] - pts[(i + 1) % pts.length]![0] * y, 0),
    ) / 2;
  expect(area, p.id).toBeGreaterThan(0.0005);
}

describe("bookParts", () => {
  it("lists the parts of a closed book that its angle shows", () => {
    expect(bookParts("closed").map((p) => p.id)).toEqual(["spine", "front"]);
    const ids = (a: BookAngle) => bookParts("closed", [], "word", a).map((p) => p.id);
    expect(ids("front")).toEqual(["front"]);
    expect(ids("back")).toEqual(["back"]);
    expect(ids("front-spine")).toEqual(["spine", "front"]);
    expect(ids("back-spine")).toEqual(["back", "spine"]);
  });
  it("shows each cover part at the angles named for it", () => {
    for (const [part, angles] of Object.entries(ANGLES_SHOWING))
      for (const angle of angles) expect(bookParts("closed", [], "word", angle).map((p) => p.id)).toContain(part);
  });
  it("refuses an angle of the other view", () => {
    expect(() => bookParts("closed", [], "word", "centre")).toThrow(/not an angle/);
    expect(() => bookParts("open", [], "word", "front")).toThrow(/not an angle/);
    expect(() => bookParts("open", [], "word", "center" as BookAngle)).toThrow(/not an angle/);
  });
  it("puts every part inside the picture, as a shape with area, at every angle", () => {
    for (const angle of CLOSED_ANGLES) for (const p of bookParts("closed", [], "word", angle)) expectInside(p);
    for (const angle of OPEN_ANGLES)
      for (const p of bookParts("open", ["tep dib.", "sun"], "letter", angle)) expectInside(p);
  });
  it("cuts the text into words, with the full stop its own part", () => {
    const ids = bookParts("open", text).map((p) => p.id);
    expect(ids).toEqual(["title", "picture", "word-1-1", "word-1-2", "stop-1", "word-2-1"]);
  });
  it("cuts the text into letters when asked", () => {
    const ids = bookParts("open", ["ab c"], "letter").map((p) => p.id);
    expect(ids).toEqual(["title", "picture", "letter-1-1-1", "letter-1-1-2", "letter-1-2-1"]);
  });
  it("names kinds and refuses what is not a part", () => {
    expect(bookPartKind("word-1-2")).toBe("word");
    expect(bookPartKind("stop-1")).toBe("stop");
    expect(() => bookPartKind("chapter")).toThrow(RangeError);
  });
  it("refuses a line that is too long or too many lines", () => {
    expect(() => bookParts("open", ["abcdefghijkl"])).toThrow(/longer than/);
    expect(() => bookParts("open", ["a", "b", "c", "d", "e", "f"])).toThrow(/lines/);
  });
  it("counts characters, not UTF-16 units, and allows a full stop only at the end", () => {
    expect(() => bookParts("open", ["😀".repeat(10)])).not.toThrow();
    expect(() => bookParts("open", ["😀".repeat(11)])).toThrow(/longer than/);
    expect(() => bookParts("open", ["ab.cd."])).toThrow(/full stop may only end/);
    expect(() => bookParts("open", ["ab.."])).toThrow(/full stop may only end/);
  });
});

describe("BookScene", () => {
  it("reports the part pressed", async () => {
    const onChoose = vi.fn();
    renderWithStrata(<BookScene label="Find the front" view="closed" angle="front" onChoose={onChoose} />);
    await userEvent.click(screen.getByRole("button", { name: "Front cover" }));
    expect(onChoose).toHaveBeenCalledWith("front");
  });
  it("reports a word of the open book", async () => {
    const onChoose = vi.fn();
    renderWithStrata(<BookScene label="Find a word" view="open" text={text} onChoose={onChoose} />);
    await userEvent.click(screen.getByRole("button", { name: "Word 2 on line 1" }));
    expect(onChoose).toHaveBeenCalledWith("word-1-2");
    expect(screen.getByRole("button", { name: "Full stop at the end of line 1" })).toBeInTheDocument();
  });
  it("lets a cover's drawing show through the pen, and keeps it strong over text", () => {
    const opacity = (view: "closed" | "open", highlight: string) => {
      const { container, unmount } = renderWithStrata(
        <BookScene
          label="Which"
          view={view}
          text={view === "open" ? text : []}
          highlight={highlight}
          onChoose={() => {}}
        />,
      );
      const out = container.querySelector<SVGPolygonElement>("[data-highlight] polygon")!.style.opacity;
      unmount();
      return out;
    };
    expect(opacity("closed", "front")).toBe("0.55");
    expect(opacity("open", "word-1-1")).toBe("0.88");
  });
  it("marks a part with the pen and draws the way the words go, by the line's ends and the head", () => {
    const draw = (arrow: "left-to-right" | "right-to-left") => {
      const { container, unmount } = renderWithStrata(
        <BookScene label="Which way" view="open" text={text} arrow={arrow} highlight="title" onChoose={() => {}} />,
      );
      expect(container.querySelector("[data-highlight='title']")).not.toBeNull();
      const g = container.querySelector(`[data-arrow='${arrow}']`)!;
      const line = g.querySelector("line")!;
      const head = g.querySelector("polyline")!.getAttribute("points")!.split(" ")[1]!.split(",")[0]!;
      const out = { x1: Number(line.getAttribute("x1")), x2: Number(line.getAttribute("x2")), tip: Number(head) };
      unmount();
      return out;
    };
    const right = draw("left-to-right");
    expect(right.x2).toBeGreaterThan(right.x1);
    expect(right.tip).toBe(right.x2);
    const left = draw("right-to-left");
    expect(left.x2).toBeLessThan(left.x1);
    expect(left.tip).toBe(left.x2);
  });
  it("refuses text on a closed book and a mark on nothing", () => {
    expect(() => renderWithStrata(<BookScene label="x" view="closed" text={["a"]} onChoose={() => {}} />)).toThrow();
    expect(() => renderWithStrata(<BookScene label="x" view="open" highlight="nope" onChoose={() => {}} />)).toThrow(
      /no part/,
    );
  });
});
