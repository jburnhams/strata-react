import { describe, expect, it } from "vite-plus/test";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ReadAlong } from "../../src";
import { renderWithStrata } from "../../src/testing";

// A run read a part at a time, the gap left lit (Flashtap's Missing number).

const parts = ["4", "5", "?", "7"].map((text, i) => ({ key: `p${i}`, text }));
const part = (key: string) => document.querySelector(`[data-part="${key}"]`) as HTMLElement;

describe("ReadAlong", () => {
  it("draws the run as a group named as it is said, its parts hidden from a reader", () => {
    renderWithStrata(<ReadAlong parts={parts} label="4, 5, missing, 7" />);
    const run = screen.getByRole("group", { name: "4, 5, missing, 7" });
    expect(run).toHaveTextContent("45?7");
    expect(part("p0").closest("[aria-hidden]")).not.toBeNull();
  });

  it("lights the part being said, and the target only once nothing is being said", () => {
    const { rerender } = renderWithStrata(<ReadAlong parts={parts} label="run" reading="p1" target="p2" />);
    expect(part("p1")).toHaveAttribute("data-reading");
    expect(part("p2")).not.toHaveAttribute("data-target");
    rerender(<ReadAlong parts={parts} label="run" target="p2" />);
    expect(part("p1")).not.toHaveAttribute("data-reading");
    expect(part("p2")).toHaveAttribute("data-target");
    expect(part("p2")).toHaveClass("beckon-loop");
  });

  it("is a button to hear it again when it has onPress", async () => {
    let pressed = 0;
    renderWithStrata(<ReadAlong parts={parts} label="4, 5, missing, 7" onPress={() => (pressed += 1)} />);
    await userEvent.click(screen.getByRole("button", { name: "4, 5, missing, 7" }));
    expect(pressed).toBe(1);
  });
});
