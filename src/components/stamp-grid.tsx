import * as React from "react";
import { GridList, GridListItem, ToggleButton, ToggleButtonGroup } from "react-aria-components";
import { Eraser } from "lucide-react";
import { cn } from "../lib/utils";

// A grid you stamp onto (issues #502 and #510): repeating patterns in art, symmetry and copying a shape on a grid in
// maths, weaving in design and technology. One component because they are one gesture: pick a stamp (a colour or a
// shape), press a cell. Shaped that way because:
// - The grid is the app's (`cells`, controlled, `onChange`), because the answer is checked by the server
//   (strata-python `exercises.check_copy` and `check_symmetry`) and the app keeps what the learner has made; the
//   component only reports the next grid.
// - A `mirror` line makes a stamp land twice, on its own cell and on its reflection, and draws the line, so a learner
//   makes a symmetric picture by stamping half of it and sees why it is symmetric. Without it a learner stamps both
//   halves and the app checks them (`check_symmetry`), which is the other way to the same skill.
// - A `target` is shown beside the grid, at its own scale and not stampable, for "copy this onto your grid"; its name
//   is the picture a screen reader describes, row by row, so copying is possible without sight of it.
// - Behaviour is React Aria's `GridList` with `layout="grid"` and `onAction` (as `ChoiceGrid`): arrow keys move across
//   and down, Enter or a press stamps, so 64 cells are one Tab stop. The stamps are a `ToggleButtonGroup` with an
//   eraser, and pressing a cell that already holds the chosen stamp takes it off (so a slip is undone where it was made).
// - Cells are named "Row 2, column 3, star" or "empty"; stamps are drawn by the app (`render`), so the same grid does
//   colour blocks, shapes and woven threads. Theme roles only: the mirror line is `info`, a target has a muted frame.

/** A stamp the learner can choose: an id kept in the grid, a name, and how it is drawn in a cell. */
export type Stamp = { id: string; label: string; render: React.ReactNode };

/** The grid's contents: a row of cells per row, each a stamp id or `null` for empty. */
export type StampCells = readonly (readonly (string | null)[])[];

/** Props of `StampGrid`. */
export type StampGridProps = {
  /** Names the grid: "Your pattern". Required. */
  label: string;
  /** The cells: a stamp id or `null` for each, `rows` by `columns`. The app owns them. */
  cells: StampCells;
  /** The learner stamped (or erased): the new cells, mirrored if `mirror` is set. */
  onChange: (cells: StampCells) => void;
  /** What can be stamped. */
  stamps: readonly Stamp[];
  /** A line the stamps are reflected in: `vertical` is a line down the middle (left and right swap), `horizontal` across it. Default: none. */
  mirror?: "vertical" | "horizontal";
  /** A picture to copy, shown beside the grid and not stampable; same size as `cells`. */
  target?: StampCells;
  /** Names the target; default "To copy". */
  targetLabel?: string;
  /** The round is over: nothing can be stamped. */
  locked?: boolean;
  /** Word for the eraser; default "Rub out". */
  eraserLabel?: string;
  className?: string;
};

const ERASER = "\u0000eraser";

/** Stamp `id` at (row, column) of `cells`, and at its reflection in `mirror`; stamping a cell that already holds `id` clears it. Pure, so a test and a server can use it too. */
export function stampCell(
  cells: StampCells,
  row: number,
  column: number,
  id: string | null,
  mirror?: "vertical" | "horizontal",
): StampCells {
  const rows = cells.length;
  const columns = cells[0]?.length ?? 0;
  if (row < 0 || row >= rows || column < 0 || column >= columns)
    throw new RangeError(`cell (${row}, ${column}) is outside the grid`);
  const next = cells.map((r) => [...r]);
  const value = id !== null && next[row]![column] === id ? null : id;
  next[row]![column] = value;
  if (mirror === "vertical") next[row]![columns - 1 - column] = value;
  if (mirror === "horizontal") next[rows - 1 - row]![column] = value;
  return next;
}

function size(cells: StampCells): { rows: number; columns: number } {
  const columns = cells[0]?.length ?? 0;
  if (cells.length === 0 || columns === 0 || cells.some((r) => r.length !== columns))
    throw new RangeError("a stamp grid needs at least one row and equal rows");
  return { rows: cells.length, columns };
}

function describe(cells: StampCells, stamps: readonly Stamp[]): string {
  const name = (id: string | null) => (id === null ? "empty" : (stamps.find((s) => s.id === id)?.label ?? id));
  return cells.map((r, i) => `Row ${i + 1}: ${r.map(name).join(", ")}`).join(". ");
}

