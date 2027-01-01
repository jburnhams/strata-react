import { render, screen } from "@testing-library/react";
import { expect, it } from "vite-plus/test";
import { BalancedRow } from "../../src";
import { evenCut } from "../../src/components/balanced-row";

it("cuts near the middle, at a repeat where one is near, and never leaves one alone", () => {
  expect(evenCut(11)).toBe(6);
  expect(evenCut(11, 3)).toBe(6);
  expect(evenCut(10, 2)).toBe(6);
  expect(evenCut(12, 4)).toBe(8);
  expect(evenCut(6, 5)).toBe(3); // five and one is what this is here to stop
  for (let n = 4; n <= 30; n++)
    for (let unit = 1; unit <= n; unit++) {
      const at = evenCut(n, unit);
      expect(Math.min(at, n - at)).toBeGreaterThanOrEqual(2);
    }
});

it("keeps everything in order, in parts short enough for a phone", () => {
  render(
    <BalancedRow label="Row 1" unit={3}>
      {Array.from({ length: 11 }, (_, i) => (
        <b key={i}>{i + 1}</b>
      ))}
    </BalancedRow>,
  );
  const row = screen.getByRole("group", { name: "Row 1" });
  expect(row).toHaveTextContent("1234567891011");
  const sizes = [...row.querySelectorAll("span")]
    .filter((s) => s.querySelector(":scope > b"))
    .map((s) => s.children.length);
  expect(sizes).toEqual([3, 3, 5]);
});
