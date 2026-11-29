import { describe, expect, it } from "vite-plus/test";
import { screen } from "@testing-library/react";
import { ClockFace, clockWords } from "../../src";
import { renderWithStrata } from "../../src/testing";

// An analogue clock (Flashtap's clock rounds): named with the time in words, hands at the angles a real clock has.

const angle = (hand: "hour" | "minute") =>
  Number(document.querySelector(`[data-hand="${hand}"]`)?.getAttribute("data-angle"));

describe("clockWords", () => {
  it("says the times key stage 1 teaches as a learner says them", () => {
    expect(clockWords(3, 0)).toBe("three o’clock");
    expect(clockWords(15, 30)).toBe("half past three");
    expect(clockWords(3, 15)).toBe("quarter past three");
    expect(clockWords(3, 45)).toBe("quarter to four");
    expect(clockWords(10, 25)).toBe("twenty-five past ten");
    expect(clockWords(11, 55)).toBe("five to twelve");
    expect(clockWords(0, 0)).toBe("twelve o’clock");
    expect(clockWords(12, 40)).toBe("twenty to one");
  });

  it("says other minutes as a number of minutes", () => {
    expect(clockWords(3, 1)).toBe("one minute past three");
    expect(clockWords(3, 7)).toBe("seven minutes past three");
    expect(clockWords(3, 23)).toBe("twenty-three minutes past three");
    expect(clockWords(3, 59)).toBe("one minute to four");
    expect(clockWords(3, 48)).toBe("twelve minutes to four");
  });
});

describe("ClockFace", () => {
  it("is a picture named with the time in words, or the app's own name", () => {
    const { rerender } = renderWithStrata(<ClockFace hours={3} minutes={45} />);
    expect(screen.getByRole("img", { name: "quarter to four" })).toBeInTheDocument();
    rerender(<ClockFace hours={3} minutes={45} label="A clock" />);
    expect(screen.getByRole("img", { name: "A clock" })).toBeInTheDocument();
  });

  it("moves the hour hand between the numbers as the minutes pass", () => {
    const { rerender } = renderWithStrata(<ClockFace hours={3} minutes={0} />);
    expect([angle("hour"), angle("minute")]).toEqual([90, 0]);
    rerender(<ClockFace hours={15} minutes={30} />);
    expect([angle("hour"), angle("minute")]).toEqual([105, 180]);
    rerender(<ClockFace hours={3} minutes={45} />);
    expect([angle("hour"), angle("minute")]).toEqual([112.5, 270]);
  });

  it("draws all the numbers, the quarters or none, and the minute marks when asked", () => {
    const numbers = (c: HTMLElement) => [...c.querySelectorAll("text")].map((t) => t.textContent);
    const { container, rerender } = renderWithStrata(<ClockFace hours={1} minutes={5} />);
    expect(numbers(container)).toHaveLength(12);
    expect(container.querySelectorAll('[data-mark="minute"]')).toHaveLength(48);
    rerender(<ClockFace hours={1} minutes={5} numbers="quarters" minuteMarks={false} />);
    expect(numbers(container)).toEqual(["3", "6", "9", "12"]);
    expect(container.querySelectorAll('[data-mark="minute"]')).toHaveLength(0);
    expect(container.querySelectorAll('[data-mark="hour"]')).toHaveLength(12);
    rerender(<ClockFace hours={1} minutes={5} numbers="none" />);
    expect(numbers(container)).toEqual([]);
  });
});
