import { describe, expect, it } from "vite-plus/test";
import { screen } from "@testing-library/react";
import { ClockFace, clockWords, dayPart, romanHour } from "../../src";
import { renderWithStrata } from "../../src/testing";

// An analogue clock (Flashtap's clock rounds): named with the time in words, hands at the angles a real clock has.

const angle = (hand: "hour" | "minute" | "second") =>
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

describe("ClockFace faces", () => {
  it("draws each face from its parts, and a prop overrides one part", () => {
    const romans = (c: HTMLElement) => [...c.querySelectorAll("text")].map((t) => t.textContent);
    const { container, rerender } = renderWithStrata(<ClockFace face="classic" hours={10} minutes={9} />);
    expect(romans(container)).toContain("IIII");
    expect(romans(container)).toContain("XII");
    rerender(<ClockFace face="railway" hours={10} minutes={9} seconds={36} />);
    expect(container.querySelectorAll("text")).toHaveLength(0);
    expect(container.querySelectorAll('rect[data-mark="hour"]')).toHaveLength(12);
    expect(angle("second")).toBe(216);
    rerender(<ClockFace face="railway" hours={10} minutes={9} numerals="arabic" />);
    expect(container.querySelectorAll("text")).toHaveLength(12);
    expect(container.querySelector('[data-hand="second"]')).toBeNull();
  });

  it("puts a triangle at 12 on the aviator face and the minutes round the rim", () => {
    const { container } = renderWithStrata(<ClockFace face="aviator" hours={1} minutes={0} />);
    expect(container.querySelector('[data-mark="pip"]')).not.toBeNull();
    const minuteNumbers = [...container.querySelectorAll("[data-minute-number]")].map((t) => t.textContent);
    expect(minuteNumbers).toEqual(["00", "05", "10", "15", "20", "25", "30", "35", "40", "45", "50", "55"]);
    expect(container.querySelector("svg")?.getAttribute("viewBox")).toBe("-22 -22 244 244");
  });

  it("draws dots, bars, a track or no marks", () => {
    const { container, rerender } = renderWithStrata(<ClockFace face="modern" hours={1} minutes={0} />);
    expect(container.querySelectorAll('circle[data-mark="hour"]')).toHaveLength(12);
    rerender(<ClockFace face="classic" hours={1} minutes={0} />);
    expect(container.querySelectorAll('[data-mark="minute"]')).toHaveLength(48);
    rerender(<ClockFace face="minimal" hours={1} minutes={0} />);
    expect(container.querySelectorAll("[data-mark]")).toHaveLength(0);
  });

  it("draws every style of hand", () => {
    for (const hands of ["teaching", "railway", "breguet", "sword", "baton", "stick"] as const) {
      const { container, unmount } = renderWithStrata(<ClockFace hours={3} minutes={0} seconds={5} hands={hands} />);
      expect(container.querySelector('[data-hand="hour"]')?.childElementCount).toBeGreaterThan(0);
      expect(container.querySelector('[data-hand="second"]')).not.toBeNull();
      unmount();
    }
  });
});

describe("clockWords with the part of the day", () => {
  it("reads 0 to 23 and says morning, afternoon, evening, night, midday and midnight", () => {
    expect(clockWords(9, 30, { dayPart: true })).toBe("half past nine in the morning");
    expect(clockWords(15, 30, { dayPart: true })).toBe("half past three in the afternoon");
    expect(clockWords(19, 0, { dayPart: true })).toBe("seven o’clock in the evening");
    expect(clockWords(23, 15, { dayPart: true })).toBe("quarter past eleven at night");
    expect(clockWords(12, 0, { dayPart: true })).toBe("twelve o’clock midday");
    expect(clockWords(0, 0, { dayPart: true })).toBe("twelve o’clock midnight");
    expect(dayPart(4)).toBe("night");
    expect(romanHour(4)).toBe("IIII");
    expect(romanHour(12)).toBe("XII");
  });
});
