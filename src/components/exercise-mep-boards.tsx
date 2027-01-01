import * as React from "react";
import { Check } from "lucide-react";
import { isFinal, isUnjudged } from "../lib/verdict";
import { ArrangePiecesBoard, type ArrangePiecesStimulus } from "./arrange-pieces-board";
import { BasketAdditionsBoard, type BasketStimulus } from "./basket-additions";
import { ChanceListsBoard, type ChanceListsStimulus } from "./chance-lists";
import { HeardCountBoard, type HeardCountResponse, type HeardCountStimulus } from "./heard-count";
import { MarkCorrectBoard, type MarkCorrectStimulus } from "./mark-correct";
import { NumberCrosswordBoard, type CrosswordStimulus } from "./number-crossword";
import { OwnSortBoard, type OwnSortStimulus } from "./own-sort";
import { ProductPuzzlesBoard, type ProductPuzzleStimulus } from "./product-puzzles";
import { RoundRouteBoard, type RoundRouteStimulus } from "./round-route";
import { ArrowDiagramBoard, type ArrowDiagramStimulus } from "./arrow-diagram";
import { Button } from "./button";
import { CalendarDaysBoard, type CalendarDaysStimulus } from "./calendar-days";
import { CoinModelBoard, type CoinModelStimulus } from "./coin-model";
import { CombinationsBoard, type CombinationsStimulus } from "./combinations";
import { GrowingPatternBoard, type GrowingPatternStimulus } from "./growing-pattern";
import { ComparisonCountBoard, type ComparisonCountStimulus } from "./comparison-count";
import { EquationFromPictureBoard, type EquationFromPictureStimulus } from "./equation-from-picture";
import type { ExerciseVerdict } from "./exercise-board";
import { GameEngineBoard, type GameAction, type GameEngineStimulus, type GameView } from "./game-board";
import { ClockSetBoard, type ClockSetStimulus } from "./clock-set";
import { CubeBuildBoard, type CubesStimulus } from "./cube-build";
import { RodBuildBoard, type RodsStimulus } from "./rod-build";
import type { GuessAction, GuessView } from "./guess-board";
import { DiagramEntryBoard, type DiagramEntryStimulus } from "./diagram-entry";
import { DrawCutBoard, type DrawCutStimulus } from "./draw-cut-board";
import { RulerBoard, type RulerStimulus } from "./ruler-board";
import { GridWorkBoard, type GridWorkStimulus } from "./grid-work";
import { InequalitySetBoard, type InequalitySetStimulus } from "./inequality-set";
import { ManipulativesBoard, type ManipulativesResponse, type ManipulativesStimulus } from "./manipulatives";
import {
  MeasurementConversionBoard,
  NumberOrderBoard,
  PlaceValueBoard,
  RomanNumeralsBoard,
  ShapePropertiesBoard,
  type MeasurementConversionStimulus,
  type NumberOrderStimulus,
  type PlaceValueStimulus,
  type RomanNumeralsStimulus,
  type ShapePropertiesStimulus,
} from "./number-boards";
import { MeasureCompareBoard, type MeasureCompareStimulus } from "./measure-compare";
import { MirrorFoldBoard, type MirrorFoldStimulus } from "./mirror-fold";
import type { SymmetryStimulus } from "./symmetry-board";
import type { TimesStimulus } from "./times-composer";
import { NumberLineMarkingBoard, type NumberLineMarkingStimulus } from "./number-line-marking";
import { OpenAnswerBoard, type RubricResponse, type RubricStimulus, type RubricVerdict } from "./open-answer";
import { PartWholeBoard, type PartWholeStimulus } from "./part-whole";
import { PathCountBoard, type PathCountStimulus } from "./path-count";
import { PatternContinueBoard, type PatternContinueStimulus } from "./pattern-continue";
import type { InkRecorder } from "../lib/ink-recording";
import { PenCanvasBoard, type PenCanvasStimulus } from "./pen-canvas";
import type { SceneEvent, SceneState } from "../lib/scene";
import { PictureSceneBoard, type PictureSceneStimulus } from "./picture-scene";
import { PositionOrdinalBoard, type PositionOrdinalStimulus } from "./position-ordinal";
import { RuleRewriteBoard, type RuleRewriteStimulus } from "./rule-rewrite";
import { SequenceRuleBoard, type SequenceRuleStimulus } from "./sequence-rule";
import {
  SpokenAnswerBoard,
  type SpokenAnswerBoardProps,
  type SpokenAnswerResponse,
  type SpokenAnswerStimulus,
  type SpokenTurnResult,
} from "./spoken-answer";
import { ValueEntryBoard, type ValueEntryStimulus } from "./value-entry";
import { ShapeAttributesBoard, type ShapeAttributesStimulus } from "./shape-attributes";
import {
  BranchingArrowsBoard,
  ClassificationBoard,
  FoldLinesBoard,
  NumberGridBoard,
  PrimeListBoard,
  FactorListBoard,
  MissingDigitBoard,
  type BranchingArrowsStimulus,
  type ClassificationStimulus,
  type FoldLinesStimulus,
  type NumberGridStimulus,
  type PrimeListStimulus,
  type FactorListStimulus,
  type MissingDigitStimulus,
} from "./sorting-boards";
import { WordProblemStoryBoard, type WordProblemStoryStimulus } from "./word-problem-story";

