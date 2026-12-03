import * as React from "react";
import { ArrowRight, ArrowUp } from "lucide-react";
import { ToggleButton } from "react-aria-components";
import { useSearchParam } from "../lib/search-param";
import { format } from "../lib/format";
import { cn } from "../lib/utils";
import { Disclosure } from "./disclosure";

// A survey landscape: items placed in an n by m grid of ordinal levels on two axes, counts per cell, one cell marked as
// the target (issue #466, from agent-design's Quadrant.tsx, a Gartner-style placement of products by "ability to
// execute" and "completeness of vision"). Shaped that way because a quadrant chart drawn with dots at (x, y) pretends
// to a precision the placement does not have, and its labels collide:
// - The axes are ordinal levels (`Low`, `Medium`, `High`…), not numbers, and an item belongs to a cell. Nothing is
//   plotted at a coordinate, so nothing overlaps: a cell lists its items (up to `maxLabels`, then "+ n more") and
//   always says how many it holds, so the count is the whole truth even when the names do not fit.
// - The target cell (where the sentence around the chart says the answer is) is marked with a ring and the word
//   "Target", not a colour alone.
// - A cell is a real toggle button (a React Aria `ToggleButton`): a click or Enter/Space selects it, the arrow keys move
//   between cells, and the selected cell's items are listed under the grid in full. The selection is controlled
//   (`selected`, `onSelect`), or kept in the URL with `param` (`useSearchParam`, written "x:y" in level ids), so a
//   linked page opens on the same cell.
// - The same placement is a count table (`Disclosure` below the grid), for the reader who wants numbers or a screen
//   reader that prefers a table, and the grid is its own mobile fallback: below `sm` the cells stack in one column, each
//   saying its own levels, and empty cells drop out.
// The high end of the vertical axis is at the top and of the horizontal axis at the right, as in a chart.

/** One level of an ordinal axis. */
export type LandscapeLevel = { id: string; label: string };

/** An item placed in a cell. */
export type LandscapeItem = { id: string; label: string; x: string; y: string };

/** A cell, by the ids of its levels. */
export type LandscapeCell = { x: string; y: string };

/** Props of `Landscape`. */
export type LandscapeProps = {
  /** Names the chart. */
  label: string;
  /** The horizontal axis: its name and its levels from low (left) to high (right). */
  xAxis: { label: string; levels: readonly LandscapeLevel[] };
  /** The vertical axis: its name and its levels from low (bottom) to high (top). */
  yAxis: { label: string; levels: readonly LandscapeLevel[] };
  /** The items, each in the cell its `x` and `y` level ids name. */
  items: readonly LandscapeItem[];
  /** The cell the chart is about, marked with a ring and the word "Target". */
  target?: LandscapeCell;
  /** The selected cell (controlled); `null` for none. */
  selected?: LandscapeCell | null;
  /** Called with the picked cell, or `null` when it is picked again. */
  onSelect?: (cell: LandscapeCell | null) => void;
  /** Keep the selection in this URL search parameter, as "x:y". Needs a React Router context. */
  param?: string;
  /** Item names shown in a cell before "+ n more"; 3 by default. */
  maxLabels?: number;
  className?: string;
};

const key = (c: LandscapeCell) => `${c.x}:${c.y}`;

/** A selection as written in the URL: "x:y". */
export const serialiseCell = key;

/** Reads a cell from its URL form, or `undefined` when it is not one. */
export function parseCell(value: string | null): LandscapeCell | undefined {
  const [x, y, extra] = (value ?? "").split(":");
  return x && y && extra === undefined ? { x, y } : undefined;
}

/** Items placed in an ordinal grid with counts per cell, a target cell, selection by click or keyboard (optionally in the URL) and the same placement as a count table. */
export function Landscape({ param, ...props }: LandscapeProps) {
  return param ? <UrlLandscape param={param} {...props} /> : <LandscapeView {...props} />;
}

