import { isFinal } from "../lib/verdict";
import * as React from "react";
import { cn } from "../lib/utils";
import type { ExerciseVerdict } from "./exercise-board";

// Parts shared by the list and puzzle boards (chance lists, own sort, the small interactions and product puzzles): one
// props shape, the things a verdict points at, a coin and a digit's worth of shapes. Kept in one file so they cannot drift.

/** The props every one of these boards takes. */
export type ListBoardProps<S, R> = {
  stimulus: S;
  value?: R;
  onChange?: (next: R) => void;
  onSubmit?: (response: R) => void;
  verdict?: ExerciseVerdict | null;
  disabled?: boolean;
  label?: string;
  className?: string;
};

/** The ids a verdict points out, and whether the board is finished with. */
export function judged(verdict: ExerciseVerdict | null | undefined, disabled: boolean) {
  return { marked: new Set(verdict?.highlight ?? []), off: disabled || isFinal(verdict) };
}

/** The ring a pointed-out thing wears. */
export const MARKED = "ring-2 ring-danger";

/** A coin's words: "2p", "£1". */
export function coinText(p: number): string {
  return p >= 100 && p % 100 === 0 ? `£${p / 100}` : `${p}p`;
}

/** A drawn coin. */
export function Coin({ p, className }: { p: number; className?: string }) {
  return (
    <span
      role="img"
      aria-label={`${coinText(p)} coin`}
      className={cn(
        "inline-flex size-10 items-center justify-center rounded-pill border-2 border-foreground bg-muted type-label tabular-nums",
        className,
      )}
    >
      {coinText(p)}
    </span>
  );
}

const SHAPES: Record<string, React.ReactNode> = {
  circle: <circle cx="20" cy="20" r="16" />,
  oval: <ellipse cx="20" cy="20" rx="18" ry="11" />,
  ellipse: <ellipse cx="20" cy="20" rx="18" ry="11" />,
  semicircle: <path d="M3 28 A17 17 0 0 1 37 28 Z" />,
  triangle: <polygon points="20,4 37,35 3,35" />,
  square: <rect x="6" y="6" width="28" height="28" />,
  rectangle: <rect x="3" y="11" width="34" height="18" />,
  trapezium: <polygon points="11,9 29,9 37,32 3,32" />,
  pentagon: <polygon points="20,3 37,16 31,36 9,36 3,16" />,
  hexagon: <polygon points="11,5 29,5 38,20 29,35 11,35 2,20" />,
  star: <polygon points="20,3 25,15 38,16 28,24 31,36 20,29 9,36 12,24 2,16 15,15" />,
  diamond: <polygon points="20,3 35,20 20,37 5,20" />,
  heart: <path d="M20 36 L4 19 C0 8 15 3 20 13 C25 3 40 8 36 19 Z" />,
};

/** Whether a name is one of the drawn shapes. */
export const isShape = (name: string) => Object.hasOwn(SHAPES, name);

/** A plain drawn shape, in the ink of the text around it. */
export function ShapeArt({ name, className }: { name: string; className?: string }) {
  return (
    <svg viewBox="0 0 40 40" aria-hidden className={cn("size-10", className)} fill="currentColor">
      {SHAPES[name]}
    </svg>
  );
}
