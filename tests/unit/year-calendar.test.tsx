import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";
import { YearCalendar, yearDays } from "../../src/components/year-calendar";

describe("YearCalendar", () => {
  it("lays out every day, Monday first", () => {
    expect(yearDays(2024).days).toHaveLength(366);
    expect(yearDays(2025).first).toBe(2);
  });

  it("says each day's value and chooses a day", async () => {
    const chosen: string[] = [];
    render(
      <YearCalendar
        label="Days"
        year={2025}
        values={new Map([["2025-01-02", 5]])}
        formatValue={(v) => `${v} km`}
        onSelect={(d) => chosen.push(d)}
      />,
    );
    const days = screen.getAllByRole("option");
    expect(days).toHaveLength(365);
    // 1 January 2025 is a Wednesday, so Monday the 6th starts the second column
    const place = (i: number) => [days[i].style.gridColumnStart, days[i].style.gridRowStart];
    expect([place(0), place(1), place(5)]).toEqual([
      ["1", "3"],
      ["1", "4"],
      ["2", "1"],
    ]);
    await userEvent.click(screen.getByRole("option", { name: /2 Jan.*5 km|Jan 2.*5 km/ }));
    expect(chosen).toEqual(["2025-01-02"]);
  });
});
