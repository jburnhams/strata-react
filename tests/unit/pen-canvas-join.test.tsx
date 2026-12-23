import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vite-plus/test";
import { PenCanvas, type PenCanvasStimulus } from "../../src/components/pen-canvas";
import { createInkRecorder } from "../../src/lib/ink-recording";

const box = (id: string, x: number, y: number) => ({
  id,
  kind: "card",
  label: id,
  shape: [
    [x, y],
    [x + 200, y],
    [x + 200, y + 200],
    [x, y + 200],
  ] as const,
});

const sheetOf = (task: PenCanvasStimulus["tasks"][number]): PenCanvasStimulus => ({
  kind: "pen_canvas",
  scene: { size: [1000, 700], objects: [box("a", 100, 100), box("b", 600, 100)], regions: [] },
  tools: ["pen"],
  inks: ["black"],
  instruction: "",
  tasks: [task],
});

/** The test layout draws the sheet 640 wide; `x` and `y` are scene units. */
function tap(x: number, y: number) {
  const sheet = screen.getByRole("img", { name: /^Worksheet/ });
  for (const type of ["pointerdown", "pointerup"])
    act(() => {
      sheet.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          pointerId: 1,
          pointerType: "mouse",
          button: 0,
          buttons: type === "pointerup" ? 0 : 1,
          clientX: x * 0.64,
          clientY: y * 0.64,
        }),
      );
    });
}

const last = (onChange: ReturnType<typeof vi.fn>) => onChange.mock.calls.at(-1)![0].events.at(-1);

test("tapping one card then another joins their edges with an arrow, which the bin takes away", async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  const { container } = render(
    <PenCanvas stimulus={sheetOf({ id: "j", type: "join", directed: true })} onChange={onChange} />,
  );
  tap(200, 200);
  expect(container.querySelector("[data-picked='a']")).toBeTruthy();
  expect(onChange).not.toHaveBeenCalled();
  tap(700, 200);
  const made = last(onChange);
  expect(made.type).toBe("stroke");
  expect(made.points[0][0]).toBeCloseTo(300, 0);
  expect(made.points.at(-1)[0]).toBeCloseTo(600, 0);
  expect(container.querySelector("[data-head]")).toBeTruthy();
  tap(450, made.points[0][1]);
  await user.click(screen.getByRole("button", { name: "Remove line" }));
  expect(last(onChange)).toMatchObject({ type: "erase", targets: [made.seq] });
});

test("cards join from the keyboard, and printed arrows are drawn", () => {
  const onChange = vi.fn();
  const { container } = render(
    <PenCanvas stimulus={sheetOf({ id: "j", type: "join", given: [["a", "b"]] })} onChange={onChange} />,
  );
  expect(container.querySelector("[data-given='a-b']")).toBeTruthy();
  fireEvent.keyDown(screen.getByRole("button", { name: "Join card 1 (a)" }), { key: "Enter" });
  fireEvent.keyDown(screen.getByRole("button", { name: "Join card 2 (b)" }), { key: " " });
  expect(last(onChange).type).toBe("stroke");
});

test("a choice takes one card of each slot, is kept, and can be taken back", async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(<PenCanvas stimulus={sheetOf({ id: "j", type: "join", slots: [["a"], ["b"]] })} onChange={onChange} />);
  tap(200, 200);
  expect(screen.getByRole("button", { name: "Keep this choice" })).toHaveProperty("disabled", true);
  tap(700, 200);
  await user.click(screen.getByRole("button", { name: "Keep this choice" }));
  expect(last(onChange)).toMatchObject({ type: "combo", ids: ["a", "b"] });
  await user.click(screen.getByRole("button", { name: "Remove choice 1" }));
  expect(last(onChange)).toMatchObject({ type: "erase" });
});

test("a line-sum place takes a number from the keys, and can be emptied", async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  const { container } = render(
    <PenCanvas
      stimulus={sheetOf({
        id: "s",
        type: "linesum",
        nodes: [{ id: "a" }, { id: "b", given: 3 }],
        lines: [["a", "b"]],
        total: 8,
      })}
      onChange={onChange}
    />,
  );
  expect(screen.getByText("Every line adds up to 8.")).toBeTruthy();
  expect(container.querySelector("[data-value='b']")?.textContent).toBe("3");
  tap(200, 200);
  await user.click(screen.getByRole("button", { name: "Shape 1 5" }));
  expect(last(onChange)).toMatchObject({ type: "value", node: "a", value: 5 });
  expect(container.querySelector("[data-value='a']")?.textContent).toBe("5");
  await user.click(screen.getByRole("button", { name: "Empty it" }));
  expect(last(onChange)).toMatchObject({ type: "value", node: "a", value: null });
  expect(container.querySelector("[data-value='a']")).toBeNull();
});

