import * as React from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { fireEvent, render, screen } from "@testing-library/react";
import { Field, formatPartialDate, parsePartialDate, PartialDateField, type PartialDateValue } from "../../src";

describe("parsePartialDate", () => {
  it("parses year, month, day and circa dates", () => {
    expect(parsePartialDate("")).toEqual({ ok: true, value: null });
    expect(parsePartialDate("   ")).toEqual({ ok: true, value: null });
    expect(parsePartialDate("1985")).toEqual({ ok: true, value: { date: "1985", precision: "year" } });
    expect(parsePartialDate("1985-06")).toEqual({ ok: true, value: { date: "1985-06", precision: "month" } });
    expect(parsePartialDate("1985-06-15")).toEqual({ ok: true, value: { date: "1985-06-15", precision: "day" } });
    expect(parsePartialDate("198506")).toEqual({ ok: true, value: { date: "1985-06", precision: "month" } });
    expect(parsePartialDate("19850615")).toEqual({ ok: true, value: { date: "1985-06-15", precision: "day" } });
    expect(parsePartialDate("1985/06/15")).toEqual({ ok: true, value: { date: "1985-06-15", precision: "day" } });
    expect(parsePartialDate("2000-02-29")).toEqual({ ok: true, value: { date: "2000-02-29", precision: "day" } });
    expect(parsePartialDate("0001-01-01")).toEqual({ ok: true, value: { date: "0001-01-01", precision: "day" } });
    expect(parsePartialDate("0099-12-31")).toEqual({ ok: true, value: { date: "0099-12-31", precision: "day" } });
    expect(parsePartialDate("1985", true)).toEqual({ ok: true, value: { date: "1985", precision: "circa" } });
  });

  it("rejects malformed and impossible calendar dates", () => {
    for (const bad of [
      "85",
      "0000",
      "1985-13",
      "1985-00",
      "1985-02-29",
      "19850229",
      "1985-06/15",
      "1985-04-31",
      "June 1985",
    ]) {
      const res = parsePartialDate(bad);
      expect(res.ok).toBe(false);
    }
  });
});

describe("formatPartialDate", () => {
  it("formats exact and circa values", () => {
    expect(formatPartialDate(null)).toBe("");
    expect(formatPartialDate({ date: "1985", precision: "year" })).toBe("1985");
    expect(formatPartialDate({ date: "1985", precision: "circa" })).toBe("c. 1985");
    expect(formatPartialDate({ date: "1985-06-15", precision: "day" })).toBe("1985-06-15");
  });
});

describe("PartialDateField", () => {
  it("commits valid partial dates and toggles approximate precision", () => {
    const onChange = vi.fn();
    function Harness() {
      const [val, setVal] = React.useState<PartialDateValue>(null);
      return (
        <Field label="Birth date">
          <PartialDateField
            value={val}
            onChange={(next) => {
              setVal(next);
              onChange(next);
            }}
          />
        </Field>
      );
    }
    render(<Harness />);
    const input = screen.getByLabelText("Birth date");
    fireEvent.change(input, { target: { value: "1985-06" } });
    expect(onChange).toHaveBeenLastCalledWith({ date: "1985-06", precision: "month" });

    const checkbox = screen.getByRole("checkbox", { name: "Approximate" });
    fireEvent.click(checkbox);
    expect(onChange).toHaveBeenLastCalledWith({ date: "1985-06", precision: "circa" });

    fireEvent.click(checkbox);
    expect(onChange).toHaveBeenLastCalledWith({ date: "1985-06", precision: "month" });

    fireEvent.change(input, { target: { value: "" } });
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it("reports validation errors to the surrounding Field on blur", () => {
    const onChange = vi.fn();
    render(
      <Field label="Capture date">
        <PartialDateField value={null} onChange={onChange} />
      </Field>,
    );
    const input = screen.getByLabelText("Capture date");
    fireEvent.change(input, { target: { value: "1985-02-29" } });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.blur(input);
    expect(screen.getByText(/not a valid calendar date/i)).toBeInTheDocument();
    expect(input).toHaveAttribute("aria-invalid", "true");

    fireEvent.change(input, { target: { value: "1985-02-28" } });
    expect(screen.queryByText(/not a valid calendar date/i)).not.toBeInTheDocument();
    expect(onChange).toHaveBeenLastCalledWith({ date: "1985-02-28", precision: "day" });
  });

  it("accepts compact YYYYMMDD input while typing and normalises on blur", () => {
    const onChange = vi.fn();
    function Harness() {
      const [val, setVal] = React.useState<PartialDateValue>(null);
      return (
        <Field label="Birth date">
          <PartialDateField
            value={val}
            onChange={(next) => {
              setVal(next);
              onChange(next);
            }}
          />
        </Field>
      );
    }
    render(<Harness />);
    const input = screen.getByLabelText("Birth date") as HTMLInputElement;
    for (const prefix of ["1985", "19850", "198506", "1985061", "19850615"]) {
      fireEvent.change(input, { target: { value: prefix } });
    }
    expect(input.value).toBe("19850615");
    expect(onChange).toHaveBeenLastCalledWith({ date: "1985-06-15", precision: "day" });
    fireEvent.blur(input);
    expect(input.value).toBe("1985-06-15");
  });

  it("hides the approximate checkbox when allowCirca is false", () => {
    render(
      <Field label="Exact date">
        <PartialDateField value={{ date: "1990", precision: "year" }} onChange={() => {}} allowCirca={false} />
      </Field>,
    );
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Exact date")).not.toHaveAttribute("inputmode", "numeric");
  });
});
