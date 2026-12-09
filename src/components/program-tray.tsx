import { ArrowUp, Minus, Plus, Repeat, RotateCcw, RotateCw, X } from "lucide-react";
import { cn } from "../lib/utils";
import { IconButton } from "./button";
import type { IconComponent } from "../lib/icon";

// The program a child builds from picture tiles (issue #499): a row of steps (forward, turn left, turn right) and
// blocks that repeat some of them, the way a floor robot or a block-coding game is programmed. It holds no state: the
// steps are the app's (`steps`, `onChange`) and the app runs them on a server (strata-python `exercises.run`, whose
// program is what `programOf` returns). Shaped that way because:
// - Tiles are pictures with names ("Forward", "Turn left"), never a word-only button, so a child who cannot read yet
//   can build a program, and each tile in the row is named by its place ("Step 2, turn left. Take it out") so a screen
//   reader hears the program in order.
// - A repeat is a block with its own steps inside and a count you change with a minus and a plus (1 to 9): a loop is
//   seen as a box round the steps it repeats. New steps go inside the open block while one is open (`open`, the
//   app's), else on the end; this keeps a program two levels deep at most, which is what a first loop needs.
// - `limit` is the most tiles in all (a short tray is a harder puzzle), shown as a count; `active` is the tile
//   being run, lit by its path so a learner can follow it; `locked` stops edits while it runs.
// - Colour is never the only thing: the lit tile has a ring and a name, the repeat has a box and a number.

/** A step a child can put in the program. */
export type SimpleStep = "forward" | "left" | "right";
/** A tile in the tray: a step, or a repeat block holding steps. */
export type TrayStep = SimpleStep | { repeat: number; body: readonly SimpleStep[] };

const ICON: Record<SimpleStep, IconComponent> = { forward: ArrowUp, left: RotateCcw, right: RotateCw };
const NAME: Record<SimpleStep, string> = { forward: "Forward", left: "Turn left", right: "Turn right" };

/** The tray as a program for strata-python's `exercises.run`: `["forward", ["repeat", 3, ["forward", "left"]]]`, in JSON arrays. */
export function programOf(steps: readonly TrayStep[]): (string | (string | number | string[])[])[] {
  return steps.map((s) => (typeof s === "string" ? s : ["repeat", s.repeat, [...s.body]]));
}

/** How many tiles the tray holds in all, a repeat block counting as one and each step inside it as one more. */
export function tileCount(steps: readonly TrayStep[]): number {
  return steps.reduce((n, s) => n + (typeof s === "string" ? 1 : 1 + s.body.length), 0);
}

/** Add `step` to the tray: inside the repeat at `open` if there is one, else at the end; a new repeat block starts empty with a count of 2. Never changes its input. */
export function addStep(steps: readonly TrayStep[], step: SimpleStep | "repeat", open?: number): TrayStep[] {
  const next = steps.map((s) => (typeof s === "string" ? s : { repeat: s.repeat, body: [...s.body] }));
  if (step === "repeat") return [...next, { repeat: 2, body: [] }];
  const target = open === undefined ? undefined : next[open];
  if (target && typeof target !== "string") (target.body as SimpleStep[]).push(step);
  else next.push(step);
  return next;
}

/** Props of `ProgramTray`. */
export type ProgramTrayProps = {
  /** Names the tray: "Your program". Required. */
  label: string;
  /** The program so far. The app owns it. */
  steps: readonly TrayStep[];
  /** The learner changed it: the new program. */
  onChange: (steps: TrayStep[]) => void;
  /** Which tiles the palette offers; default forward, left, right, with `repeat` if listed. */
  palette?: readonly (SimpleStep | "repeat")[];
  /** The index of the repeat block that takes new steps (the app keeps it, usually the last one made); default none. */
  open?: number;
  /** Pressing a repeat block's frame chose it as the open one. */
  onOpen?: (index: number | undefined) => void;
  /** Most tiles in all; default 12. */
  limit?: number;
  /** The tile being run, as `[index]` or `[index, inner]` for one inside a repeat; drawn lit. */
  active?: readonly [number] | readonly [number, number];
  /** The program is running or the round is over: no edits. */
  locked?: boolean;
  className?: string;
};

const tile =
  "relative flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-control border-2 border-border bg-card outline-offset-2 press disabled:cursor-default disabled:opacity-60 [&>svg]:size-6";