function UrlLandscape({ param, onSelect, ...props }: LandscapeProps & { param: string }) {
  const [raw, setRaw] = useSearchParam<string>(param, { default: "", parse: (v) => parseCell(v) !== undefined });
  return (
    <LandscapeView
      {...props}
      selected={parseCell(raw) ?? null}
      onSelect={(cell) => {
        setRaw(cell ? key(cell) : null);
        onSelect?.(cell);
      }}
    />
  );
}

function LandscapeView({
  label,
  xAxis,
  yAxis,
  items,
  target,
  selected: controlled,
  onSelect,
  maxLabels = 3,
  className,
}: Omit<LandscapeProps, "param">) {
  const ids = (levels: readonly LandscapeLevel[]) => new Set(levels.map((l) => l.id));
  const [xs, ys] = [ids(xAxis.levels), ids(yAxis.levels)];
  for (const i of items)
    if (!xs.has(i.x) || !ys.has(i.y))
      throw new RangeError(`${i.label} is in a cell that is not on the axes (${i.x}, ${i.y})`);
  const [own, setOwn] = React.useState<LandscapeCell | null>(null);
  const selected = controlled === undefined ? own : controlled;
  const pick = (cell: LandscapeCell | null) => {
    if (controlled === undefined) setOwn(cell);
    onSelect?.(cell);
  };
  const gridRef = React.useRef<HTMLDivElement>(null);
  const rowsTopDown = [...yAxis.levels].reverse();
  const inCell = (c: LandscapeCell) => items.filter((i) => i.x === c.x && i.y === c.y);
  const chosen = selected ? inCell(selected) : [];
  const levelName = (levels: readonly LandscapeLevel[], id: string) => levels.find((l) => l.id === id)?.label ?? id;

  // Arrow keys move between cells by grid position; Tab still reaches each one.
  const onKeyDown = (e: React.KeyboardEvent) => {
    const step: Record<string, [number, number]> = {
      ArrowRight: [1, 0],
      ArrowLeft: [-1, 0],
      ArrowUp: [0, 1],
      ArrowDown: [0, -1],
    };
    const move = step[e.key];
    const here = (e.target as HTMLElement).closest<HTMLElement>("[data-cell]");
    if (!move || !here) return;
    const xi = xAxis.levels.findIndex((l) => l.id === here.dataset.x);
    const yi = yAxis.levels.findIndex((l) => l.id === here.dataset.y);
    // Walk on in the direction of the key past cells the phone layout hides, to the next one that can take focus.
    let [x, y] = [xi + move[0], yi + move[1]];
    let next: HTMLElement | null | undefined;
    while (xAxis.levels[x] && yAxis.levels[y]) {
      const found = gridRef.current?.querySelector<HTMLElement>(
        `[data-x="${xAxis.levels[x]!.id}"][data-y="${yAxis.levels[y]!.id}"]`,
      );
      if (found && getComputedStyle(found).display !== "none") {
        next = found;
        break;
      }
      [x, y] = [x + move[0], y + move[1]];
    }
    if (next) {
      e.preventDefault();
      next.focus();
    }
  };

  return (
    <figure className={cn("min-w-0 space-y-4", className)}>
      <div role="group" aria-label={label} className="grid gap-2 sm:grid-cols-[auto_1fr]">
        <div
          className="type-label hidden text-muted-foreground [writing-mode:vertical-rl] rotate-180 sm:flex sm:items-center sm:justify-center sm:gap-1"
          aria-hidden
        >
          {yAxis.label}
          <ArrowUp className="size-3.5 rotate-180" />
        </div>
        <div>
          <div
            ref={gridRef}
            onKeyDown={onKeyDown}
            className="grid gap-2 sm:[grid-template-columns:repeat(var(--cols),minmax(0,1fr))]"
            style={{ "--cols": xAxis.levels.length } as React.CSSProperties}
          >
            {rowsTopDown.flatMap((y) =>
              xAxis.levels.map((x) => {
                const cell = { x: x.id, y: y.id };
                const here = inCell(cell);
                const isTarget = target !== undefined && key(target) === key(cell);
                const on = selected !== null && selected !== undefined && key(selected) === key(cell);
                const shown = here.slice(0, maxLabels);
                return (
                  <ToggleButton
                    key={key(cell)}
                    isSelected={on}
                    onChange={(next) => pick(next ? cell : null)}
                    data-cell={key(cell)}
                    data-x={x.id}
                    data-y={y.id}
                    data-target={isTarget || undefined}
                    aria-label={`${xAxis.label} ${x.label}, ${yAxis.label} ${y.label}: ${format.count(here.length, "item")}${isTarget ? ", target" : ""}`}
                    className={cn(
                      "min-h-24 cursor-pointer flex-col items-stretch gap-1.5 rounded-surface border bg-card p-3 text-left transition-state press",
                      here.length === 0 ? "hidden sm:flex" : "flex",
                      on ? "border-primary bg-muted" : "border-border hover:bg-muted",
                      isTarget && "ring-2 ring-ring ring-offset-2 ring-offset-background",
                    )}
                  >
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="type-caption text-muted-foreground sm:sr-only">
                        {xAxis.label}: {x.label} · {yAxis.label}: {y.label}
                      </span>
                      {isTarget && (
                        <span className="type-caption rounded-pill bg-primary px-2 py-0.5 font-medium text-primary-foreground">
                          Target
                        </span>
                      )}
                      <span className="type-figure ml-auto tabular-nums text-foreground">{here.length}</span>
                    </span>
                    <span className="flex flex-wrap gap-1">
                      {shown.map((i) => (
                        <span
                          key={i.id}
                          className="type-caption max-w-full truncate rounded-pill bg-muted px-2 py-0.5 text-foreground"
                        >
                          {i.label}
                        </span>
                      ))}
                      {here.length > shown.length && (
                        <span className="type-caption px-1 py-0.5 text-muted-foreground">
                          + {here.length - shown.length} more
                        </span>
                      )}
                    </span>
                  </ToggleButton>
                );
              }),
            )}
          </div>
          <div
            className="mt-2 hidden grid-cols-[repeat(var(--cols),minmax(0,1fr))] gap-2 sm:grid"
            style={{ "--cols": xAxis.levels.length } as React.CSSProperties}
            aria-hidden
          >
            {xAxis.levels.map((l) => (
              <span key={l.id} className="type-caption text-center text-muted-foreground">
                {l.label}
              </span>
            ))}
          </div>
          <p className="type-label mt-1 hidden text-center text-muted-foreground sm:block" aria-hidden>
            <span className="inline-flex items-center gap-1">
              {xAxis.label}
              <ArrowRight aria-hidden className="size-3.5" />
            </span>
          </p>
        </div>
      </div>

      <div aria-live="polite" className="type-body-sm">
        {selected ? (
          <>
            <h3 className="type-heading">
              {levelName(xAxis.levels, selected.x)} · {levelName(yAxis.levels, selected.y)}
            </h3>
            {chosen.length ? (
              <ul className="mt-1 list-disc pl-6">
                {chosen.map((i) => (
                  <li key={i.id}>{i.label}</li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground">Nothing is placed here.</p>
            )}
          </>
        ) : (
          <p className="text-muted-foreground">Select a cell to list what is in it.</p>
        )}
      </div>

      <Disclosure summary={<span className="type-label">Show the placement as a table</span>}>
        <table className="w-full border-collapse text-left">
          <caption className="sr-only">{label}: items per cell</caption>
          <thead>
            <tr className="border-b border-border type-caption text-muted-foreground">
              <th scope="col" className="px-3 py-2 font-medium">
                {yAxis.label} \ {xAxis.label}
              </th>
              {xAxis.levels.map((l) => (
                <th key={l.id} scope="col" className="px-3 py-2 text-right font-medium text-foreground">
                  {l.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rowsTopDown.map((y) => (
              <tr key={y.id} className="border-b border-border/60 last:border-0">
                <th scope="row" className="type-label px-3 py-2 font-medium text-foreground">
                  {y.label}
                </th>
                {xAxis.levels.map((x) => (
                  <td key={x.id} className="type-body-sm px-3 py-2 text-right tabular-nums">
                    {inCell({ x: x.id, y: y.id }).length}
                    {target && key(target) === `${x.id}:${y.id}` && <span className="sr-only"> (target)</span>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Disclosure>
    </figure>
  );
}
