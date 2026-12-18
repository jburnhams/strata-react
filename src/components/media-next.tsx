import * as React from "react";
import { Button as AriaButton } from "react-aria-components";
import { RotateCcw } from "lucide-react";
import { cn } from "../lib/utils";

// What a video offers when it ends: a grid of the videos to play next, drawn over the picture where the video was (strata-react
// issue #545, Tubes). Checked first: `overlay` already draws anything over the picture, but it is given the player's state and
// nothing about size, and every app that wants Up next would write the same ended check, the same grid and the same sizing; and
// `MediaContents` is a list of the parts of one thing, not a choice of other things. Shaped that way because:
// - The app supplies the choices, in the order it wants them (its recommender's), and is told which was chosen; the player does
//   not fetch, rank or navigate, so it works for a recommender, a playlist or the next episodes alike.
// - How many are shown follows the size of the picture, not the screen: a small window shows a couple, the same player in
//   full screen shows a page of them. The count is `nextCount`, a pure function of the box (tiles of a minimum width and height),
//   and the tiles then stretch to fill the picture (a picture cropped to its tile), so a person sees whole tiles, large ones in a small player,
//   and never a scrolling grid on top of a video. (First version kept every tile 16:9 and counted rows too strictly: a window showed one row
//   of three small tiles and a wide picture left a third of itself empty, Jonathan, 2026-12-18.)
// - It appears only when the last source has ended, and goes away when the video plays again ("Watch again" is in the grid, since
//   the controls under the picture are the only other way back and the end of a video is where a person looks for it).
// - The first tile takes focus when the grid appears, so the keyboard goes straight to the choice; every tile is a real button
//   named by its title (React Aria `Button`), the pictures are decoration.

/** One video (or episode, or track) offered when the current one ends. */
export type MediaNextChoice = {
  /** Identifies the choice to the app; unique in the list. */
  id: string;
  /** What it is called. */
  title: string;
  /** Under the title: who made it, or how long it is. */
  subtitle?: string;
  /** A picture for the tile (a thumbnail). Without one the tile is plain. */
  image?: string;
};

/** What a player offers after the last source ends. */
export type MediaNext = {
  /** The videos to offer, best first. The player shows as many as fit. */
  choices: readonly MediaNextChoice[];
  /** One was chosen. */
  onChoose: (choice: MediaNextChoice) => void;
  /** The grid's heading. Default "Up next". */
  title?: string;
  /** The words of the button that plays this video again. Default "Watch again". */
  againLabel?: string;
};

const TILE_MIN = 160;
const TILE_MIN_HEIGHT = 128;
const GAP = 12;
const PAD = 16;
/** The heading's height (2.5rem) and the gap under it. */
const HEAD = 52;
/** Height of a tile's words under its picture. */
const WORDS = 44;
/** Most tiles the grid ever draws, whatever the size. */
const MOST = 15;

/** The most columns and rows whole tiles (at least 10rem wide and 128 px tall: a 16:9 picture's worth and two lines of words) fit in a box. */
function room(width: number, height: number) {
  const cols = Math.max(1, Math.floor((width - 2 * PAD + GAP) / (TILE_MIN + GAP)));
  const rows = Math.max(1, Math.floor((height - 2 * PAD - HEAD + GAP) / (TILE_MIN_HEIGHT + GAP)));
  return { cols, rows };
}

/** How many choices fit a picture of this size, in pixels: never fewer than one or more than fifteen. */
export function nextCount(width: number, height: number): number {
  const { cols, rows } = room(width, height);
  return Math.min(MOST, cols * rows);
}

/**
 * The columns for `count` choices in a box: of the layouts that fit them in whole tiles, the one whose pictures come nearest 16:9 once the
 * tiles stretch to fill the box, so a few choices in a big box are a few big tiles and a page of them is not a wall of tall slivers.
 */
