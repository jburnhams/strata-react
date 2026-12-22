import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as React from "react";
import { expect, test } from "vite-plus/test";
import { EquationRows } from "../../src/components/equation-rows";
import { characters, LINES, read, written } from "../../src/lib/handwriting/letters";
import letters from "../../src/lib/handwriting/letters.json";
import { logits, type PackedModel, unpack } from "../../src/lib/handwriting/model";
import { render as raster } from "../../src/lib/handwriting/raster";
import sample from "./letters.sample.json";
import renderSample from "./render.sample.json";

const model = unpack(letters as unknown as PackedModel);

test("the browser computes what training computed, from the picture training drew", () => {
  const out = logits(model, sample.image, sample.extra);
  sample.logits.forEach((v, i) => expect(out[i]).toBeCloseTo(v, 2));
  const image = raster(renderSample.ink);
  renderSample.image.forEach((v, i) => expect(Math.abs(image[i]! - v)).toBeLessThanOrEqual(1));
});

/** A pen's line through the corners: a point every 4 units. */
function pen(...corners: [number, number][]): [number, number][] {
  return corners.slice(1).flatMap(([x, y], i) => {
    const [a, b] = corners[i]!;
    const n = Math.max(1, Math.ceil(Math.hypot(x - a, y - b) / 4));
    return Array.from({ length: n + 1 }, (_, k) => [a + ((x - a) * k) / n, b + ((y - b) * k) / n] as [number, number]);
  });
}

test("a printed one is read as a number, and strokes apart are separate characters", () => {
  const one = pen([100, 60], [100, 260]);
  expect(written(read(model, [one], { kind: "numbers", lines: LINES }))).toBe("1");
  expect(characters([one, pen([300, 60], [300, 260])], LINES.unit)).toHaveLength(2);
});

function Rows() {
  const [values, setValues] = React.useState<string[][]>([[]]);
  return <EquationRows writing templates={[["_", "_"]]} values={values} tiles={["1", "+"]} onChange={setValues} />;
}

test("a row offers a box to write a number in, which uses nothing until something is read", async () => {
  const user = userEvent.setup();
  render(<Rows />);
  await user.click(screen.getByRole("button", { name: "Write a number" }));
  expect(await screen.findByText(/Write here/)).toBeTruthy();
  expect(screen.getByRole("button", { name: "Use" })).toHaveProperty("disabled", true);
  await act(async () => {});
});

/** Draws a line on the writing box, in the box's own pixels (the test layout draws it 640 wide, the sheet 800). */
function draw(name: string, ...points: [number, number][]) {
  const sheet = screen.getByRole("img", { name: new RegExp(`^${name}, `) });
  const send = (type: string, [x, y]: [number, number], buttons: number) =>
    act(() => {
      sheet.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          pointerId: 1,
          pointerType: "mouse",
          button: 0,
          buttons,
          clientX: x * 0.8,
          clientY: y * 0.8,
        }),
      );
    });
  send("pointerdown", points[0]!, 1);
  for (const p of points.slice(1)) send("pointermove", p, 1);
  send("pointerup", points.at(-1)!, 0);
}

test("a number read from the box goes into the row, and one that is not a tile is refused", async () => {
  const user = userEvent.setup();
  render(<Rows />);
  await user.click(screen.getByRole("button", { name: "Write a number" }));
  await screen.findByText(/Write here/);
  draw("Write a number", ...pen([100, 60], [100, 260]));
  expect(await screen.findByText("I read 1.")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Use 1" }));
  expect(screen.getByRole("button", { name: /^Sentence 1: 1 blank/ })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Clear writing" })).toHaveProperty("disabled", true);
  draw("Write a number", ...pen([100, 60], [100, 260]));
  draw("Write a number", ...pen([300, 60], [300, 260]));
  expect(await screen.findByText("I read 11, which does not go here.")).toBeTruthy();
});
