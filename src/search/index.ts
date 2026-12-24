// `strata-react/search`: search algorithms in plain TypeScript, with no React, DOM or Node, so they run in a web worker
// and in Node alike. Every one maximises, and every random choice comes from a seed, so a run replays.
export { createRng, type Rng } from "./rng";
export {
  accept,
  anneal,
  annealState,
  annealSubset,
  spaceNeighbour,
  spacePoints,
  type AnnealOptions,
  type AnnealStateOptions,
  type AnnealStep,
  type AnnealSubsetOptions,
  type Space,
} from "./anneal";
export {
  addResult,
  newRecord,
  pointKey,
  ranking,
  recordGap,
  recordMean,
  recordValue,
  type EvalResult,
  type Evaluate,
  type Item,
  type Point,
  type SearchRecord,
} from "./record";
export { clearlyBehind, race, raceOrder, rungSizes, type RaceOptions } from "./race";
export {
  beamSearch,
  type BeamDepth,
  type BeamOption,
  type BeamOptions,
  type BeamOutcome,
  type BeamResult,
  type BeamScoring,
} from "./beam";
export { orderWithPrecedence, type OrderProblem, type OrderResult } from "./order";
export { crossEntropy, type CrossEntropyOptions, type CrossEntropyResult, type CrossEntropyScoring } from "./cem";
export { paretoFront } from "./pareto";
export { bootstrapInterval, wilson, type Interval } from "./stats";
