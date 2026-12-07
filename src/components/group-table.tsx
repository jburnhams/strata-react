import { DataTable, type Column } from "./data-table";
import { Field, NativeSelect } from "./field";

// A breakdown of counted things by one or two of their attributes (cloud spend by app, by model and by request size; errors by
// route and by day), with the totals per group (strata-models' Cloud APIs page, which hand-wrote the same two selects and the
// same table three times). Shaped that way because the grouping is a choice a person makes while looking, so it is a control the
// screen can keep in the URL (`by` and `onByChange`), not a sort of the rows, and the groups themselves come from the server or the
// app, already counted (strata-python's `groups.aggregate` does that for Python apps). The table is a `DataTable`: sorting, the
// numbers right-aligned with tabular figures, and the same empty and missing words as everywhere else. Nothing here does arithmetic
// on the values; an aggregate the server cannot give is a `null`, which prints the en dash.

/** One grouping the person can choose: `key` is the attribute's name in each group row. */
export type GroupDimension = { key: string; label: string };

/** One figure per group, printed with `format`; a figure with no value is `null` and prints the en dash. */
export type GroupMeasure = { key: string; header: string; format: (value: number) => string };

/** One group: its dimension values (text) and its measures (numbers). */
export type GroupRow = Record<string, string | number | null>;

/** The chosen attributes: one, or two where the second splits the first ("Model, then day"). Never none, never three. */
export type GroupBy = readonly [string] | readonly [string, string];

/** Props of `GroupTable`. */
export type GroupTableProps = {
  /** Names the table for screen readers (what is being counted). */
  caption: string;
  /** Every attribute the groups can be made by. */
  dimensions: readonly GroupDimension[];
  /** The chosen attributes. */
  by: GroupBy;
  /** Called with the new choice; the screen keeps it in the URL. */
  onByChange: (by: GroupBy) => void;
  /** Keep the table's sort in this URL search parameter (as `DataTable`'s `sortParam`). Without it the sort is kept in the table only. */
  sortParam?: string;
  /** The groups, one row each, already counted. */
  groups: readonly GroupRow[];
  /** The figures after the group columns, in order. */
  measures: readonly GroupMeasure[];
};

/** A breakdown table with "Group by" and "then by" choices above it. */
export function GroupTable({ caption, dimensions, by, onByChange, groups, measures, sortParam }: GroupTableProps) {
  const keys: readonly string[] = by;
  const first = keys[0] ?? dimensions[0]?.key ?? "";
  const second = keys[1] ?? "";
  const label = (key: string) => dimensions.find((d) => d.key === key)?.label ?? key;
  const columns: Column<GroupRow>[] = [
    ...keys.map<Column<GroupRow>>((key) => ({
      key,
      header: label(key),
      cell: (row) => (row[key] === null || row[key] === undefined ? "–" : String(row[key])),
      value: (row) => row[key],
    })),
    ...measures.map<Column<GroupRow>>((m) => ({
      key: m.key,
      header: m.header,
      numeric: true,
      cell: (row) => (typeof row[m.key] === "number" ? m.format(row[m.key] as number) : "–"),
      value: (row) => row[m.key],
    })),
  ];
  // A missing value and an empty text are two different keys ("-" against "="), so two groups never share a row. No quotes: the key is
  // also an id that React Aria looks up with a selector.
  const rowKey = (row: GroupRow) =>
    keys.map((k) => (row[k] === null || row[k] === undefined ? "-" : `=${row[k]}`)).join("\u001f");
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-4">
        <Field label="Group by">
          <NativeSelect value={first} onChange={(e) => onByChange([e.target.value] as const)}>
            {dimensions.map((d) => (
              <option key={d.key} value={d.key}>
                {d.label}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Then by">
          <NativeSelect
            value={second}
            onChange={(e) => onByChange(e.target.value ? ([first, e.target.value] as const) : ([first] as const))}
          >
            <option value="">Nothing</option>
            {dimensions
              .filter((d) => d.key !== first)
              .map((d) => (
                <option key={d.key} value={d.key}>
                  {d.label}
                </option>
              ))}
          </NativeSelect>
        </Field>
      </div>
      <DataTable
        caption={caption}
        columns={columns}
        rows={[...groups]}
        rowKey={rowKey}
        initialSort={{ key: measures[0]?.key ?? first, dir: "descending" }}
        sortParam={sortParam}
      />
    </div>
  );
}
