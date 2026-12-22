import { Check } from "lucide-react";
import * as React from "react";
import { Button as AriaButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { verdictSentence } from "../lib/verdict";
import { Button } from "./button";
import type { ExerciseVerdict } from "./exercise-board";
import { SayAgain } from "./say-again";
import { useDraft } from "./use-draft";
import { usePickPlace } from "./use-pick-place";

// Days, months, seasons and dates against a date the question states (`strata.maths.calendar_days@1`). It draws the
// calendar and reports what was chosen; it never judges and never reads the device's date. Shaped that way because:
// - Weeks start on Monday and every calendar date is worked in UTC, so no time zone moves a day.
// - Every answer is a tap on a day, a month or a number: nothing is typed, so a spelling is never marked wrong, and a
//   birth date is never asked (the open questions take a month only).
// - Seasons are two taps or a drag (`usePickPlace`), the gesture every board here uses.
// - Buttons are at least 48 px; a month's seven columns fit a 390 px screen.

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;
const SEASONS = ["winter", "spring", "summer", "autumn"] as const;

/** `strata.maths.calendar_days@1` stimulus payload. */
export type CalendarDaysStimulus = {
  kind: "calendar_days";
  op: string;
  prompt: string;
  instruction: string;
  open: boolean;
  calendar: {
    view: "week_strip" | "month" | "year" | "month_strip";
    year: number;
    marks: readonly string[];
    start?: string;
    weeks?: number;
  } | null;
  ask: string | null;
  unit: "months" | "years" | null;
  wheel?: { highlight: string | null };
  items?: readonly string[];
};

/** One interaction with a calendar board. */
export type CalendarEvent = {
  t: number;
  input: "touch" | "pen";
  type: "select" | "place" | "clear" | "submit";
  value: string;
  target?: string;
};

/** `strata.maths.calendar_days@1` response: `answer` depends on `op`. */
export type CalendarDaysResponse = { answer: unknown; events: CalendarEvent[] };

/** Monday-first weeks of a month, `null` where the week is outside it. */
export function monthWeeks(year: number, month: number): (number | null)[][] {
  const length = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const lead = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;
  const cells: (number | null)[] = [...Array<null>(lead).fill(null)];
  for (let d = 1; d <= length; d++) cells.push(d);
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}

const CHIP =
  "press min-h-(--control-h-touch) min-w-(--control-h-touch) cursor-pointer rounded-control border border-border bg-card px-3 type-label disabled:cursor-default";
const ON = "border-2 border-primary bg-info-subtle";

function Chip({
  on = false,
  label,
  disabled,
  onClick,
  children,
}: {
  on?: boolean;
  label?: string;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <AriaButton
      aria-pressed={on}
      aria-label={label}
      isDisabled={disabled}
      onPress={onClick}
      className={cn(CHIP, on && ON)}
    >
      {children}
    </AriaButton>
  );
}

function Month({
  year,
  month,
  marks,
  chosen,
  onDay,
  disabled,
}: {
  year: number;
  month: number;
  marks: readonly string[];
  chosen: number | null;
  onDay?: (day: number) => void;
  disabled: boolean;
}) {
  const iso = (d: number) => `${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  return (
    <table
      aria-label={`${MONTHS[month - 1]} ${year}`}
      className="w-full max-w-sm table-fixed border-separate border-spacing-0.5"
    >
      <caption className="type-heading">
        {MONTHS[month - 1]} {year}
      </caption>
      <thead>
        <tr>
          {WEEKDAYS.map((d) => (
            <th key={d} scope="col" abbr={d} className="type-caption">
              {d.slice(0, 3)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {monthWeeks(year, month).map((week, w) => (
          <tr key={w}>
            {week.map((day, i) => {
              if (day === null) return <td key={i} />;
              const marked = marks.includes(iso(day));
              const name = `${day} ${MONTHS[month - 1]}${marked ? ", marked" : ""}`;
              const cls = cn(
                "flex h-(--control-h-touch) w-full items-center justify-center rounded-control tabular-nums",
                marked && "border-2 border-primary bg-info-subtle type-title",
                chosen === day && "ring-2 ring-ring",
              );
              return (
                <td key={i}>
                  {onDay ? (
                    <AriaButton
                      aria-label={name}
                      aria-pressed={chosen === day}
                      isDisabled={disabled}
                      onClick={() => onDay(day)}
                      className={cn(cls, "press cursor-pointer")}
                    >
                      {day}
                    </AriaButton>
                  ) : (
                    <span aria-label={marked ? name : undefined} data-marked={marked || undefined} className={cls}>
                      {day}
                    </span>
                  )}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function WeekStrip({ start, days, marks }: { start: string; days: number; marks: readonly string[] }) {
  const first = Date.parse(`${start}T00:00:00Z`);
  return (
    <ol aria-label="Days" className="grid w-full max-w-sm grid-cols-7 gap-0.5">
      {Array.from({ length: days }, (_, i) => {
        const date = new Date(first + i * 86400000);
        const iso = date.toISOString().slice(0, 10);
        const weekday = WEEKDAYS[(date.getUTCDay() + 6) % 7]!;
        const marked = marks.includes(iso);
        return (
          <li
            key={iso}
            aria-label={`${weekday} ${date.getUTCDate()}${marked ? ", marked" : ""}`}
            className={cn(
              "grid min-h-(--control-h-touch) justify-items-center rounded-control border border-border",
              marked && "border-2 border-primary bg-info-subtle",
            )}
          >
            <span className="type-caption">{weekday.slice(0, 2)}</span>
            <span className="tabular-nums">{date.getUTCDate()}</span>
          </li>
        );
      })}
    </ol>
  );
}

function NumberPad({
  value,
  onValue,
  label,
  disabled,
}: {
  value: number | null;
  onValue: (n: number | null) => void;
  label: string;
  disabled: boolean;
}) {
  return (
    <div role="group" aria-label={label} className="grid justify-items-center gap-2">
      <output
        aria-label={`${label} answer`}
        className="min-h-10 min-w-20 rounded-control border-2 border-dashed border-foreground text-center type-title tabular-nums"
      >
        {value ?? "?"}
      </output>
      <div className="grid grid-cols-5 gap-1">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((d) => (
          <Chip
            key={d}
            disabled={disabled}
            label={`${label} ${d}`}
            onClick={() => {
              const next = (value ?? 0) * 10 + d;
              onValue(next > 99999 ? value : next);
            }}
          >
            {d}
          </Chip>
        ))}
      </div>
      <Chip disabled={disabled} label={`Clear ${label}`} onClick={() => onValue(null)}>
        Clear
      </Chip>
    </div>
  );
}

function Toggles({
  names,
  values,
  chosen,
  onPick,
  label,
  disabled,
}: {
  names: readonly string[];
  values: readonly unknown[];
  chosen: (v: unknown) => boolean;
  onPick: (i: number) => void;
  label: string;
  disabled: boolean;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap justify-center gap-1">
      {names.map((name, i) => (
        <Chip
          key={name}
          on={chosen(values[i])}
          disabled={disabled}
          label={`${label} ${name}`}
          onClick={() => onPick(i)}
        >
          {name}
        </Chip>
      ))}
    </div>
  );
}

/** Props of `CalendarDaysBoard`. */
export type CalendarDaysBoardProps = {
  stimulus: CalendarDaysStimulus;
  value?: CalendarDaysResponse;
  onChange?: (next: CalendarDaysResponse) => void;
  onSubmit?: (response: CalendarDaysResponse) => void;
  verdict?: ExerciseVerdict | null;
  disabled?: boolean;
  label?: string;
  className?: string;
};

const MONTH_NUMBERS = MONTHS.map((_, i) => i + 1);

function Question({
  stimulus,
  value,
  onChange,
  onSubmit,
  verdict,
  disabled = false,
  label = "Calendar question",
  className,
}: CalendarDaysBoardProps) {
  const [response, setResponse] = useDraft<CalendarDaysResponse>(value, () => ({ answer: null, events: [] }), onChange);
  const started = React.useRef<number | null>(null);
  const pointer = React.useRef<"touch" | "pen">("touch");
  const answer = response.answer;
  const off = disabled || !!verdict;
  const report = (next: unknown, type: CalendarEvent["type"], said: string, target?: string) => {
    const now = Date.now();
    started.current ??= now;
    const event: CalendarEvent = { t: now - started.current, input: pointer.current, type, value: said };
    if (target) event.target = target;
    setResponse({ answer: next, events: [...response.events, event].slice(-200) });
  };
  const pick = (next: unknown, said: unknown = next) => report(next, "select", JSON.stringify(said));
  const set = (values: number[], n: number) =>
    values.includes(n) ? values.filter((v) => v !== n) : [...values, n].sort((a, b) => a - b);
  const map = (answer ?? {}) as Record<string, unknown>;
  const list = Array.isArray(answer) ? (answer as unknown[]) : [];
  const number = typeof answer === "number" ? answer : null;
  const { op, ask, calendar } = stimulus;

  const pp = usePickPlace({
    locked: off,
    accepts: () => true,
    onDrop: (month, season) => {
      const next: Record<string, number[]> = {};
      for (const s of SEASONS) next[s] = ((map[s] as number[]) ?? []).filter((m) => m !== Number(month));
      next[season] = [...next[season]!, Number(month)].sort((a, b) => a - b);
      report(next, "place", month, season);
    },
  });

  let input: React.ReactNode;
  const monthButtons = (selected: (m: number) => boolean, choose: (m: number) => void, name = "Month") => (
    <Toggles
      label={name}
      names={MONTHS}
      values={MONTH_NUMBERS}
      chosen={(v) => selected(v as number)}
      onPick={(i) => choose(i + 1)}
      disabled={off}
    />
  );
  const dayButtons = (selected: string | undefined, choose: (d: string) => void) => (
    <Toggles
      label="Day"
      names={WEEKDAYS}
      values={WEEKDAYS}
      chosen={(v) => v === selected}
      onPick={(i) => choose(WEEKDAYS[i]!)}
      disabled={off}
    />
  );

  if (op === "weekday_nth" || op === "relative") {
    input = dayButtons(answer as string, (d) => pick(d));
  } else if (op === "read_date" && calendar) {
    const date = map.date as { day: number; month: number; year: number } | undefined;
    const month = Number((calendar.marks[0] ?? `${calendar.year}-01`).slice(5, 7));
    input = (
      <>
        <Month
          year={calendar.year}
          month={month}
          marks={calendar.marks}
          chosen={date?.day ?? null}
          disabled={off}
          onDay={(day) => pick({ ...map, date: { day, month, year: calendar.year } }, day)}
        />
        {dayButtons(map.weekday as string | undefined, (d) => pick({ ...map, weekday: d }, d))}
      </>
    );
  } else if (op === "numeric_date") {
    const parts = map as Partial<Record<"day" | "month" | "year", number>>;
    input = (["day", "month", "year"] as const).map((part) => (
      <NumberPad
        key={part}
        label={part[0]!.toUpperCase() + part.slice(1)}
        value={parts[part] ?? null}
        disabled={off}
        onValue={(n) => pick({ ...parts, [part]: n }, n)}
      />
    ));
  } else if (op === "own_month" || (op === "month_ordinal" && ask !== "number")) {
    input = monthButtons(
      (m) => answer === MONTHS[m - 1],
      (m) => pick(MONTHS[m - 1]),
    );
  } else if (op === "month_facts" && ask === "starting_with") {
    input = monthButtons(
      (m) => list.includes(m),
      (m) => pick(set(list as number[], m), m),
    );
  } else if (op === "season_of" && ask === "season") {
    input = (
      <Toggles
        label="Season"
        names={SEASONS}
        values={SEASONS}
        chosen={(v) => v === answer}
        onPick={(i) => pick(SEASONS[i]!)}
        disabled={off}
      />
    );
  } else if (op === "season_of") {
    const placed = new Set(SEASONS.flatMap((s) => (map[s] as number[] | undefined) ?? []));
    input = (
      <>
        <div role="group" aria-label="Months to place" className="flex flex-wrap justify-center gap-1">
          {MONTHS.map((name, i) =>
            placed.has(i + 1) ? null : (
              <AriaButton
                key={name}
                {...pp.source(String(i + 1))}
                aria-pressed={pp.held === String(i + 1)}
                isDisabled={off}
                className={cn(CHIP, "touch-none", pp.held === String(i + 1) && ON)}
              >
                {name}
              </AriaButton>
            ),
          )}
        </div>
        <div className="grid w-full grid-cols-2 gap-2">
          {SEASONS.map((season) => {
            const t = pp.target(season);
            const months = (map[season] as number[] | undefined) ?? [];
            return (
              <div
                key={season}
                role="group"
                aria-label={season}
                className="grid content-start gap-1 rounded-surface border border-border p-2"
              >
                <AriaButton
                  ref={t.ref}
                  onClick={t.onClick}
                  isDisabled={off}
                  data-over={t["data-over"]}
                  aria-label={`Put in ${season}`}
                  className={cn(CHIP, "data-[over]:ring-4 data-[over]:ring-primary")}
                >
                  {season}
                </AriaButton>
                {months.map((m) => (
                  <Chip
                    key={m}
                    disabled={off}
                    label={`Take ${MONTHS[m - 1]} out of ${season}`}
                    onClick={() =>
                      report({ ...map, [season]: months.filter((x) => x !== m) }, "clear", String(m), season)
                    }
                  >
                    {MONTHS[m - 1]}
                  </Chip>
                ))}
              </div>
            );
          })}
        </div>
      </>
    );
  } else if (op === "group_by_length") {
    const shortest = (map.shortest ?? {}) as { days?: number | null; months?: number[] };
    input = (
      <>
        {(["31", "30"] as const).map((key) => (
          <div key={key} className="grid justify-items-center gap-1">
            <p className="type-label">Months with {key} days</p>
            {monthButtons(
              (m) => ((map[key] as number[] | undefined) ?? []).includes(m),
              (m) => pick({ ...map, [key]: set((map[key] as number[] | undefined) ?? [], m) }, m),
              `${key} days`,
            )}
          </div>
        ))}
        <p className="type-label">The shortest month</p>
        {monthButtons(
          (m) => (shortest.months ?? []).includes(m),
          (m) => pick({ ...map, shortest: { ...shortest, months: [m] } }, m),
          "Shortest",
        )}
        <NumberPad
          label="Days in it"
          value={shortest.days ?? null}
          disabled={off}
          onValue={(n) => pick({ ...map, shortest: { ...shortest, days: n } }, n)}
        />
      </>
    );
  } else if (op === "order") {
    const items = stimulus.items ?? [];
    input = (
      <>
        <ol aria-label="Your order" className="flex min-h-(--control-h-touch) flex-wrap justify-center gap-1">
          {(list as string[]).map((n) => (
            <li key={n} className={cn(CHIP, "flex items-center")}>
              {n}
            </li>
          ))}
        </ol>
        <div role="group" aria-label="Put next" className="flex flex-wrap justify-center gap-1">
          {items
            .filter((n) => !list.includes(n))
            .map((n) => (
              <Chip key={n} disabled={off} onClick={() => pick([...list, n], n)}>
                {n}
              </Chip>
            ))}
        </div>
        <Chip disabled={off || list.length === 0} onClick={() => report(list.slice(0, -1), "clear", "last")}>
          Undo
        </Chip>
      </>
    );
  } else {
    const word = op === "month_ordinal" ? "Month number" : "Number";
    input = <NumberPad label={word} value={number} disabled={off} onValue={(n) => pick(n)} />;
  }

  const marks = calendar?.marks ?? [];
  return (
    <section
      aria-label={label}
      onPointerDownCapture={(e) => (pointer.current = e.pointerType === "pen" ? "pen" : "touch")}
      className={cn("grid min-w-0 justify-items-center gap-4", className)}
    >
      <div className="flex items-center gap-2">
        <p className="type-heading">{stimulus.prompt}</p>
        <SayAgain text={stimulus.prompt} />
      </div>
      {stimulus.wheel?.highlight && (
        <ul aria-label="Days of the week" className="flex flex-wrap justify-center gap-1">
          {WEEKDAYS.map((d) => (
            <li
              key={d}
              aria-current={d === stimulus.wheel!.highlight ? "date" : undefined}
              className={cn(
                "rounded-pill border border-border px-2 py-1 type-caption",
                d === stimulus.wheel!.highlight && ON,
              )}
            >
              {d}
            </li>
          ))}
        </ul>
      )}
      {calendar && calendar.view === "week_strip" && (
        <WeekStrip
          start={calendar.start ?? marks[0] ?? `${calendar.year}-01-01`}
          days={7 * (calendar.weeks ?? 1)}
          marks={marks}
        />
      )}
      {calendar &&
        op !== "read_date" &&
        calendar.view === "month" &&
        [...new Set(marks.map((m) => Number(m.slice(5, 7))))].map((m) => (
          <Month key={m} year={calendar.year} month={m} marks={marks} chosen={null} disabled />
        ))}
      {calendar && (calendar.view === "year" || calendar.view === "month_strip") && (
        <ol aria-label={`${calendar.year}`} className="flex flex-wrap justify-center gap-1">
          {MONTHS.map((m) => (
            <li key={m} className="rounded-control border border-border px-2 py-1 type-caption">
              {m}
            </li>
          ))}
        </ol>
      )}
      {input}
      {verdict && <p role="status">{verdictSentence(verdict)}</p>}
      {onSubmit && (
        <Button variant="default" size="lg" disabled={off || answer === null} onPress={() => onSubmit(response)}>
          <Check aria-hidden />
          Check
        </Button>
      )}
    </section>
  );
}

/** A calendar question: tap days, months, names or digits to answer. */
export function CalendarDaysBoard(props: CalendarDaysBoardProps) {
  // Keyed by the question: the draft and what is picked up must not carry into the next one.
  return <Question key={JSON.stringify(props.stimulus)} {...props} />;
}
