import { describe, expect, it } from "vite-plus/test";
import { screen } from "@testing-library/react";
import { Clock, CLOCK_STYLES, DigitalClock, digitalTime, isDigitalStyle } from "../../src";
import { renderWithStrata } from "../../src/testing";

// A digital clock (Flashtap's time rounds): written as clocks write it, 12- or 24-hour, in three faces; and `Clock`,
// which chooses between it and the analogue faces.

describe("digitalTime", () => {
  it("writes a 12-hour time without a leading zero and a 24-hour time with one", () => {
    expect(digitalTime(3, 5)).toBe("3:05");
    expect(digitalTime(15, 45)).toBe("3:45");
    expect(digitalTime(0, 0)).toBe("12:00");
    expect(digitalTime(15, 45, { hour12: false })).toBe("15:45");
    expect(digitalTime(9, 5, { hour12: false })).toBe("09:05");
    expect(digitalTime(0, 30, { hour12: false })).toBe("00:30");
  });

  it("adds am or pm, and the seconds", () => {
    expect(digitalTime(15, 45, { period: true })).toBe("3:45 pm");
    expect(digitalTime(0, 15, { period: true })).toBe("12:15 am");
    expect(digitalTime(12, 0, { period: true })).toBe("12:00 pm");
    expect(digitalTime(7, 2, { seconds: 9 })).toBe("7:02:09");
    expect(digitalTime(19, 2, { hour12: false, period: true })).toBe("19:02");
  });
});

describe("DigitalClock", () => {
  it("is a picture named with the time as written, or the app's own name", () => {
    const { rerender } = renderWithStrata(<DigitalClock hours={15} minutes={45} period />);
    expect(screen.getByRole("img", { name: "3:45 pm" })).toBeInTheDocument();
    rerender(<DigitalClock hours={15} minutes={45} label="A clock" />);
    expect(screen.getByRole("img", { name: "A clock" })).toBeInTheDocument();
  });

  it("lights the segments of each digit, the rest faint, and leaves an empty first place blank", () => {
    const { container } = renderWithStrata(<DigitalClock hours={3} minutes={18} />);
    const digits = [...container.querySelectorAll("[data-digit]")];
    expect(digits.map((d) => d.getAttribute("data-digit"))).toEqual(["3", "1", "8"]);
    expect(digits.map((d) => d.querySelectorAll("[data-lit]").length)).toEqual([5, 2, 7]);
    expect(digits[0]?.querySelectorAll("polygon")).toHaveLength(7);
  });

  it("draws flip tiles and plain figures, with am or pm", () => {
    const { container, rerender } = renderWithStrata(
      <DigitalClock face="flip" hours={21} minutes={30} seconds={4} period />,
    );
    expect([...container.querySelectorAll("[data-tile]")].map((t) => t.getAttribute("data-tile"))).toEqual([
      "9",
      "30",
      "04",
    ]);
    expect(container.textContent).toContain("pm");
    rerender(<DigitalClock face="plain" hours={8} minutes={5} hour12={false} />);
    expect(container.textContent).toBe("08:05");
    rerender(<DigitalClock face="plain" hours={8} minutes={5} period />);
    expect(container.textContent).toBe("8:05am");
    rerender(<DigitalClock face="segments" hours={20} minutes={5} period />);
    expect(container.textContent).toBe("pm");
  });
});

describe("Clock", () => {
  it("draws an analogue face or a digital one by its face", () => {
    const { container, rerender } = renderWithStrata(<Clock hours={15} minutes={45} />);
    expect(screen.getByRole("img", { name: "quarter to four" })).toBeInTheDocument();
    rerender(<Clock face="flip" hours={15} minutes={45} hour12={false} />);
    expect(screen.getByRole("img", { name: "15:45" })).toBeInTheDocument();
    expect(container.querySelector("svg")?.getAttribute("data-face")).toBe("flip");
    expect(CLOCK_STYLES.filter(isDigitalStyle)).toEqual(["segments", "flip", "plain"]);
  });
});
