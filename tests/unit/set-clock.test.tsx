import { describe, expect, it, vi } from "vite-plus/test";
import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { hourAt, minutesAt, moveMinuteHand, SetClock, stepMinuteHand, type ClockTime } from "../../src";
import { renderWithStrata } from "../../src/testing";

// A clock whose hands are set (key stage 1: "draw the hands on a clock face to show these times"): geared as a real
// clock is, each hand a slider named with the time in words, pressed or dragged anywhere on the face.

function Harness({
  start,
  onChange,
  ...rest
}: {
  start: ClockTime;
  onChange?: (t: ClockTime) => void;
  step?: number;
  geared?: boolean;
  isDisabled?: boolean;
}) {
  const [time, setTime] = useState(start);
  return (
    <SetClock
      {...rest}
      value={time}
      onChange={(t) => {
        setTime(t);
        onChange?.(t);
      }}
    />
  );
}

describe("the gearing", () => {
  it("carries the hour when the minute hand passes 12, unless it is not geared", () => {
    expect(moveMinuteHand({ hours: 3, minutes: 55 }, 5)).toEqual({ hours: 4, minutes: 5 });
    expect(moveMinuteHand({ hours: 4, minutes: 5 }, 50)).toEqual({ hours: 3, minutes: 50 });
    expect(moveMinuteHand({ hours: 12, minutes: 50 }, 0)).toEqual({ hours: 1, minutes: 0 });
    expect(moveMinuteHand({ hours: 3, minutes: 55 }, 5, false)).toEqual({ hours: 3, minutes: 5 });
    expect(stepMinuteHand({ hours: 12, minutes: 55 }, 5)).toEqual({ hours: 1, minutes: 0 });
    expect(stepMinuteHand({ hours: 1, minutes: 0 }, -15)).toEqual({ hours: 12, minutes: 45 });
    expect(stepMinuteHand({ hours: 1, minutes: 0 }, -15, false)).toEqual({ hours: 1, minutes: 45 });
  });

  it("reads a hand's angle as the hour or the minutes it points at", () => {
    expect(minutesAt(92)).toBe(15);
    expect(minutesAt(80, 30)).toBe(0);
    expect(minutesAt(358)).toBe(0);
    expect(hourAt(112, 45)).toBe(3);
    expect(hourAt(95, 0)).toBe(3);
    expect(hourAt(5, 0)).toBe(12);
  });
});