/** A program built from picture tiles: forward, turn, and a repeat block that holds steps; a palette to add them, a press to take one out. */
export function ProgramTray({
  label,
  steps,
  onChange,
  palette = ["forward", "left", "right"],
  open,
  onOpen,
  limit = 12,
  active,
  locked = false,
  className,
}: ProgramTrayProps) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 40) throw new RangeError(`limit must be 1 to 40, not ${limit}`);
  for (const s of steps)
    if (typeof s !== "string" && (!Number.isInteger(s.repeat) || s.repeat < 1 || s.repeat > 9))
      throw new RangeError("a repeat is 1 to 9 times");
  const used = tileCount(steps);
  const full = used >= limit;
  const set = (i: number, repeat: number) =>
    onChange(steps.map((s, k) => (k === i && typeof s !== "string" ? { ...s, repeat } : s)));
  const takeOut = (i: number, j?: number) => {
    if (j === undefined) {
      onChange(steps.filter((_, k) => k !== i));
      if (open !== undefined && i <= open) onOpen?.(i === open ? undefined : open - 1);
    } else
      onChange(
        steps.map((s, k) => (k === i && typeof s !== "string" ? { ...s, body: s.body.filter((_, m) => m !== j) } : s)),
      );
  };
  // What is running, in words, for a screen reader: the lit ring is only a picture.
  const running = (() => {
    if (active === undefined) return "";
    const top = steps[active[0]];
    if (top === undefined) return "";
    if (typeof top === "string") return `Running step ${active[0] + 1}, ${NAME[top].toLowerCase()}`;
    const inner = active[1] === undefined ? undefined : top.body[active[1]];
    if (active[1] !== undefined && inner === undefined) return ""; // an inner step that is gone: nothing is lit
    return inner === undefined
      ? `Running step ${active[0] + 1}, repeat ${top.repeat} times`
      : `Running step ${active[0] + 1}.${(active[1] ?? 0) + 1}, ${NAME[inner].toLowerCase()}`;
  })();
  const lit = (i: number, j?: number) => active !== undefined && active[0] === i && active[1] === j;
  return (
    <div role="group" aria-label={label} className={cn("flex flex-col gap-3", className)}>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Tiles to add">
        {palette.map((p) => (
          <IconButton
            key={p}
            icon={p === "repeat" ? Repeat : ICON[p]}
            label={p === "repeat" ? "Add a repeat" : `Add ${NAME[p].toLowerCase()}`}
            variant="outline"
            disabled={locked || full}
            onPress={() => {
              const next = addStep(steps, p, open);
              onChange(next);
              if (p === "repeat") onOpen?.(next.length - 1);
            }}
          />
        ))}
        <span
          className="type-caption text-muted-foreground tabular-nums"
          aria-live="polite"
        >{`${used} of ${limit}`}</span>
      </div>
      <ol className="flex min-h-14 flex-wrap items-center gap-2 rounded-overlay border-2 border-dashed border-border p-2">
        {steps.map((s, i) =>
          typeof s === "string" ? (
            <li key={i}>
              <button
                type="button"
                disabled={locked}
                aria-label={`Step ${i + 1}, ${NAME[s].toLowerCase()}. Take it out`}
                data-active={lit(i) || undefined}
                onClick={() => takeOut(i)}
                className={cn(tile, lit(i) && "border-info bg-info-subtle ring-4 ring-info")}
              >
                {(() => {
                  const Icon = ICON[s];
                  return <Icon aria-hidden />;
                })()}
              </button>
            </li>
          ) : (
            <li
              key={i}
              data-repeat={i}
              className={cn(
                "flex items-center gap-2 rounded-overlay border-2 p-2",
                open === i ? "border-info bg-info-subtle" : "border-border",
              )}
            >
              <button
                type="button"
                disabled={locked}
                aria-pressed={open === i}
                aria-label={`Step ${i + 1}, repeat ${s.repeat} times. ${open === i ? "New steps go in this box" : "Put new steps in this box"}`}
                onClick={() => onOpen?.(open === i ? undefined : i)}
                className={tile}
              >
                <Repeat aria-hidden />
              </button>
              <IconButton
                icon={Minus}
                label={`Repeat fewer times, now ${s.repeat}`}
                variant="outline"
                disabled={locked || s.repeat <= 1}
                onPress={() => set(i, s.repeat - 1)}
              />
              <span aria-hidden className="type-title w-6 text-center tabular-nums">
                {s.repeat}
              </span>
              <IconButton
                icon={Plus}
                label={`Repeat more times, now ${s.repeat}`}
                variant="outline"
                disabled={locked || s.repeat >= 9}
                onPress={() => set(i, s.repeat + 1)}
              />
              <ol className="flex flex-wrap items-center gap-1">
                {s.body.map((b, j) => (
                  <li key={j}>
                    <button
                      type="button"
                      disabled={locked}
                      aria-label={`Step ${i + 1}.${j + 1}, ${NAME[b].toLowerCase()}. Take it out`}
                      data-active={lit(i, j) || undefined}
                      onClick={() => takeOut(i, j)}
                      className={cn(tile, "size-10", lit(i, j) && "border-info ring-4 ring-info")}
                    >
                      {(() => {
                        const Icon = ICON[b];
                        return <Icon aria-hidden />;
                      })()}
                    </button>
                  </li>
                ))}
                {s.body.length === 0 && (
                  <li aria-hidden className="type-caption text-muted-foreground">
                    empty
                  </li>
                )}
              </ol>
              <button
                type="button"
                disabled={locked}
                aria-label={`Take out step ${i + 1}, the repeat`}
                onClick={() => takeOut(i)}
                className="rounded-control p-1 text-muted-foreground outline-offset-2 hover:text-foreground"
              >
                <X aria-hidden className="size-4" />
              </button>
            </li>
          ),
        )}
        {steps.length === 0 && (
          <li aria-hidden className="type-caption text-muted-foreground">
            Add tiles to make a program
          </li>
        )}
      </ol>
      <span role="status" className="sr-only">
        {running}
      </span>
    </div>
  );
}