// The picture, pen and game boards behind `ExerciseBoard`. Unlike the nine slot boards, each of these owns its own
// Check button and draws its own marks, so this file only adapts their props to the dispatcher's one shape. Which of
// them say the verdict's sentence themselves is recorded here, so the dispatcher says it exactly once.

/** Union of the stimulus payloads drawn by the picture, pen and game boards. */
export type MepBoardStimulus =
  | ArrangePiecesStimulus
  | ArrowDiagramStimulus
  | BranchingArrowsStimulus
  | ClassificationStimulus
  | FoldLinesStimulus
  | NumberGridStimulus
  | PrimeListStimulus
  | FactorListStimulus
  | MissingDigitStimulus
  | DiagramEntryStimulus
  | DrawCutStimulus
  | RulerStimulus
  | BasketStimulus
  | ChanceListsStimulus
  | HeardCountStimulus
  | MarkCorrectStimulus
  | CrosswordStimulus
  | OwnSortStimulus
  | ProductPuzzleStimulus
  | RoundRouteStimulus
  | CalendarDaysStimulus
  | ClockSetStimulus
  | CoinModelStimulus
  | CombinationsStimulus
  | GrowingPatternStimulus
  | ComparisonCountStimulus
  | EquationFromPictureStimulus
  | GameEngineStimulus
  | GridWorkStimulus
  | InequalitySetStimulus
  | ManipulativesStimulus
  | RodsStimulus
  | CubesStimulus
  | MeasureCompareStimulus
  | MirrorFoldStimulus
  | SymmetryStimulus
  | TimesStimulus
  | NumberLineMarkingStimulus
  | PartWholeStimulus
  | PathCountStimulus
  | PatternContinueStimulus
  | PenCanvasStimulus
  | (PictureSceneStimulus & { kind: "picture_scene" })
  | PositionOrdinalStimulus
  | RubricStimulus
  | RuleRewriteStimulus
  | SpokenAnswerStimulus
  | SequenceRuleStimulus
  | ShapeAttributesStimulus
  | ValueEntryStimulus
  | NumberOrderStimulus
  | PlaceValueStimulus
  | RomanNumeralsStimulus
  | MeasurementConversionStimulus
  | ShapePropertiesStimulus
  | WordProblemStoryStimulus;

/** How an app plays a `game_engine` round: the server's latest view, and where a player's action goes. */
export type ExerciseGame = {
  view?: GameView | GuessView;
  onAction?: (action: GameAction | GuessAction) => void;
};

/** What `ExerciseBoard` hands one of these boards. */
export type MepBoardProps = {
  stimulus: unknown;
  value: unknown;
  onChange: (next: unknown) => void;
  onSubmit: ((response: unknown) => void) | undefined;
  submitLabel: string;
  verdict: ExerciseVerdict | null;
  disabled: boolean;
  game?: ExerciseGame;
  label?: string;
  privacyGuaranteed?: boolean;
  values?: Readonly<Record<string, string>>;
  art?: (id: string) => string | undefined;
  recorder?: InkRecorder;
  onUnavailable?: () => void;
  recognise?: SpokenAnswerBoardProps["recognise"];
};

type Entry = {
  /** True when the board prints `verdict.feedback` (or its own Right / Not yet) itself. */
  saysVerdict: boolean;
  render: (props: MepBoardProps) => React.ReactNode;
};

// The dispatcher's contract is `unknown` in, `unknown` out; the server has already validated the payload against `kind`.
type Loose = React.ComponentType<Record<string, unknown>>;
const plain = (Board: unknown, saysVerdict: boolean): Entry => ({
  saysVerdict,
  render: ({ stimulus, value, onChange, onSubmit, verdict, disabled, label, values, art, recorder }) => {
    const B = Board as Loose;
    return (
      <B
        stimulus={stimulus}
        value={value}
        onChange={onChange}
        onSubmit={onSubmit}
        verdict={verdict}
        disabled={disabled}
        label={label}
        values={values}
        art={art}
        recorder={recorder}
      />
    );
  },
});