describe("SetClock", () => {
  it("names each hand and says the time it shows", () => {
    renderWithStrata(<Harness start={{ hours: 3, minutes: 45 }} />);
    expect(screen.getByRole("group", { name: "Set the clock" })).toBeInTheDocument();
    const minute = screen.getByRole("slider", { name: "Minute hand" });
    expect(minute).toHaveAttribute("aria-valuetext", "quarter to four");
    expect(minute).toHaveAttribute("aria-valuenow", "45");
    expect(screen.getByRole("slider", { name: "Hour hand" })).toHaveAttribute("aria-valuenow", "3");
  });

  it("moves a hand a step with the arrow keys and a quarter or three hours with Page Up and Down", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderWithStrata(<Harness start={{ hours: 3, minutes: 55 }} onChange={onChange} />);
    const minute = screen.getByRole("slider", { name: "Minute hand" });
    minute.focus();
    await user.keyboard("{ArrowRight}");
    expect(onChange).toHaveBeenLastCalledWith({ hours: 4, minutes: 0 });
    await user.keyboard("{ArrowDown}");
    expect(onChange).toHaveBeenLastCalledWith({ hours: 3, minutes: 55 });
    await user.keyboard("{PageUp}");
    expect(onChange).toHaveBeenLastCalledWith({ hours: 4, minutes: 10 });
    const hour = screen.getByRole("slider", { name: "Hour hand" });
    hour.focus();
    await user.keyboard("{ArrowUp}");
    expect(onChange).toHaveBeenLastCalledWith({ hours: 5, minutes: 10 });
    await user.keyboard("{PageDown}");
    expect(onChange).toHaveBeenLastCalledWith({ hours: 2, minutes: 10 });
  });

  it("takes the nearer hand to where the face is pressed and dragged", () => {
    const onChange = vi.fn();
    const { container } = renderWithStrata(<Harness start={{ hours: 12, minutes: 0 }} onChange={onChange} />);
    const svg = container.querySelector("svg") as SVGSVGElement;
    vi.spyOn(svg, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      width: 200,
      height: 200,
      right: 200,
      bottom: 200,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    // Pressed at the 3, out by the rim: the minute hand goes to quarter past.
    fireEvent.pointerDown(svg, { clientX: 185, clientY: 100, pointerId: 1, button: 0, pointerType: "mouse" });
    expect(onChange).toHaveBeenLastCalledWith({ hours: 12, minutes: 15 });
    // Dragged on to the 6.
    fireEvent.pointerMove(svg, { clientX: 100, clientY: 185, pointerId: 1, pointerType: "mouse" });
    expect(onChange).toHaveBeenLastCalledWith({ hours: 12, minutes: 30 });
    fireEvent.pointerUp(svg, { pointerId: 1 });
    // Pressed near the centre, towards where the hour hand of half past two points: the hour hand goes there.
    fireEvent.pointerDown(svg, { clientX: 125, clientY: 93, pointerId: 2, button: 0, pointerType: "mouse" });
    expect(onChange).toHaveBeenLastCalledWith({ hours: 2, minutes: 30 });
    fireEvent.pointerUp(svg, { pointerId: 2 });
    fireEvent.pointerMove(svg, { clientX: 100, clientY: 15, pointerId: 2, pointerType: "mouse" });
    expect(onChange).toHaveBeenCalledTimes(3);
  });

  it("carries the hour as a dragged minute hand passes 12, at half-hour steps too", () => {
    const onChange = vi.fn();
    const { container } = renderWithStrata(<Harness start={{ hours: 3, minutes: 30 }} onChange={onChange} step={30} />);
    const svg = container.querySelector("svg") as SVGSVGElement;
    vi.spyOn(svg, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      width: 200,
      height: 200,
      right: 200,
      bottom: 200,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    const at = (x: number, y: number) => ({ clientX: x, clientY: y, pointerId: 1, pointerType: "mouse" });
    fireEvent.pointerDown(svg, { ...at(100, 185), button: 0 }); // the minute hand, at the 6
    fireEvent.pointerMove(svg, at(25, 100)); // the 9: nearest half hour is four o'clock
    expect(onChange).toHaveBeenLastCalledWith({ hours: 4, minutes: 0 });
    fireEvent.pointerMove(svg, at(100, 15)); // the 12
    fireEvent.pointerMove(svg, at(161, 65)); // the 2: still four o'clock, not back to three
    fireEvent.pointerMove(svg, at(100, 185)); // round to the 6
    expect(onChange).toHaveBeenLastCalledWith({ hours: 4, minutes: 30 });
    // and back the other way, through 12 again
    fireEvent.pointerMove(svg, at(25, 100));
    fireEvent.pointerMove(svg, at(100, 15));
    fireEvent.pointerMove(svg, at(161, 65));
    fireEvent.pointerMove(svg, at(185, 100));
    expect(onChange).toHaveBeenLastCalledWith({ hours: 5, minutes: 30 });
    fireEvent.pointerMove(svg, at(161, 65));
    fireEvent.pointerMove(svg, at(100, 15));
    fireEvent.pointerMove(svg, at(39, 65));
    fireEvent.pointerMove(svg, at(25, 100));
    expect(onChange).toHaveBeenLastCalledWith({ hours: 5, minutes: 0 });
    fireEvent.pointerMove(svg, at(39, 135));
    expect(onChange).toHaveBeenLastCalledWith({ hours: 4, minutes: 30 });
  });

  it("stays as it is when disabled", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = renderWithStrata(<Harness start={{ hours: 3, minutes: 0 }} onChange={onChange} isDisabled />);
    const minute = screen.getByRole("slider", { name: "Minute hand" });
    expect(minute).toHaveAttribute("aria-disabled", "true");
    minute.focus();
    await user.keyboard("{ArrowRight}{PageUp}");
    fireEvent.pointerDown(container.querySelector("svg") as SVGSVGElement, {
      clientX: 10,
      clientY: 10,
      pointerId: 1,
      button: 0,
    });
    expect(onChange).not.toHaveBeenCalled();
  });
});