export function columnsFor(count: number, width: number, height: number): number {
  const { cols: widest } = room(width, height);
  let best = 1;
  let off = Infinity;
  for (let cols = 1; cols <= Math.min(widest, count); cols++) {
    const rows = Math.ceil(count / cols);
    const tileW = (width - 2 * PAD - (cols - 1) * GAP) / cols;
    const tileH = (height - 2 * PAD - HEAD - (rows - 1) * GAP) / rows;
    // A layout whose tiles come out too short loses to any that fits, but is still ranked, so a short wide box takes the least short.
    const miss = Math.abs(Math.log(tileW / Math.max(tileH - WORDS, 1) / (16 / 9))) + (tileH < TILE_MIN_HEIGHT ? 10 : 0);
    if (miss < off) {
      off = miss;
      best = cols;
    }
  }
  return best;
}

/** The grid of choices drawn over a video that has ended. Not exported: `MediaPlayer`'s `next` draws it. */
export function MediaNextGrid({ next, onAgain }: { next: MediaNext; onAgain: () => void }) {
  const box = React.useRef<HTMLDivElement>(null);
  const [size, setSize] = React.useState<{ width: number; height: number }>({ width: 0, height: 0 });
  React.useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => {
      const r = el.getBoundingClientRect();
      setSize({ width: Math.round(r.width), height: Math.round(r.height) });
    };
    read();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Before the first measure nothing is drawn but the frame, so a wrong count never flashes.
  const measured = size.width > 0;
  const shown = measured ? next.choices.slice(0, nextCount(size.width, size.height)) : [];
  const cols = columnsFor(Math.max(shown.length, 1), size.width, size.height);
  const rows = Math.max(1, Math.ceil(shown.length / cols)); // the rows the choices need: the tiles stretch to fill the picture
  // A picture too small for a whole tile under the heading shows its one choice as a row (picture beside words), so the title is never cut off.
  const compact = shown.length === 1;
  const first = React.useRef<HTMLButtonElement>(null);
  React.useEffect(() => {
    if (measured) first.current?.focus({ preventScroll: true });
  }, [measured]);
  return (
    <div
      ref={box}
      role="group"
      aria-label={next.title ?? "Up next"}
      className="absolute inset-0 z-10 flex flex-col gap-3 overflow-hidden bg-surface-sunken p-4"
    >
      <div className="flex items-center justify-between gap-3">
        <h3 className="type-heading">{next.title ?? "Up next"}</h3>
        <AriaButton
          onPress={onAgain}
          className="press transition-state inline-flex min-h-(--control-h) items-center gap-1.5 rounded-control px-2 type-label text-muted-foreground hover:text-foreground"
        >
          <RotateCcw aria-hidden className="size-4" />
          {next.againLabel ?? "Watch again"}
        </AriaButton>
      </div>
      <ul
        className="grid min-h-0 flex-1 gap-3"
        style={{
          gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
        }}
      >
        {shown.map((c, i) => (
          <li key={c.id} className="min-h-0 min-w-0">
            <AriaButton
              ref={i === 0 ? first : undefined}
              onPress={() => next.onChoose(c)}
              className={cn(
                "press transition-state w-full rounded-control text-left outline-offset-2",
                compact ? "flex items-center gap-3" : "flex h-full min-h-0 flex-col gap-1.5",
                "hover:bg-muted",
              )}
            >
              <span
                className={cn(
                  "relative block overflow-hidden rounded-control bg-muted",
                  compact ? "aspect-video h-24 shrink-0" : "min-h-0 w-full flex-1",
                )}
              >
                {c.image && (
                  <img src={c.image} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
                )}
              </span>
              <span className="grid min-w-0 shrink-0 gap-0.5">
                <span className="type-body-sm line-clamp-2 font-medium">{c.title}</span>
                {c.subtitle && <span className="type-caption line-clamp-1 text-muted-foreground">{c.subtitle}</span>}
              </span>
            </AriaButton>
          </li>
        ))}
      </ul>
    </div>
  );
}
