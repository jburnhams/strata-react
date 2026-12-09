import * as React from "react";
import { cn } from "../lib/utils";
import { numberWord } from "../lib/number-words";

// Groups of pictures as a tile and as a row (issue #504). Flashtap hand-built three of these in `web/play/Board.tsx`
// (`GroupView` for a More or fewer tile, `RowsView` for "more, fewer or the same", `PictureRow` for a pattern with a
// "?"), and every counting round that compares groups wants the same pieces. Shaped that way because:
// - What a thing looks like is the app's (`renderThing`: an emoji, an icon, an `<img alt="">`); what is shared is where
//   the things go, which is what a child counts by. A group is `bunched` (a tight block, rows centred) or `spread`
//   (the same things with room between them, in a staggered layout), because counting a bunch and counting a scatter
//   are different skills and the learner model treats the layout as difficulty.
// - Positions come from `groupCells`, a pure function of the count, never from random numbers, so a round repeats
//   exactly and a screenshot is stable (the same reasoning as `DotArrangement`, whose points the server makes).
// - Groups that are compared must be drawn at one scale, or the bigger group's things look smaller than the
//   smaller's: `groupBox` gives the box that fits every group in a set, and each `PictureGroup` takes it as `box`.
// - A row is for one-to-one matching ("is there a hat for every child?"): `PictureRows` lines the rows up at the left,
//   and the things in each keep one size, so the longer row is visibly longer. A gap is a position in the row
//   (`gaps`), not margin on a thing, so it is the same width for every row of a set.
// - A pattern row ends in a "?" slot (`slot`: the index of the thing that is hidden), drawn as a dashed box the size
//   of a thing, the same box a `NumberBond` leaves for a hidden part; the slot is named ("a missing picture") and the
//   row's name never says what goes there.
// - The pictures are decoration for the row's name: the group is one `img` named with its count in words
//   ("Five pictures"), and an app asking how many passes its own `label`, so the name never gives the answer away.
// - Theme roles only; no motion.

/** A thing's cell in a group's box: across and down, in cells from the top left, and the box is `box` cells each way. */
export type GroupCell = { x: number; y: number };

/** The most things a group draws. */
const MAX_THINGS = 30;

/** How a group's things are laid out: `bunched` is a tight block, `spread` has room between them. */
export type GroupSpread = "bunched" | "spread";

function side(count: number): number {
  return Math.max(1, Math.ceil(Math.sqrt(count)));
}

/** The smallest square box, in cells, that holds `count` things laid out as `spread`; a spread group needs about twice the room. */
export function groupBox(counts: readonly number[], spread: GroupSpread = "bunched"): number {
  const biggest = Math.max(1, ...counts);
  const s = side(biggest);
  return spread === "spread" ? 2 * s : s;
}

/**
 * Where each of `count` things goes, in a box of `box` cells each way (default: the smallest box that fits). Bunched:
 * rows of up to `ceil(sqrt(count))`, the short last row centred. Spread: the same rows with a blank cell between the
 * things across and down, every other row shifted half a step, so no row or column lines up with its neighbour's.
 * Centred in the box, so groups of different sizes share a middle.
 */
export function groupCells(count: number, spread: GroupSpread = "bunched", box?: number): GroupCell[] {
  if (!Number.isInteger(count) || count < 0 || count > MAX_THINGS)
    throw new RangeError(`a group has 0 to ${MAX_THINGS} things, not ${count}`);
  const per = side(count);
  const rows = Math.ceil(count / per);
  const stride = spread === "spread" ? 2 : 1;
  const fit = (per - 1) * stride + 1 + (spread === "spread" ? 1 : 0);
  const room = box ?? Math.max(fit, (rows - 1) * stride + 1);
  if (room < fit || room < (rows - 1) * stride + 1)
    throw new RangeError(`a box of ${room} cells is too small for ${count} things`);
  const cells: GroupCell[] = [];
  for (let r = 0; r < rows; r++) {
    const inRow = Math.min(per, count - r * per);
    const lead = ((per - inRow) * stride) / 2 + (spread === "spread" && r % 2 === 1 ? 0.5 : 0);
    for (let c = 0; c < inRow; c++) cells.push({ x: lead + c * stride, y: r * stride });
  }
  if (cells.length === 0) return cells;
  const width = Math.max(...cells.map((c) => c.x)) + 1;
  const height = Math.max(...cells.map((c) => c.y)) + 1;
  const dx = (room - width) / 2;
  const dy = (room - height) / 2;
  return cells.map((c) => ({ x: c.x + dx, y: c.y + dy }));
}

function thingsWords(count: number): string {
  if (count === 0) return "No pictures";
  const word = numberWord(count) ?? String(count);
  return `${word[0]!.toUpperCase()}${word.slice(1)} picture${count === 1 ? "" : "s"}`;
}

