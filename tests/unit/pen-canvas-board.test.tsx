import { describe, expect, it, vi } from "vite-plus/test";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PenCanvas, type PenCanvasStimulus } from "../../src/components/pen-canvas";
import { fitted, hit } from "../../src/components/pen-canvas-shapes";
import type { CanvasResponse } from "../../src/lib/canvas-events";

const box = (x: number, y: number, w: number, h: number) =>
  [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ] as [number, number][];

// The parts of a solid: a face, an edge and a corner of it, none of them drawn, over the art.
const solid: PenCanvasStimulus = {
  kind: "pen_canvas",
  scene: {
    size: [1000, 700],
    objects: [
      { id: "face", kind: "face", shape: box(200, 200, 300, 300), hidden: true, fill: "yellow" },
      {
        id: "edge",
        kind: "edge",
        shape: [
          [200, 200],
          [500, 200],
        ],
        line: true,
        hidden: true,
        priority: 1,
      },
      { id: "vertex", kind: "vertex", shape: box(196, 196, 8, 8), hidden: true, priority: 2 },
    ],
    regions: [{ id: "r", polygon: box(600, 200, 300, 300), hidden: true }],
  },
  tools: ["fill", "pen"],
  inks: ["orange", "white", "stripes", "spots", "triangles"],
  instruction: "Colour one edge.",
  tasks: [{ id: "t1", type: "colour" }],
};

const counting: PenCanvasStimulus = {
  kind: "pen_canvas",
  scene: { size: [1000, 700], objects: solid.scene.objects, regions: [{ id: "r", polygon: box(100, 100, 800, 500) }] },
  tools: ["pen"],
  inks: ["black"],
  instruction: "Draw them.",
  tasks: [{ id: "t1", type: "place", region: "r", none: true, sign: true }],
};

const last = (changed: ReturnType<typeof vi.fn>) => (changed.mock.lastCall![0] as CanvasResponse).events;

