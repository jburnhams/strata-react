import * as React from "react";
import { Button as AriaButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { penIsDown, type PickPlace } from "./use-pick-place";

// What the number-game and number-rule boards share for showing and doing things by hand. Shaped that way because:
// - Feedback is told in steps ("1, 2, 3"), so a step counter runs it. With reduced motion, or where `matchMedia` cannot
//   be asked, it is at the last step at once: the same words and marks, without the movement. Screenshots are taken that
//   way, so they never catch a step half done.
// - A drag that shows nothing under the finger reads as a tap, so `DragGhost` draws the held piece there.
// - `usePenGuard` drops the taps of a resting hand while a pen is down, for controls that act on a click.

const REDUCE = "(prefers-reduced-motion: reduce)";

/** True when nothing should move on its own. */
export function isStill(): boolean {
  return typeof window === "undefined" || typeof window.matchMedia !== "function" || window.matchMedia(REDUCE).matches;
}

/** Counts from 0 to `total`, one every `ms`, starting again when `run` changes; `total` at once when still. */
export function useSteps(total: number, ms: number, run: string | number): number {
  const still = isStill();
  const [state, setState] = React.useState({ run, n: 0 });
  if (state.run !== run) setState({ run, n: 0 });
  const n = state.run === run ? state.n : 0;
  React.useEffect(() => {
    if (still || n >= total) return;
    const timer = setTimeout(() => setState({ run, n: n + 1 }), ms);
    return () => clearTimeout(timer);
  }, [still, n, total, ms, run]);
  return still ? total : Math.min(n, total);
}

/** Props for an area where a finger does nothing while a pen is down. */
export function usePenGuard() {
  const palm = React.useRef(false);
  return {
    onPointerDownCapture: (e: React.PointerEvent) => {
      palm.current = e.pointerType === "touch" && penIsDown();
      if (palm.current) e.stopPropagation();
    },
    // A cancelled touch sends no click, so nothing is left to drop; nor does a key press belong to it.
    onPointerCancelCapture: () => (palm.current = false),
    onKeyDownCapture: () => (palm.current = false),
    onClickCapture: (e: React.MouseEvent) => {
      if (!palm.current) return;
      palm.current = false;
      e.preventDefault();
      e.stopPropagation();
    },
  };
}

/** The piece being dragged, under the pointer. */
export function DragGhost({
  drag,
  children,
  className,
}: {
  drag: PickPlace["drag"];
  children: React.ReactNode;
  className?: string;
}) {
  if (!drag) return null;
  return (
    <div
      aria-hidden
      data-ghost
      style={{ left: drag.x, top: drag.y }}
      className={cn("layer-tip pointer-events-none fixed -translate-x-1/2 -translate-y-1/2 opacity-90", className)}
    >
      {children}
    </div>
  );
}

const TILE =
  "flex size-(--control-h-touch) touch-none cursor-grab items-center justify-center rounded-control border-2 border-border bg-card type-title tabular-nums text-card-foreground outline-offset-2 transition-state press disabled:cursor-default disabled:opacity-50 aria-pressed:border-primary aria-pressed:bg-info-subtle";

/**
 * Tiles to drag onto a box, or tap and then tap the box. Each is a source of `pp`; the boxes are its targets. Typing in
 * the box stays the keyboard's way, and Enter on a tile then a box does the same as the taps.
 */
export function Tiles({
  tiles,
  pp,
  disabled,
  label,
  name = (t) => t,
}: {
  tiles: readonly string[];
  pp: PickPlace;
  disabled: boolean;
  label: string;
  name?: (tile: string) => string;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap justify-center gap-2">
      {tiles.map((tile) => {
        const source = pp.source(tile);
        return (
          <span key={tile} onPointerDownCapture={source.onPointerDown} className="touch-none">
            <AriaButton
              onClick={source.onClick}
              aria-label={`Tile ${name(tile)}`}
              aria-pressed={pp.held === tile}
              isDisabled={disabled}
              className={TILE}
            >
              {tile}
            </AriaButton>
          </span>
        );
      })}
      <DragGhost drag={pp.drag}>
        <span className={cn(TILE, "border-primary")}>{pp.drag?.id}</span>
      </DragGhost>
    </div>
  );
}

/** A box a tile can be put in: wraps the input so a drop or a tap on it takes the held tile. */
export function TileTarget({
  id,
  pp,
  children,
  className,
}: {
  id: string;
  pp: PickPlace;
  children: React.ReactNode;
  className?: string;
}) {
  const t = pp.target(id);
  return (
    <span
      ref={t.ref}
      onClick={t.onClick}
      data-over={t["data-over"]}
      data-tile-target={id}
      className={cn("inline-flex rounded-control data-[over]:ring-4 data-[over]:ring-primary", className)}
    >
      {children}
    </span>
  );
}
