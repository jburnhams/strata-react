import * as React from "react";
import { X } from "lucide-react";
import { format } from "../lib/format";
import { cn } from "../lib/utils";
import { Button } from "./button";
import { isTypingTarget } from "./hotkeys";
import { buildRatingSegments, ratingAt, type CutRange, type RatingPoint } from "./rating-curve";

const SCORES = [1, 2, 3, 4, 5] as const;

const SVG_W = 600;
const SVG_H = 96;
const PAD_L = 22;
const PAD_R = 8;
const PAD_T = 10;
const PAD_B = 14;
const PLOT_W = SVG_W - PAD_L - PAD_R;
const PLOT_H = SVG_H - PAD_T - PAD_B;

function xOf(at: number, duration: number): number {
  const frac = duration > 0 ? Math.max(0, Math.min(1, at / duration)) : 0;
  return PAD_L + frac * PLOT_W;
}

function yOf(rating: number): number {
  return PAD_T + ((5 - rating) / 4) * PLOT_H;
}

function scoreHint(n: number, lowLabel: string, highLabel: string): string {
  if (n === 1) return `1 (${lowLabel.replace(/^1\s*/, "") || lowLabel})`;
  if (n === 5) return `5 (${highLabel.replace(/^5\s*/, "") || highLabel})`;
  return String(n);
}

export type MomentRatingTrackProps = {
  /** Total timeline duration in seconds. */
  duration: number;
  /** Current playhead position in seconds. */
  time: number;
  /** Read the live playhead time when recording a new rating; defaults to `() => time`. */
  getPlayheadTime?: () => number;
  /** Contiguous cut ranges partitioning the timeline; ratings never interpolate across cut boundaries. */
  cuts: readonly CutRange[];
  /** Existing rating points on the timeline. */
  ratings: readonly RatingPoint[];
  /** Called when adding a new rating at the current playhead time. */
  onAdd: (at: number, rating: number) => void | Promise<unknown>;
  /**
   * Called when changing the score of the currently selected rating point.
   * If it returns (or resolves to) `{ id: number }`, that id becomes the selected dot.
   */
  onUpdate: (
    id: number,
    rating: number,
  ) => void | { id: number } | undefined | Promise<void | { id: number } | undefined>;
  /** Called when deleting the currently selected rating point. */
  onDelete: (id: number) => void | Promise<unknown>;
  /** Called when clicking the timeline background or a rating dot to seek. */
  onSeek: (at: number) => void;
  /** Disables score and delete actions while a mutation is in flight. */
  busy?: boolean;
  /** Optional inline error message displayed as an alert. */
  error?: string | null;
  /** Prompt shown in the header when no dot is selected. Default `"Rate moment"`. */
  label?: string;
  /** Low-end scale legend label. Default `"1 worst"`. */
  lowLabel?: string;
  /** High-end scale legend label. Default `"5 best"`. */
  highLabel?: string;
  /** Whether global `1`–`5`, `Delete`/`Backspace`, and `Escape` keyboard shortcuts are active. Default `true`. */
  shortcuts?: boolean;
  /** Initial selected rating id (uncontrolled). */
  defaultSelectedId?: number | null;
  className?: string;
};