describe("PenCanvas hidden things, priority and textures", () => {
  it("draws nothing for a hidden object or region until it is coloured", () => {
    const { container } = render(<PenCanvas stimulus={solid} />);
    for (const id of ["face", "edge", "vertex"]) {
      const shape = container.querySelector(`[data-object="${id}"]`)!;
      expect(shape.getAttribute("fill")).toBe("none");
      expect(shape.getAttribute("stroke")).toBe("none");
    }
    expect(container.querySelector("[data-region]")).toBeNull();
  });

  it("colours a hidden line with a texture from its button", async () => {
    const changed = vi.fn();
    const user = userEvent.setup();
    const { container } = render(<PenCanvas stimulus={solid} onChange={changed} />);
    await user.click(screen.getByRole("radio", { name: "stripes" }));
    screen.getByRole("button", { name: "Colour edge 1 stripes" }).focus();
    await user.keyboard("{Enter}");
    expect(last(changed)).toMatchObject([{ type: "fill", object: "edge", ink: "stripes" }]);
    const stroke = container.querySelector('[data-object="edge"]')!.getAttribute("stroke")!;
    const id = /^url\(#(.+)\)$/.exec(stroke)![1]!;
    expect(container.querySelector(`pattern[id="${id}"]`)).not.toBeNull();
  });

  it("takes the highest priority where areas overlap", () => {
    const { objects } = solid.scene;
    expect(hit(objects, [205, 205], 24)?.id).toBe("vertex");
    expect(hit(objects, [350, 210], 24)?.id).toBe("edge");
    expect(hit(objects, [350, 350], 24)?.id).toBe("face");
  });

  it("draws a textured line under the pad, from the log", () => {
    const value: CanvasResponse = {
      kind: "canvas",
      version: 1,
      submittedAt: 0,
      events: [{ seq: 1, t: 0, type: "stroke", pointer: "pen", ink: "spots", points: [[10, 10, 0, 0.5]] }],
    };
    const { container } = render(<PenCanvas stimulus={solid} defaultValue={value} />);
    expect(container.querySelector('[data-textured="1"]')?.getAttribute("stroke")).toContain("-spots)");
  });
});

describe("PenCanvas review findings", () => {
  it("has no button for a hidden place, only a stamp to move there", async () => {
    const changed = vi.fn();
    const user = userEvent.setup();
    render(
      <PenCanvas
        stimulus={{ ...counting, tools: ["stamp"], stamp: { kind: "star" }, scene: solid.scene }}
        onChange={changed}
      />,
    );
    expect(screen.queryByRole("button", { name: /Stamp a star in box/ })).toBeNull();
    screen.getByRole("application", { name: /star stamp/ }).focus();
    await user.keyboard("{ArrowRight} ");
    expect(last(changed)).toMatchObject([{ type: "stamp", kind: "star", at: [520, 350] }]);
    await user.keyboard(" ");
    expect(last(changed)).toMatchObject([{ type: "stamp" }, { type: "unstamp" }]);
  });

  it("keeps lines in the order drawn when one is textured", () => {
    const line = (seq: number, ink: string): CanvasResponse["events"][number] => ({
      seq,
      t: seq,
      type: "stroke",
      pointer: "pen",
      ink,
      points: [[10, 10, 0, 0.5]],
    });
    const value: CanvasResponse = {
      kind: "canvas",
      version: 1,
      submittedAt: 0,
      events: [line(1, "stripes"), line(2, "orange")],
    };
    const { container } = render(<PenCanvas stimulus={solid} defaultValue={value} />);
    const later = container
      .querySelector('[data-textured="1"]')!
      .compareDocumentPosition(container.querySelector('[data-line="2"]')!);
    expect(later & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("shows the colour of a corner a few units across", () => {
    const value: CanvasResponse = {
      kind: "canvas",
      version: 1,
      submittedAt: 0,
      events: [{ seq: 1, t: 0, type: "fill", object: "vertex", ink: "orange" }],
    };
    const { container } = render(<PenCanvas stimulus={solid} defaultValue={value} />);
    expect(container.querySelector('circle[data-object="vertex"]')?.getAttribute("r")).toBe("10");
  });
});

describe("PenCanvas None and sign", () => {
  it("enables Done once None is pressed, and pressing again takes it back", async () => {
    const changed = vi.fn();
    const user = userEvent.setup();
    render(<PenCanvas stimulus={counting} onChange={changed} onSubmit={vi.fn()} />);
    const done = screen.getByRole("button", { name: "Done" });
    const none = screen.getByRole("button", { name: "None" });
    expect((done as HTMLButtonElement).disabled).toBe(true);
    await user.click(none);
    expect(last(changed)).toMatchObject([{ seq: 1, type: "none", task: "t1" }]);
    expect(none.getAttribute("aria-pressed")).toBe("true");
    expect((done as HTMLButtonElement).disabled).toBe(false);
    await user.click(none);
    expect(last(changed)).toMatchObject([{ type: "none" }, { type: "undo", target: 1 }]);
    expect(none.getAttribute("aria-pressed")).toBe("false");
    expect((done as HTMLButtonElement).disabled).toBe(true);
  });

  it("takes a sign alone as an answer", async () => {
    const user = userEvent.setup();
    render(<PenCanvas stimulus={counting} onSubmit={vi.fn()} />);
    await user.click(screen.getByRole("radio", { name: "Equals" }));
    expect((screen.getByRole("button", { name: "Done" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("records each sign chosen, the latest shown, and Undo goes back", async () => {
    const changed = vi.fn();
    const user = userEvent.setup();
    render(<PenCanvas stimulus={counting} onChange={changed} />);
    await user.click(screen.getByRole("radio", { name: "Less than" }));
    await user.click(screen.getByRole("radio", { name: "Equals" }));
    expect(last(changed)).toMatchObject([
      { type: "sign", task: "t1", value: "<" },
      { type: "sign", task: "t1", value: "=" },
    ]);
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect((screen.getByRole("radio", { name: "Less than" }) as HTMLInputElement).checked).toBe(true);
  });
});

describe("fitted", () => {
  it("wraps a long label inside its shape and leaves a short one alone", () => {
    expect(fitted("3 + 4", box(0, 0, 200, 100))).toEqual({ size: 34, lines: ["3 + 4"] });
    const long = "Tom has six apples and gives two of them to Sam. How many has he now?";
    const made = fitted(long, box(0, 0, 300, 200));
    expect(made.lines.length).toBeGreaterThan(1);
    expect(made.lines.length * made.size * 1.15).toBeLessThanOrEqual(200);
    expect(made.lines.join(" ")).toBe(long);
    expect(fitted("a corner", box(0, 0, 8, 8)).lines).toEqual(["a corner"]);
  });
});