/** A grid you stamp: pick a stamp, press a cell; an optional mirror line reflects each stamp and an optional target is shown to copy. */
export function StampGrid({
  label,
  cells,
  onChange,
  stamps,
  mirror,
  target,
  targetLabel = "To copy",
  locked = false,
  eraserLabel = "Rub out",
  className,
}: StampGridProps) {
  const { rows, columns } = size(cells);
  if (target) {
    const t = size(target);
    if (t.rows !== rows || t.columns !== columns) throw new RangeError("the target must be the same size as the grid");
  }
  const [picked, setChosen] = React.useState<string>(stamps[0]?.id ?? ERASER);
  // A stamp the app has since removed is not kept: fall back to the first one that is there.
  const chosen = picked === ERASER || stamps.some((s) => s.id === picked) ? picked : (stamps[0]?.id ?? ERASER);
  const stampOf = (id: string | null) => stamps.find((s) => s.id === id);
  const cols = { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` };
  const cellName = (r: number, c: number) =>
    `Row ${r + 1}, column ${c + 1}, ${stampOf(cells[r]![c]!)?.label ?? "empty"}`;
  return (
    <div className={cn("flex flex-wrap items-start gap-6", className)}>
      <div className="flex min-w-0 flex-col gap-3">
        <ToggleButtonGroup
          aria-label="Stamps"
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[chosen]}
          onSelectionChange={(keys) => {
            const [key] = [...keys];
            if (key !== undefined) setChosen(String(key));
          }}
          isDisabled={locked}
          className="flex flex-wrap gap-2"
        >
          {stamps.map((s) => (
            <ToggleButton
              key={s.id}
              id={s.id}
              aria-label={s.label}
              className="flex size-12 cursor-pointer items-center justify-center rounded-control border-2 border-border bg-card press selected:border-foreground selected:bg-muted [&>svg]:size-7"
            >
              {s.render}
            </ToggleButton>
          ))}
          <ToggleButton
            id={ERASER}
            aria-label={eraserLabel}
            className="flex size-12 cursor-pointer items-center justify-center rounded-control border-2 border-border bg-card press selected:border-foreground selected:bg-muted"
          >
            <Eraser aria-hidden className="size-6" />
          </ToggleButton>
        </ToggleButtonGroup>
        <div className="relative w-fit">
          <GridList
            aria-label={label}
            layout="grid"
            disabledKeys={locked ? cells.flatMap((r, y) => r.map((_, x) => `${y},${x}`)) : []}
            disabledBehavior="all"
            onAction={(key) => {
              const [y, x] = String(key).split(",").map(Number) as [number, number];
              onChange(stampCell(cells, y, x, chosen === ERASER ? null : chosen, mirror));
            }}
            className="grid w-72 max-w-full gap-1 outline-none"
            style={cols}
          >
            {cells.flatMap((r, y) =>
              r.map((id, x) => (
                <GridListItem
                  key={`${y},${x}`}
                  id={`${y},${x}`}
                  textValue={cellName(y, x)}
                  aria-label={cellName(y, x)}
                  className="flex aspect-square min-w-0 cursor-pointer items-center justify-center rounded-control border border-border bg-card outline-offset-1 transition-state hover:border-primary disabled:cursor-default disabled:hover:border-border [&>svg]:size-3/4"
                >
                  <span aria-hidden className="flex size-full items-center justify-center [&>svg]:size-3/4">
                    {stampOf(id)?.render}
                  </span>
                </GridListItem>
              )),
            )}
          </GridList>
          {mirror && (
            <span
              aria-hidden
              data-mirror={mirror}
              className={cn(
                "pointer-events-none absolute border-dashed border-info",
                mirror === "vertical" ? "inset-y-0 left-1/2 border-l-2" : "inset-x-0 top-1/2 border-t-2",
              )}
            />
          )}
        </div>
      </div>
      {target && (
        <div role="img" aria-label={`${targetLabel}. ${describe(target, stamps)}`} className="flex flex-col gap-1">
          <span aria-hidden className="type-caption text-muted-foreground">
            {targetLabel}
          </span>
          <div
            aria-hidden
            data-target
            className="grid w-36 gap-0.5 rounded-control border border-border p-1"
            style={cols}
          >
            {target.flatMap((r, y) =>
              r.map((id, x) => (
                <span
                  key={`${y},${x}`}
                  className="flex aspect-square items-center justify-center rounded-control bg-muted/40 [&>svg]:size-3/4"
                >
                  {stampOf(id)?.render}
                </span>
              )),
            )}
          </div>
        </div>
      )}
    </div>
  );
}