/** 1–5 moment rating buttons (with `1`–`5`, `Delete`/`Backspace`, and `Escape` shortcuts) and a cut-aware rating line graph. */
export function MomentRatingTrack({
  duration,
  time,
  getPlayheadTime,
  cuts,
  ratings,
  onAdd,
  onUpdate,
  onDelete,
  onSeek,
  busy = false,
  error,
  label = "Rate moment",
  lowLabel = "1 worst",
  highLabel = "5 best",
  shortcuts = true,
  defaultSelectedId = null,
  className,
}: MomentRatingTrackProps) {
  const [selectedId, setSelectedId] = React.useState<number | null>(defaultSelectedId);
  const plotRef = React.useRef<HTMLDivElement | null>(null);

  const selected = React.useMemo<RatingPoint | undefined>(
    () => ratings.find((r) => r.id === selectedId),
    [ratings, selectedId],
  );
  const segments = React.useMemo(() => buildRatingSegments(ratings, cuts), [ratings, cuts]);
  const current = React.useMemo(() => ratingAt(time, ratings, cuts), [time, ratings, cuts]);

  const runAdd = React.useCallback(
    (at: number, rating: number) => {
      const result = onAdd(at, rating);
      if (result && typeof (result as PromiseLike<unknown>).then === "function") {
        void Promise.resolve(result).catch(() => undefined);
      }
    },
    [onAdd],
  );

  const runUpdate = React.useCallback(
    (id: number, rating: number) => {
      const result = onUpdate(id, rating);
      if (result && typeof (result as PromiseLike<unknown>).then === "function") {
        void Promise.resolve(result).then(
          (updated) => {
            if (updated && typeof updated === "object" && "id" in updated) {
              setSelectedId(updated.id);
            }
          },
          () => undefined,
        );
      } else if (result && typeof result === "object" && "id" in result) {
        setSelectedId(result.id);
      }
    },
    [onUpdate],
  );

  const runDelete = React.useCallback(
    (id: number) => {
      const result = onDelete(id);
      if (result && typeof (result as PromiseLike<unknown>).then === "function") {
        void Promise.resolve(result).then(
          () => {
            setSelectedId((prev) => (prev === id ? null : prev));
          },
          () => undefined,
        );
      } else {
        setSelectedId(null);
      }
    },
    [onDelete],
  );

  const recordOrUpdate = React.useCallback(
    (score: number) => {
      if (selected) {
        runUpdate(selected.id, score);
      } else {
        const at = getPlayheadTime ? getPlayheadTime() : time;
        runAdd(at, score);
      }
    },
    [selected, runUpdate, getPlayheadTime, time, runAdd],
  );

  React.useEffect(() => {
    if (!shortcuts) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        e.repeat ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        isTypingTarget(e.target)
      ) {
        return;
      }
      if (e.key >= "1" && e.key <= "5") {
        if (busy) return;
        e.preventDefault();
        recordOrUpdate(Number(e.key));
      } else if (selected && (e.key === "Delete" || e.key === "Backspace")) {
        if (busy) return;
        e.preventDefault();
        runDelete(selected.id);
      } else if (selected && e.key === "Escape") {
        setSelectedId(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [shortcuts, recordOrUpdate, runDelete, selected, busy]);

  const onGraphClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    setSelectedId(null);
    const rect = plotRef.current!.getBoundingClientRect();
    if (rect.width <= 0) return;
    const relX = ((e.clientX - rect.left) / rect.width) * SVG_W;
    const frac = Math.max(0, Math.min(1, (relX - PAD_L) / PLOT_W));
    onSeek(frac * duration);
  };

  return (
    <div
      className={cn("grid w-full max-w-2xl gap-2 rounded-surface border border-border bg-muted/20 p-2.5", className)}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="type-caption text-muted-foreground">
          {selected ? `Rating at ${format.runningTime(selected.at)}` : label}
        </span>
        <div className="inline-flex items-center gap-1">
          {SCORES.map((n) => {
            const hint = scoreHint(n, lowLabel, highLabel);
            return (
              <Button
                key={n}
                size="sm"
                variant={selected?.rating === n ? "default" : "outline"}
                disabled={busy}
                aria-label={selected ? `Change rating to ${hint}` : `Rate ${hint}`}
                onPress={() => recordOrUpdate(n)}
              >
                {n}
              </Button>
            );
          })}
        </div>
        {selected ? (
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            aria-label="Delete rating"
            onPress={() => runDelete(selected.id)}
            className="ml-auto"
          >
            <X className="size-3.5" aria-hidden="true" />
            Delete
          </Button>
        ) : (
          <span className="type-caption ml-auto tabular-nums text-muted-foreground">
            {current !== null ? `Now: ${current.toFixed(1)} / 5 · ` : ""}
            {lowLabel} · {highLabel}
          </span>
        )}
      </div>

      {error && (
        <p role="alert" className="type-caption text-danger">
          {error}
        </p>
      )}

      <div ref={plotRef} className="relative h-24 w-full select-none">
        <button
          type="button"
          aria-label="Moment ratings over video timeline"
          onClick={onGraphClick}
          className="absolute inset-0 block size-full cursor-pointer border-0 bg-transparent p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <svg
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            preserveAspectRatio="none"
            aria-hidden="true"
            className="pointer-events-none size-full overflow-visible"
          >
            {SCORES.map((n) => (
              <g key={n}>
                <line
                  x1={PAD_L}
                  y1={yOf(n)}
                  x2={SVG_W - PAD_R}
                  y2={yOf(n)}
                  stroke="currentColor"
                  strokeOpacity={n === 1 || n === 5 ? 0.18 : 0.09}
                  strokeWidth={1}
                />
                {(n === 1 || n === 3 || n === 5) && (
                  <text
                    x={PAD_L - 6}
                    y={yOf(n) + 3}
                    textAnchor="end"
                    fontSize={9}
                    fill="currentColor"
                    fillOpacity={0.55}
                  >
                    {n}
                  </text>
                )}
              </g>
            ))}

            {cuts
              .filter((c) => c.start > 0)
              .map((c) => (
                <line
                  key={c.start}
                  x1={xOf(c.start, duration)}
                  y1={PAD_T}
                  x2={xOf(c.start, duration)}
                  y2={SVG_H - PAD_B}
                  stroke="currentColor"
                  strokeOpacity={0.22}
                  strokeDasharray="2 3"
                  strokeWidth={1}
                />
              ))}

            {segments.map((seg) => (
              <polyline
                key={`${seg.cutStart}-${seg.cutEnd}`}
                fill="none"
                stroke="var(--primary)"
                strokeWidth={2}
                strokeLinejoin="round"
                points={seg.points
                  .map((p) => `${xOf(p.at, duration).toFixed(1)},${yOf(p.rating).toFixed(1)}`)
                  .join(" ")}
              />
            ))}

            <line
              x1={xOf(time, duration)}
              y1={PAD_T - 2}
              x2={xOf(time, duration)}
              y2={SVG_H - PAD_B + 2}
              stroke="currentColor"
              strokeOpacity={0.65}
              strokeWidth={1.25}
            />
          </svg>
        </button>

        {ratings.map((p) => {
          const isSelected = p.id === selected?.id;
          const leftPct = (xOf(p.at, duration) / SVG_W) * 100;
          const topPct = (yOf(p.rating) / SVG_H) * 100;
          return (
            <button
              key={p.id}
              type="button"
              aria-label={`Rating ${p.rating} at ${format.runningTime(p.at)}`}
              aria-pressed={isSelected}
              onClick={() => {
                setSelectedId((prev) => (prev === p.id ? null : p.id));
                onSeek(p.at);
              }}
              style={{ left: `${leftPct}%`, top: `${topPct}%` }}
              className={cn(
                "absolute z-10 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-pill border-2 border-primary transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isSelected ? "size-3 bg-primary ring-4 ring-primary/25" : "size-2.5 bg-background hover:scale-125",
              )}
            />
          );
        })}
      </div>
    </div>
  );
}
