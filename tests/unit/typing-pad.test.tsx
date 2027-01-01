import * as React from "react";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vite-plus/test";
import { ExerciseBoard, Input, TypingPad, largestNumber } from "../../src";
import { renderWithStrata } from "../../src/testing";

const press = (name: string) => userEvent.click(screen.getByRole("button", { name }));

function Boxes({ names, ...props }: { names: string[] } & React.ComponentProps<"input">) {
  const [held, setHeld] = React.useState<Record<string, string>>({});
  return names.map((n) => (
    <Input
      key={n}
      aria-label={n}
      {...props}
      size={undefined}
      value={held[n] ?? ""}
      onChange={(e) => setHeld({ ...held, [n]: e.target.value })}
    />
  ));
}
const held = (name: string) => screen.getByLabelText<HTMLInputElement>(name).value;

test("a round with a box is answered and checked with the mouse alone", async () => {
  const onSubmit = vi.fn();
  const question = { kind: "missing_equation", left: 3, op: "+", right: null, result: 7 };
  renderWithStrata(
    <TypingPad largest={largestNumber(question)}>
      <ExerciseBoard stimulus={question} onSubmit={onSubmit} />
    </TypingPad>,
  );
  await press("4");
  await press("Check");
  expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ value: 4 }));
});

test("the line fills the first empty box, then the next, and a box pressed is changed", async () => {
  renderWithStrata(
    <TypingPad largest={12}>
      <Boxes names={["one", "two"]} inputMode="numeric" />
    </TypingPad>,
  );
  await press("12");
  await press("5");
  expect([held("one"), held("two")]).toEqual(["12", "5"]);
  await userEvent.click(screen.getByLabelText("one"));
  await press("7");
  expect([held("one"), held("two")]).toEqual(["7", "5"]);
});

test("bigger numbers have digits, a sign and a way back, and a real keyboard still works", async () => {
  renderWithStrata(
    <TypingPad largest={4}>
      <Boxes names={["one", "two"]} inputMode="decimal" />
    </TypingPad>,
  );
  expect(screen.queryByRole("button", { name: "11" })).toBeNull(); // nothing over 5 in the question: a line to 10
  await press("Bigger numbers");
  for (const k of ["3", "point", "5", "6", "Delete", "minus"]) await press(k);
  expect(held("one")).toBe("-3.5");
  await press("minus");
  await press("Next box");
  await userEvent.type(screen.getByLabelText("two"), "4");
  await press("2");
  expect([held("one"), held("two")]).toEqual(["3.5", "42"]);
});

test("a number box takes a point before its next figure", async () => {
  renderWithStrata(
    <TypingPad>
      <Boxes names={["one"]} type="number" />
    </TypingPad>,
  );
  for (const k of ["3", "point", "5"]) await press(k);
  expect(held("one")).toBe("3.5");
});

test("boxes for one figure each are filled one after the other", async () => {
  renderWithStrata(
    <TypingPad>
      <Boxes names={["one", "two"]} inputMode="numeric" maxLength={1} />
    </TypingPad>,
  );
  await press("1");
  await press("8");
  expect([held("one"), held("two")]).toEqual(["1", "8"]);
});

test("words have letters, capitals and a space", async () => {
  renderWithStrata(
    <TypingPad>
      <Boxes names={["one"]} />
    </TypingPad>,
  );
  await press("Capitals");
  await press("A");
  await press("Small letters");
  for (const k of ["Space", "c", "a", "t", "full stop"]) await press(k);
  expect(held("one")).toBe("A cat.");
});

test("nothing shows with no box to type in, or one whose board has its own keys", () => {
  renderWithStrata(
    <TypingPad>
      <button>Duck</button>
      <input aria-label="off" disabled />
      <input aria-label="own keys" inputMode="none" />
      <input type="checkbox" aria-label="tick" />
    </TypingPad>,
  );
  expect(screen.getAllByRole("button")).toHaveLength(1);
});

test("the largest number is the question's, not a drawing's", () => {
  expect(largestNumber({ rows: [[3, null, "12"]], prompt: "Add 99 to it", scene: { width: 800 } })).toBe(12);
  expect(largestNumber({ total: "−30" })).toBe(30);
  expect(largestNumber(null)).toBe(0);
});
