import { cn } from "../lib/utils";

// The number a counted thing gets as the count passes it; the newest is filled, so the eye follows.

/** A step number laid on the corner of a counted thing (its parent is `relative`). */
export function StepMark({ n, current }: { n: number; current: boolean }) {
  return (
    <span
      data-step={n}
      className={cn(
        "absolute -top-2 -right-2 z-10 grid size-6 place-items-center rounded-pill border-2 border-primary type-caption tabular-nums",
        current ? "enter-moment bg-primary text-primary-foreground" : "bg-card text-foreground",
      )}
    >
      {n}
    </span>
  );
}
