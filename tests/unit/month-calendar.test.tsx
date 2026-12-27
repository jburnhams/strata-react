import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";
import { MonthCalendar, monthDays } from "../../src/components/month-calendar";

describe("MonthCalendar", () => {
  it("lays out the month, Monday first", () => {
    expect(monthDays("2024-02").days).toHaveLength(29);
    expect(monthDays("2025-03").first).toBe(5);
    expect(monthDays("2025-12").days.at(-1)).toBe("2025-12-31");
  });

  it("says what is on each day and how sure, counts the overflow, and chooses a day", async () => {
    const chosen: string[] = [];
    render(
      <MonthCalendar
        label="Days"
        month="2025-03"
        today="2025-03-02"
        limit={1}
        items={
          new Map([
            [
              "2025-03-01",
              [
                { id: "a", text: "Theatre", tone: "dashed" as const, state: "possible" },
                { id: "b", text: "Train" },
              ],
            ],
          ])
        }
        selected="2025-03-01"
        onSelect={(d) => chosen.push(d)}
      />,
    );
    const days = screen.getAllByRole("option");
    expect(days).toHaveLength(31);
    expect(days[0]).toHaveAccessibleName(/Theatre \(possible\), Train$/);
    expect(days[1]).toHaveAccessibleName(/today, nothing$/);
    expect(days[0]).toHaveTextContent("+1 more");
    await userEvent.click(days[2]);
    expect(chosen).toEqual(["2025-03-03"]);
    // the chosen day can be pressed again, by pointer or keyboard
    await userEvent.click(days[0]);
    await userEvent.keyboard("{Enter}");
    expect(chosen.slice(1)).toEqual(["2025-03-01", "2025-03-01"]);
    // 1 March 2025 is a Saturday: only it is pinned, and the rest follow it
    expect(days[0].style.gridColumnStart).toBe("6");
    expect(days[1].style.gridColumnStart).toBe("");
  });
});
