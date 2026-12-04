// Seven dots in each of strata-python's four arrangements, from `arrange(kind, 7, seed=3)` (strata-python's
// `arrange` module). The points are the server's output, copied: regenerate them there if the layout changes.
import type { DotPoint } from "../../src";

export const DOT_LAYOUTS: Record<"line" | "array" | "circle" | "scattered", readonly DotPoint[]> = {
  line: [
    [0.08, 0.5],
    [0.22, 0.5],
    [0.36, 0.5],
    [0.5, 0.5],
    [0.64, 0.5],
    [0.78, 0.5],
    [0.92, 0.5],
  ],
  array: [
    [0.08, 0.08],
    [0.5, 0.08],
    [0.92, 0.08],
    [0.08, 0.5],
    [0.5, 0.5],
    [0.92, 0.5],
    [0.08, 0.92],
  ],
  circle: [
    [0.5, 0.1],
    [0.813, 0.251],
    [0.89, 0.589],
    [0.674, 0.86],
    [0.326, 0.86],
    [0.11, 0.589],
    [0.187, 0.251],
  ],
  scattered: [
    [0.606, 0.135],
    [0.298, 0.277],
    [0.916, 0.475],
    [0.28, 0.537],
    [0.717, 0.577],
    [0.091, 0.783],
    [0.613, 0.809],
  ],
};