/** Props of `PictureGroup`. */
export type PictureGroupProps = {
  /** How many things; the group draws `renderThing(i)` for each, 0 to 30. */
  count: number;
  /** The picture of the `i`th thing: an emoji, an icon or an `<img alt="">`; drawn to fill its cell. */
  renderThing: (index: number) => React.ReactNode;
  /** `bunched` (default) or `spread`. */
  spread?: GroupSpread;
  /** The box, in cells, from `groupBox` over every group being compared, so they all share one scale. Default: fitted to this group. */
  box?: number;
  /** What a screen reader hears; by default the count in words ("Five pictures"). */
  label?: string;
  /** Layout at the call site (its width; the picture is square). */
  className?: string;
};

/** A group of pictures laid out bunched or spread, drawn square; groups to compare share a `box`. */
export function PictureGroup({ count, renderThing, spread = "bunched", box, label, className }: PictureGroupProps) {
  const cells = groupCells(count, spread, box);
  const room = box ?? Math.max(1, groupBox([count], spread));
  const size = 100 / room;
  return (
    <div
      role="img"
      aria-label={label ?? thingsWords(count)}
      className={cn("@container relative aspect-square w-full", className)}
    >
      {cells.map((c, i) => (
        <span
          key={i}
          aria-hidden
          className="absolute flex items-center justify-center leading-none [&>img]:size-full [&>img]:object-contain [&>svg]:size-full"
          style={{
            left: `${c.x * size}%`,
            top: `${c.y * size}%`,
            width: `${size}%`,
            height: `${size}%`,
            fontSize: `${size * 0.8}cqmin`,
          }}
        >
          {renderThing(i)}
        </span>
      ))}
    </div>
  );
}

/** Props of `PictureRow`. */
export type PictureRowProps = {
  /** The things in the row, left to right. */
  count: number;
  renderThing: (index: number) => React.ReactNode;
  /** Positions after which a gap is drawn (3 means a gap after the third thing): a row of five and five, or a row with a space in it. */
  gaps?: readonly number[];
  /** The index of the hidden thing, drawn as a dashed "?" box the size of a thing: the end of a repeating pattern. */
  slot?: number;
  /** What a screen reader hears; by default "Row of five pictures", with the slot as "a missing picture". */
  label?: string;
  className?: string;
};

function rowWords(count: number, slot?: number): string {
  const base = `Row of ${numberWord(count) ?? count} picture${count === 1 ? "" : "s"}`;
  return slot === undefined ? base : `${base}, one of them a missing picture`;
}

const THING =
  "flex size-12 shrink-0 items-center justify-center type-title leading-none [&>img]:size-full [&>img]:object-contain [&>svg]:size-full";

/** Pictures in a row with optional gaps, and optionally a "?" box where one is missing (a repeating pattern). */
export function PictureRow({ count, renderThing, gaps = [], slot, label, className }: PictureRowProps) {
  if (!Number.isInteger(count) || count < 0 || count > MAX_THINGS)
    throw new RangeError(`a row has 0 to ${MAX_THINGS} things, not ${count}`);
  if (slot !== undefined && (!Number.isInteger(slot) || slot < 0 || slot >= count))
    throw new RangeError(`the slot must be one of the ${count} places, not ${slot}`);
  return (
    <div
      role="img"
      aria-label={label ?? rowWords(count, slot)}
      className={cn("flex flex-nowrap items-center gap-2", className)}
    >
      {Array.from({ length: count }, (_, i) => (
        <React.Fragment key={i}>
          {i === slot ? (
            <span
              aria-hidden
              data-slot
              className="type-title flex size-12 shrink-0 items-center justify-center rounded-control border-2 border-dashed border-foreground text-foreground"
            >
              ?
            </span>
          ) : (
            <span aria-hidden className={THING}>
              {renderThing(i)}
            </span>
          )}
          {gaps.includes(i + 1) && i + 1 < count && <span aria-hidden data-gap className="w-6 shrink-0" />}
        </React.Fragment>
      ))}
    </div>
  );
}

/** Props of `PictureRows`. */
export type PictureRowsProps = {
  /** One entry per row: how many things it has and how to draw them. Rows are lined up at the left. */
  rows: readonly { count: number; renderThing: (index: number) => React.ReactNode; label?: string }[];
  /** What a screen reader hears for the whole set; default "Rows of pictures". */
  label?: string;
  className?: string;
};

/** Rows of pictures one above the other, lined up at the left, so a child matches them one to one: more, fewer or the same. */
export function PictureRows({ rows, label, className }: PictureRowsProps) {
  return (
    <div
      role="group"
      aria-label={label ?? "Rows of pictures"}
      className={cn("grid justify-items-start gap-2", className)}
    >
      {rows.map((row, i) => (
        <PictureRow key={i} count={row.count} renderThing={row.renderThing} label={row.label} />
      ))}
    </div>
  );
}
