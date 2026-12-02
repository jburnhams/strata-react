import * as React from "react";
import { Button as AriaButton } from "react-aria-components";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { cn } from "../lib/utils";

// Accessible, React Aria-powered interactive specimen deck / A/B showcase carousel.
// Supports pill navigation, Previous/Next controls, optional auto-advance with pause toggle
// (disabled automatically when `prefers-reduced-motion: reduce`), and controlled or uncontrolled
// active slide selection.

export type SpecimenSlide = {
  id: string;
  label: string;
  content: React.ReactNode;
};

export type SpecimenDeckProps = {
  /** Accessible region name (e.g. `"Interactive A/B specimens"`). */
  label: string;
  /** Optional visible heading in the top bar (defaults to `label`). */
  title?: string;
  slides: readonly SpecimenSlide[];
  /** Controlled active slide id. */
  activeId?: string;
  /** Initial active slide id when uncontrolled (defaults to the first slide). */
  defaultActiveId?: string;
  onActiveChange?: (id: string) => void;
  /** Optional auto-advance interval in ms (e.g. `7000`). Shows a Play/Pause toggle when set. */
  autoAdvanceMs?: number;
  /** Start auto-advancing immediately (default `false`; always off under reduced motion). */
  defaultPlaying?: boolean;
  className?: string;
};

/** Interactive specimen / A/B showcase deck with pill tabs, prev/next controls and optional auto-advance. */
export function SpecimenDeck({
  label,
  title,
  slides,
  activeId: controlledId,
  defaultActiveId,
  onActiveChange,
  autoAdvanceMs,
  defaultPlaying = false,
  className,
}: SpecimenDeckProps) {
  const [internalId, setInternalId] = React.useState(defaultActiveId ?? slides[0]?.id ?? "");
  const playBtnRef = React.useRef<HTMLButtonElement | null>(null);
  const [playing, setPlaying] = React.useState(() => {
    if (!defaultPlaying || !autoAdvanceMs) return false;
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      return false;
    }
    return true;
  });

  const activeId = controlledId ?? internalId;
  const currentIdx = Math.max(
    0,
    slides.findIndex((s) => s.id === activeId),
  );
  const current = slides[currentIdx] ?? slides[0];

  const selectByIndex = React.useCallback(
    (nextIdx: number) => {
      if (slides.length === 0) return;
      const wrapped = ((nextIdx % slides.length) + slides.length) % slides.length;
      const nextId = slides[wrapped]!.id;
      if (controlledId === undefined) setInternalId(nextId);
      onActiveChange?.(nextId);
    },
    [slides, controlledId, onActiveChange],
  );

  React.useEffect(() => {
    if (!playing || !autoAdvanceMs || slides.length <= 1) return;
    const timer = window.setInterval(() => {
      selectByIndex(currentIdx + 1);
    }, autoAdvanceMs);
    return () => window.clearInterval(timer);
  }, [playing, autoAdvanceMs, slides.length, currentIdx, selectByIndex]);

  if (!current) return null;

  return (
    <section
      aria-roledescription="carousel"
      aria-label={label}
      onFocusCapture={(e) => {
        if (playing && e.target !== playBtnRef.current) {
          setPlaying(false);
        }
      }}
      className={cn("overflow-hidden rounded-surface border border-border bg-card text-card-foreground", className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-sunken px-4 py-2.5">
        <span className="type-label text-foreground">{title ?? label}</span>

        <div role="group" aria-label={`${label} slides`} className="flex flex-wrap items-center gap-1">
          {slides.map((s, i) => {
            const isSelected = i === currentIdx;
            return (
              <AriaButton
                key={s.id}
                aria-pressed={isSelected}
                onPress={() => {
                  setPlaying(false);
                  selectByIndex(i);
                }}
                className={cn(
                  "cursor-pointer rounded-pill px-2.5 py-1 type-caption transition-state focus-visible:outline-2 focus-visible:outline-ring",
                  isSelected
                    ? "bg-primary font-medium text-primary-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {s.label}
              </AriaButton>
            );
          })}
        </div>

        <div className="flex items-center gap-1">
          {autoAdvanceMs && slides.length > 1 && (
            <AriaButton
              ref={playBtnRef}
              aria-label={playing ? "Pause slideshow" : "Play slideshow"}
              aria-pressed={playing}
              onPress={() => setPlaying((p) => !p)}
              className="cursor-pointer rounded-control border border-border bg-card p-1 text-muted-foreground transition-state hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              {playing ? <Pause aria-hidden className="size-3.5" /> : <Play aria-hidden className="size-3.5" />}
            </AriaButton>
          )}
          <AriaButton
            aria-label="Previous slide"
            onPress={() => {
              setPlaying(false);
              selectByIndex(currentIdx - 1);
            }}
            className="cursor-pointer rounded-control border border-border bg-card p-1 text-muted-foreground transition-state hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <ChevronLeft aria-hidden className="size-4" />
          </AriaButton>
          <AriaButton
            aria-label="Next slide"
            onPress={() => {
              setPlaying(false);
              selectByIndex(currentIdx + 1);
            }}
            className="cursor-pointer rounded-control border border-border bg-card p-1 text-muted-foreground transition-state hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <ChevronRight aria-hidden className="size-4" />
          </AriaButton>
        </div>
      </div>

      <div key={current.id} role="tabpanel" aria-label={current.label} className="p-5">
        {current.content}
      </div>
    </section>
  );
}