function rubricVerdict(v: ExerciseVerdict | null): RubricVerdict | null {
  if (!v) return null;
  const status: RubricVerdict["status"] = v.correct
    ? "correct"
    : v.reason === "answered" || v.reason === "unsure" || v.reason === "unscored"
      ? v.reason
      : v.reason === "review"
        ? "unsure"
        : v.score > 0
          ? "partial"
          : "incorrect";
  return { status, reason: v.reason, ...(v.feedback ? { feedback: v.feedback } : {}) };
}

function RubricEntry({ stimulus, value, onChange, onSubmit, verdict, disabled, privacyGuaranteed }: MepBoardProps) {
  return (
    <OpenAnswerBoard
      stimulus={stimulus as RubricStimulus}
      value={value as RubricResponse | undefined}
      privacyGuaranteed={privacyGuaranteed}
      onChange={onChange}
      onSubmit={onSubmit}
      verdict={rubricVerdict(verdict)}
      // Finished but not judged: the words are shown, and the answer cannot be changed or sent again.
      disabled={disabled || isUnjudged(verdict)}
    />
  );
}

function ManipulativesEntry(props: MepBoardProps) {
  // The two building boards share the generator and `kind`; `mode` says which.
  const mode = (props.stimulus as { mode?: string }).mode;
  if (mode === "rods" || mode === "cubes") {
    const Board = (mode === "rods" ? RodBuildBoard : CubeBuildBoard) as unknown as Loose;
    return (
      <Board
        stimulus={props.stimulus}
        value={props.value}
        onChange={props.onChange}
        onSubmit={props.onSubmit}
        verdict={props.verdict}
        disabled={props.disabled}
      />
    );
  }
  return <PlacingEntry {...props} />;
}

function PlacingEntry({ stimulus, value, onChange, onSubmit, verdict, disabled }: MepBoardProps) {
  const s = stimulus as ManipulativesStimulus;
  return (
    <ManipulativesBoard
      stimulus={s}
      value={value as ManipulativesResponse | undefined}
      onChange={onChange}
      onSubmit={onSubmit}
      verdict={
        verdict && {
          correct: verdict.correct,
          ...(verdict.feedback ? { message: verdict.feedback } : {}),
          // `strata_python.manipulatives.feedback`: a status per box, then the statement and failing rules.
          rules: verdict.item_messages?.flatMap((message) => (message ? [{ passed: false, message }] : [])),
          zones: Object.fromEntries(s.zones.map((z, i) => [z.id, verdict.item_statuses?.[i] ?? undefined])),
        }
      }
      disabled={disabled}
    />
  );
}

function PictureSceneEntry({ stimulus, value, onChange, onSubmit, submitLabel, verdict, disabled }: MepBoardProps) {
  return (
    <div className="grid justify-items-center gap-4">
      <PictureSceneBoard
        stimulus={stimulus as PictureSceneStimulus}
        value={value as { events: SceneEvent[]; state: SceneState } | undefined}
        onChange={onChange}
        verdict={verdict}
        disabled={disabled || isFinal(verdict)}
      />
      {onSubmit && (
        <Button
          variant="default"
          size="lg"
          disabled={disabled || isFinal(verdict)}
          onPress={() => onSubmit(value ?? { events: [], state: {} })}
        >
          <Check aria-hidden />
          {submitLabel}
        </Button>
      )}
    </div>
  );
}

