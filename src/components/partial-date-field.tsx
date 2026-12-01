import * as React from "react";
import { cn } from "../lib/utils";
import { Checkbox } from "./checkbox";
import { Input, useFieldControl } from "./field";

// A date whose exact day is not always known (a person's birth year, a scanned print from "June 1985",
// a VHS tape from "c. 1994"). React Aria's DateField requires a full calendar date (year, month and day)
// and cannot hold "1985" or "1985-06" without inventing missing parts, so this composes our native Input
// (which wires Field's id, aria-describedby and aria-invalid) with Checkbox for "Approximate".

/** How precise a partial date is: `circa` marks any YYYY, YYYY-MM or YYYY-MM-DD value as approximate. */
export type PartialDatePrecision = "day" | "month" | "year" | "circa";

/** A partial ISO date (`YYYY`, `YYYY-MM`, or `YYYY-MM-DD`) paired with its precision, or `null` when unknown. */
export type PartialDateValue = {
  date: string;
  precision: PartialDatePrecision;
} | null;

/** Result of parsing a partial date string. */
export type PartialDateParseResult = { ok: true; value: PartialDateValue } | { ok: false; error: string };

const PARTIAL_DATE_RE = /^(\d{4})(?:([-/.])(\d{2})(?:\2(\d{2}))?|(\d{2})(\d{2})?)?$/;

/** Parse and validate a partial ISO date (`YYYY`, `YYYY-MM`, `YYYY-MM-DD`, or compact `YYYYMM`/`YYYYMMDD`), checking calendar month and day limits and returning canonical hyphenated ISO format. */
export function parsePartialDate(raw: string, circa = false): PartialDateParseResult {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: null };
  const m = PARTIAL_DATE_RE.exec(trimmed);
  if (!m) {
    return { ok: false, error: "Use YYYY, YYYY-MM, YYYY-MM-DD or YYYYMMDD (for example 1985 or 1985-06-15)." };
  }
  const yearStr = m[1];
  const monthStr = m[3] ?? m[5];
  const dayStr = m[4] ?? m[6];
  const year = Number(yearStr);
  if (year < 1 || year > 9999) {
    return { ok: false, error: "Enter a four-digit year between 0001 and 9999." };
  }
  let canonical = yearStr;
  let inferred: "year" | "month" | "day" = "year";
  if (monthStr !== undefined) {
    const month = Number(monthStr);
    if (month < 1 || month > 12) {
      return { ok: false, error: "Month must be between 01 and 12." };
    }
    canonical = `${yearStr}-${monthStr}`;
    inferred = "month";
    if (dayStr !== undefined) {
      const day = Number(dayStr);
      // setUTCFullYear avoids Date.UTC mapping years 0-99 to 1900-1999.
      const check = new Date(0);
      check.setUTCFullYear(year, month - 1, day);
      if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
        return { ok: false, error: `${canonical}-${dayStr} is not a valid calendar date.` };
      }
      canonical = `${canonical}-${dayStr}`;
      inferred = "day";
    }
  }
  return { ok: true, value: { date: canonical, precision: circa ? "circa" : inferred } };
}

/** Format a partial date for display (prefixes `circa` dates with `c. `). */
export function formatPartialDate(value: PartialDateValue): string {
  if (!value) return "";
  return value.precision === "circa" ? `c. ${value.date}` : value.date;
}

export type PartialDateFieldProps = {
  /** Current partial date, or `null` when unknown. */
  value: PartialDateValue;
  /** Called whenever a valid date or cleared value is committed. */
  onChange: (value: PartialDateValue) => void;
  /** Placeholder text shown when empty. Defaults to `"YYYY, YYYY-MM or YYYY-MM-DD"`. */
  placeholder?: string;
  /** Allow marking the date as approximate (`circa`). Defaults to `true`. */
  allowCirca?: boolean;
  /** Label for the approximate toggle. Defaults to `"Approximate"`. */
  circaLabel?: string;
  /** Disable both the text input and approximate toggle. */
  disabled?: boolean;
  className?: string;
};

/** Input for an uncertain or partial ISO date (`YYYY`, `YYYY-MM`, `YYYY-MM-DD`) with an optional approximate toggle. Wrap in `Field`. */
export function PartialDateField({
  value,
  onChange,
  placeholder = "YYYY, YYYY-MM or YYYY-MM-DD",
  allowCirca = true,
  circaLabel = "Approximate",
  disabled = false,
  className,
}: PartialDateFieldProps) {
  const { report } = useFieldControl();
  const [draft, setDraft] = React.useState(value?.date ?? "");
  const [circa, setCirca] = React.useState(value?.precision === "circa");
  const lastCommitted = React.useRef<{ date?: string; precision?: PartialDatePrecision }>({
    date: value?.date,
    precision: value?.precision,
  });

  // Sync external changes (e.g. switching to another person or resetting a form) without clobbering
  // an in-progress compact draft like "198506" -> "19850615" after our own onChange commit.
  React.useEffect(() => {
    if (value?.date === lastCommitted.current.date && value?.precision === lastCommitted.current.precision) {
      return;
    }
    lastCommitted.current = { date: value?.date, precision: value?.precision };
    setDraft(value?.date ?? "");
    setCirca(value?.precision === "circa");
    report(undefined);
  }, [value?.date, value?.precision, report]);

  const commit = (nextDraft: string, nextCirca: boolean, showError: boolean, normalizeDraft = false) => {
    const parsed = parsePartialDate(nextDraft, allowCirca && nextCirca);
    if (parsed.ok) {
      report(undefined);
      lastCommitted.current = { date: parsed.value?.date, precision: parsed.value?.precision };
      if (normalizeDraft) setDraft(parsed.value?.date ?? "");
      onChange(parsed.value);
    } else if (showError) {
      report(parsed.error);
    }
  };

  return (
    <div className={cn("flex flex-wrap items-center gap-3", className)}>
      <Input
        value={draft}
        disabled={disabled}
        placeholder={placeholder}
        className="min-w-44 flex-1 tabular-nums"
        onChange={(e) => {
          const next = e.target.value;
          setDraft(next);
          commit(next, circa, false);
        }}
        onBlur={() => commit(draft, circa, true, true)}
      />
      {allowCirca && (
        <Checkbox
          label={circaLabel}
          checked={circa}
          disabled={disabled}
          onCheckedChange={(checked) => {
            setCirca(checked);
            commit(draft, checked, Boolean(draft.trim()));
          }}
        />
      )}
    </div>
  );
}
