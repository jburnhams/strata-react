import type { CalendarDaysStimulus } from "../../src/components/calendar-days";
import type { ComparisonCountItem, ComparisonCountStimulus } from "../../src/components/comparison-count";
import type { InequalitySetStimulus } from "../../src/components/inequality-set";
import type { PositionOrdinalItem, PositionOrdinalStimulus } from "../../src/components/position-ordinal";

// The states the MEP spec audit added, shared by its stories and tests.

const day = (op: string, prompt: string, more: Partial<CalendarDaysStimulus> = {}): CalendarDaysStimulus => ({
  kind: "calendar_days",
  op,
  prompt,
  instruction: prompt,
  open: false,
  calendar: null,
  ask: null,
  unit: null,
  ...more,
});

const group = (id: string, items: number, more: Partial<ComparisonCountItem> = {}): ComparisonCountItem => ({
  id,
  label: id,
  items,
  magnitude: null,
  attributes: {},
  ...more,
});

const compare = (
  op: ComparisonCountStimulus["op"],
  prompt: string,
  scene: ComparisonCountItem[],
  more: Partial<ComparisonCountStimulus> = {},
): ComparisonCountStimulus => ({
  kind: "comparison_count",
  op,
  scene,
  prompt,
  instruction: prompt,
  dimension: "count",
  ids: scene.map((s) => s.id),
  difference: false,
  signs: [],
  ...more,
});

const person = (id: string, col: number, more: Partial<PositionOrdinalItem> = {}): PositionOrdinalItem => ({
  id,
  name: id.toUpperCase(),
  kind: "person",
  row: 0,
  col,
  region: null,
  facing: null,
  ...more,
});

const line = (prompt: string, more: Partial<PositionOrdinalStimulus> = {}): PositionOrdinalStimulus => ({
  kind: "position_ordinal",
  op: "nth",
  layout: "line",
  items: ["a", "b", "c", "d"].map((id, i) => person(id, i)),
  prompt,
  instruction: prompt,
  answer: "ids",
  regions: false,
  multiple: false,
  front: null,
  frame: "viewer",
  colours: [],
  hide_after_s: null,
  ask: { from: "right", ref: [], direction: null, filter: null, picks: [] },
  ...more,
});

const unknown = (
  prompt: Partial<InequalitySetStimulus>,
  input: "type" | "count" = "type",
  coloured = false,
): InequalitySetStimulus => ({
  kind: "inequality_set",
  mode: "any",
  vars: [{ name: "a", input, min: 0, max: 10, coloured }],
  constraints: [{ left: "a", op: "<", right: 4 }],
  ...prompt,
});

export const audit = {
  wrap: day("relative", "Today is Saturday. What day is the day after tomorrow?", {
    wheel: { highlight: "Saturday" },
    walk: { unit: "day", from: 5, by: 2 },
  }),
  months: day("month_ordinal", "What is the 4th month of the year?", { walk: { unit: "month", from: 0, by: 3 } }),
  span: day("span", "How many days are between 3 June and 8 June?", {
    ask: "days_between",
    calendar: { view: "month", year: 2018, marks: ["2018-06-03", "2018-06-08"] },
    walk: { unit: "date", after: "2018-06-03", upto: "2018-06-08", inclusive: false },
  }),
  year: day("month_facts", "How many days are in February?", {
    ask: "days_in_february",
    calendar: { view: "year", year: 2018, marks: [] },
  }),
  weekend: day("weekday_nth", "Which days are the weekend?", { ask: "weekend" }),
  order: day("order", "Put these in order.", { items: ["Wednesday", "Monday", "Tuesday"] }),
  total: compare("total", "How many more make 8?", [group("ball", 3), group("duck", 2)], { target: 8 }),
  compare: compare("compare", "Which has more?", [group("apple", 5), group("fish", 3)], {
    ids: [["apple"], ["fish"]],
    difference: true,
  }),
  signs: compare("signs", "Put a true sign in the box.", [group("boat", 3), group("car", 5)], {
    signs: ["<", ">", "="],
  }),
  lengths: compare(
    "extreme",
    "Which is the longest?",
    [
      group("pencil", 0, { items: null, magnitude: { length: 50 } }),
      group("ribbon", 0, { items: null, magnitude: { length: 80 } }),
    ],
    { dimension: "length" },
  ),
  make: compare("make", "Make a set with fewer than 5.", [group("ball", 3), group("duck", 6)], {
    ids: ["ball"],
    target: 5,
  }),
  match: compare("match", "Join the groups that have the same number.", [
    group("ball", 3),
    group("duck", 3),
    group("fish", 2),
  ]),
  colours: compare("count", "How many of these are red?", [group("ball", 3, { attributes: { colour: "red" } })]),
  nth: line("Which one is second from the right?"),
  hands: line("Who is on A's left? Use their own left and right.", {
    op: "relative",
    frame: "subject",
    items: [person("a", 1, { facing: "front" }), person("b", 0)],
    ask: { from: null, ref: ["a"], direction: "left", filter: null, picks: [] },
  }),
  lessThan: unknown({}),
  balance: unknown({ scene: "balance" }),
  all: {
    kind: "inequality_set",
    mode: "all",
    vars: [{ name: "n", input: "choose", min: 0, max: 20 }],
    constraints: [
      { left: 9, op: "<", right: "n" },
      { left: "n", op: "<", right: 13 },
    ],
    domain: { min: 0, max: 20 },
  } satisfies InequalitySetStimulus,
  pots: unknown({ scene: "pots" }, "count"),
  ovals: unknown({ scene: "ovals" }, "count"),
  colouring: unknown({}, "count", true),
};