/** `stimulus.kind` → board, for every kind that is not one of the nine slot boards. */
export const MEP_BOARDS: Readonly<Record<MepBoardStimulus["kind"], Entry>> = {
  arrange_pieces: plain(ArrangePiecesBoard, true),
  arrow_diagram: plain(ArrowDiagramBoard, false),
  basket_additions: plain(BasketAdditionsBoard, false),
  branching_arrows: plain(BranchingArrowsBoard, false),
  classification: plain(ClassificationBoard, false),
  fold_lines: plain(FoldLinesBoard, false),
  number_grid: plain(NumberGridBoard, false),
  prime_list: plain(PrimeListBoard, false),
  factor_list: plain(FactorListBoard, false),
  missing_digit: plain(MissingDigitBoard, false),
  chance_lists: plain(ChanceListsBoard, false),
  heard_count: {
    saysVerdict: false,
    render: ({ stimulus, value, onChange, onSubmit, verdict, disabled, label, onUnavailable }) => (
      <HeardCountBoard
        stimulus={stimulus as HeardCountStimulus}
        value={value as HeardCountResponse | undefined}
        onChange={onChange}
        onSubmit={onSubmit}
        onUnavailable={onUnavailable}
        verdict={verdict}
        disabled={disabled}
        label={label}
      />
    ),
  },
  mark_correct: plain(MarkCorrectBoard, false),
  number_crossword: plain(NumberCrosswordBoard, false),
  own_sort: plain(OwnSortBoard, false),
  product_puzzles: plain(ProductPuzzlesBoard, false),
  round_route: plain(RoundRouteBoard, false),
  calendar_days: plain(CalendarDaysBoard, true),
  clock_set: plain(ClockSetBoard, true),
  coin_model: plain(CoinModelBoard, false),
  combinations: plain(CombinationsBoard, false),
  comparison_count: plain(ComparisonCountBoard, true),
  diagram_entry: plain(DiagramEntryBoard, false),
  draw_cut: plain(DrawCutBoard, true),
  equation_from_picture: plain(EquationFromPictureBoard, false),
  game_engine: {
    saysVerdict: true,
    render: ({ stimulus, onChange, onSubmit, verdict, disabled, game, label }) => (
      <GameEngineBoard
        stimulus={stimulus as GameEngineStimulus}
        view={game?.view}
        onAction={game?.onAction}
        onChange={onChange}
        onSubmit={onSubmit}
        verdict={verdict}
        disabled={disabled}
        label={label}
      />
    ),
  },
  grid_work: plain(GridWorkBoard, true),
  growing_pattern: plain(GrowingPatternBoard, false),
  inequality_set: plain(InequalitySetBoard, false),
  manipulatives: { saysVerdict: true, render: (p) => <ManipulativesEntry {...p} /> },
  measure_compare: plain(MeasureCompareBoard, true),
  mirror_fold: plain(MirrorFoldBoard, true),
  number_line_marking: plain(NumberLineMarkingBoard, false),
  part_whole: plain(PartWholeBoard, false),
  path_count: plain(PathCountBoard, true),
  pattern_continue: plain(PatternContinueBoard, false),
  pen_canvas: plain(PenCanvasBoard, true),
  picture_scene: { saysVerdict: false, render: (p) => <PictureSceneEntry {...p} /> },
  position_ordinal: plain(PositionOrdinalBoard, true),
  ruler: plain(RulerBoard, true),
  rubric: { saysVerdict: true, render: (p) => <RubricEntry {...p} /> },
  spoken_answer: {
    // The board marks each turn; the dispatcher says the verdict's own sentence, so a turn does not say it again.
    saysVerdict: false,
    render: ({ stimulus, value, onChange, onSubmit, verdict, disabled, label, recognise }) => (
      <SpokenAnswerBoard
        stimulus={stimulus as SpokenAnswerStimulus}
        value={value as SpokenAnswerResponse | undefined}
        onChange={onChange}
        onSubmit={onSubmit}
        // `maths_feedback` puts each turn's mark beside the verdict.
        results={(verdict as { turns?: readonly SpokenTurnResult[] } | null)?.turns?.map((t) =>
          t.feedback === verdict?.feedback ? { ...t, feedback: undefined } : t,
        )}
        disabled={disabled || isFinal(verdict)}
        label={label}
        recognise={recognise}
      />
    ),
  },
  rule_rewrite: plain(RuleRewriteBoard, false),
  sequence_rule: plain(SequenceRuleBoard, false),
  shape_attributes: plain(ShapeAttributesBoard, true),
  value_entry: plain(ValueEntryBoard, false),
  number_order: plain(NumberOrderBoard, false),
  place_value: plain(PlaceValueBoard, false),
  roman_numerals: plain(RomanNumeralsBoard, false),
  measurement_conversion: plain(MeasurementConversionBoard, false),
  shape_properties: plain(ShapePropertiesBoard, false),
  word_problem_story: plain(WordProblemStoryBoard, false),
};

/** Every `stimulus.kind` of the picture, pen and game boards (`rubric` is `strata.maths.rubric_marker@1`). */
export const MEP_BOARD_KINDS = Object.keys(MEP_BOARDS) as readonly MepBoardStimulus["kind"][];

/** The entry for a kind, or `undefined`; `kind` is server data, so inherited object keys are refused. */
export function mepBoard(kind: string): Entry | undefined {
  return Object.hasOwn(MEP_BOARDS, kind) ? MEP_BOARDS[kind as MepBoardStimulus["kind"]] : undefined;
}

/** True when a board's own words would call an unjudged answer wrong, so the dispatcher hides the verdict from it. */
export function hidesVerdict(kind: string, verdict: ExerciseVerdict | null): boolean {
  // The open-answer and spoken boards have words of their own for each unjudged status, so they keep the verdict.
  // An open pattern asks "What is your rule?" of an unjudged answer.
  return kind !== "rubric" && kind !== "spoken_answer" && kind !== "pattern_continue" && isUnjudged(verdict);
}
