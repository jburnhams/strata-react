import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { CalendarDaysBoard, monthWeeks, type CalendarDaysStimulus } from "../../src/components/calendar-days";
import { renderWithStrata } from "../../src/testing";

const q = (op: string, more: Partial<CalendarDaysStimulus> = {}): CalendarDaysStimulus => ({
  kind: "calendar_days",
  op,
  prompt: "Question?",
  instruction: "Question?",
  open: false,
  calendar: null,
  ask: null,
  unit: null,
  ...more,
});

const answered = (fn: ReturnType<typeof vi.fn>) => fn.mock.calls.at(-1)![0].answer;

describe("CalendarDaysBoard", () => {
  it("puts 17 May 2018 under Thursday, weeks starting on Monday", () => {
    expect(monthWeeks(2018, 5)[2]![3]).toBe(17);
    renderWithStrata(
      <CalendarDaysBoard
        stimulus={q("read_date", { calendar: { view: "month", year: 2018, marks: ["2018-05-17"] } })}
      />,
    );
    const table = screen.getByRole("table", { name: "May 2018" });
    const heads = within(table).getAllByRole("columnheader");
    expect(heads[0]).toHaveTextContent("Mon");
    const cell = within(table).getByRole("button", { name: "17 May, marked" }).closest("td")!;
    expect([...cell.parentElement!.children].indexOf(cell)).toBe(3);
  });

  it("handles leap years and month edges", () => {
    expect(monthWeeks(2024, 2).flat().filter(Boolean)).toHaveLength(29);
    expect(monthWeeks(2018, 2).flat().filter(Boolean)).toHaveLength(28);
    expect(monthWeeks(2018, 1)[0]![0]).toBe(1);
  });

  it("reports a date and a weekday with events", () => {
    const onChange = vi.fn();
    renderWithStrata(
      <CalendarDaysBoard
        stimulus={q("read_date", { calendar: { view: "month", year: 2018, marks: ["2018-05-17"] } })}
        onChange={onChange}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "17 May, marked" }));
    fireEvent.click(screen.getByRole("button", { name: "Day Thursday" }));
    expect(answered(onChange)).toEqual({ date: { day: 17, month: 5, year: 2018 }, weekday: "Thursday" });
    expect(onChange.mock.calls.at(-1)![0].events.map((e: { type: string }) => e.type)).toEqual(["select", "select"]);
  });

  it("answers counts with the pad and only then allows Check", () => {
    const onSubmit = vi.fn();
    renderWithStrata(<CalendarDaysBoard stimulus={q("span")} onSubmit={onSubmit} />);
    expect(screen.getByRole("button", { name: "Check" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Number 1" }));
    fireEvent.click(screen.getByRole("button", { name: "Number 4" }));
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    expect(onSubmit.mock.calls[0]![0].answer).toBe(14);
  });

  it("toggles month sets in order and places months into seasons", () => {
    const onChange = vi.fn();
    const { unmount } = renderWithStrata(
      <CalendarDaysBoard stimulus={q("month_facts", { ask: "starting_with" })} onChange={onChange} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Month June" }));
    fireEvent.click(screen.getByRole("button", { name: "Month January" }));
    expect(answered(onChange)).toEqual([1, 6]);
    fireEvent.click(screen.getByRole("button", { name: "Month June" }));
    expect(answered(onChange)).toEqual([1]);
    unmount();
    renderWithStrata(<CalendarDaysBoard stimulus={q("season_of", { ask: "all" })} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "March" }));
    fireEvent.click(screen.getByRole("button", { name: "Put in spring" }));
    expect(answered(onChange).spring).toEqual([3]);
    fireEvent.click(screen.getByRole("button", { name: "Take March out of spring" }));
    expect(answered(onChange).spring).toEqual([]);
  });

  it("builds an order and undoes it", () => {
    const onChange = vi.fn();
    renderWithStrata(<CalendarDaysBoard stimulus={q("order", { items: ["Tuesday", "Monday"] })} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Monday" }));
    fireEvent.click(screen.getByRole("button", { name: "Place 1: empty" }));
    fireEvent.click(screen.getByRole("button", { name: "Tuesday" }));
    fireEvent.click(screen.getByRole("button", { name: "Place 2: empty" }));
    expect(answered(onChange)).toEqual(["Monday", "Tuesday"]);
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(answered(onChange)).toEqual(["Monday", ""]);
  });

  it("asks a month, never a date of birth, and stays open after a miss", () => {
    renderWithStrata(
      <CalendarDaysBoard stimulus={q("own_month", { open: true })} verdict={{ correct: false, score: 0 }} />,
    );
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByRole("button", { name: "Month May" })).toBeEnabled();
  });

  it("shows today and reports a weekday", () => {
    const onChange = vi.fn();
    renderWithStrata(
      <CalendarDaysBoard stimulus={q("relative", { wheel: { highlight: "Thursday" } })} onChange={onChange} />,
    );
    expect(screen.getByText("Thursday", { selector: "li" })).toHaveAttribute("aria-current", "date");
    fireEvent.click(screen.getByRole("button", { name: "Day Tuesday" }));
    expect(answered(onChange)).toBe("Tuesday");
  });
});