test("art is drawn inside its object when the app says where it is", () => {
  const stimulus = sheetOf({ id: "j", type: "join" });
  const objects = [{ ...stimulus.scene.objects[0]!, art: "cat" }];
  const { container } = render(
    <PenCanvas stimulus={{ ...stimulus, scene: { ...stimulus.scene, objects } }} art={(id) => `/art/${id}.png`} />,
  );
  expect(container.querySelector("[data-art='a']")?.getAttribute("href")).toBe("/art/cat.png");
});

test("holding a card reads its label, and is not a tap", () => {
  vi.useFakeTimers();
  const { container } = render(<PenCanvas stimulus={sheetOf({ id: "j", type: "join" })} />);
  const sheet = screen.getByRole("img", { name: /^Worksheet/ });
  const at = { bubbles: true, pointerId: 1, pointerType: "mouse", button: 0, clientX: 128, clientY: 128 };
  act(() => void sheet.dispatchEvent(new PointerEvent("pointerdown", { ...at, buttons: 1 })));
  act(() => vi.advanceTimersByTime(700));
  act(() => void sheet.dispatchEvent(new PointerEvent("pointerup", { ...at, buttons: 0 })));
  expect(container.querySelector("[data-picked]")).toBeNull();
  vi.useRealTimers();
});

test("the recording holds joined lines as strokes, and undoing a number takes back no ink", async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  const recorder = createInkRecorder();
  render(
    <PenCanvas
      stimulus={sheetOf({ id: "s", type: "linesum", nodes: [{ id: "a" }, { id: "b" }], lines: [["a", "b"]], total: 8 })}
      recorder={recorder}
      onChange={onChange}
    />,
  );
  tap(200, 200);
  await user.click(screen.getByRole("button", { name: "Shape 1 5" }));
  expect(last(onChange).type).toBe("value");
  await user.click(screen.getByRole("button", { name: "Undo" }));
  expect(recorder.take().events.map((e) => e.type)).not.toContain("undo");
});

test("a line joining two cards is in the recording, and its removal targets it", async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  const recorder = createInkRecorder();
  render(<PenCanvas stimulus={sheetOf({ id: "j", type: "join" })} recorder={recorder} onChange={onChange} />);
  tap(200, 200);
  tap(700, 200);
  const made = last(onChange);
  tap(450, made.points[0][1]);
  await user.click(screen.getByRole("button", { name: "Remove line" }));
  const events = recorder.take().events;
  const line = events.find((e) => e.type === "stroke" && e.tool === "draw" && e.end === "up")!;
  expect(line).toBeTruthy();
  expect(events.at(-1)).toMatchObject({ type: "erase", targets: [line.seq] });
});

const sized = (id: string, side: number) => ({
  ...box(id, 100, 100),
  shape: [
    [100, 100],
    [100 + side * 2, 100],
    [100 + side * 2, 100 + side],
    [100, 100 + side],
  ] as const,
});

test.each([
  ["the smallest card's shorter side is 64px", [sized("a", 300), sized("b", 170)], {}, undefined, "377px"],
  ["a very small card stops at the cap", [sized("a", 200), sized("b", 20)], {}, undefined, "1600px"],
  ["a card no slot offers is not counted", [sized("a", 200), sized("b", 20)], { slots: [["a"]] }, undefined, "320px"],
  ["the app's own width wins", [sized("a", 200), sized("b", 20)], {}, 500, "500px"],
])("a join sheet is drawn so that %s", (_, objects, task, minWidth, want) => {
  const sheet = sheetOf({ id: "j", type: "join", ...task });
  render(<PenCanvas stimulus={{ ...sheet, scene: { ...sheet.scene, objects } }} minWidth={minWidth} />);
  const wrapper = screen.getByRole("img", { name: /^Worksheet/ }).closest<HTMLElement>('[style*="min-width"]');
  expect(wrapper?.style.minWidth).toBe(want);
});
