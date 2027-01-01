import { isFinal } from "../lib/verdict";
import { BoardPrompt } from "./board-prompt";
import { cn } from "../lib/utils";
import type { SceneData } from "../lib/scene";
import type { EquationFromPictureResponse } from "./equation-from-picture";
import { EquationRows } from "./equation-rows";
import type { ExerciseVerdict } from "./exercise-board";
import { PictureScene } from "./picture-scene";
import { CheckRow, useBoardValue } from "./rule-parts";

// Lines with printed ends, filled from tiles (`strata.maths.equation_from_picture@1`, mode `stated`): card sentences,
// comparisons of stated amounts, a sign between printed expressions, corrections. Shaped that way because:
// - The printed tiles sit in the line, muted, and only the learner's tiles are reported.
// - Digits are one tile each and sit together as one number; the server joins them.
// - A line has no length of its own (it wraps), so it does not say how long the answer is.

/** `strata.maths.equation_from_picture@1` stimulus of a `stated` sheet. */
export type StatedStimulus = {
  kind: "equation_from_picture";
  mode: "stated";
  instruction: string;
  tiles: readonly string[];
  slots: readonly { prefix: readonly string[]; suffix: readonly string[] }[];
  scene?: SceneData;
  text?: string;
};

/** The most tiles the server reads on one line. */
const MAX_TILES = 61;

/** Lines with printed ends to complete from tiles. */
export function StatedComposer({
  stimulus: s,
  value,
  onChange,
  onSubmit,
  verdict = null,
  disabled = false,
  label,
  className,
}: {
  stimulus: StatedStimulus;
  value?: EquationFromPictureResponse;
  onChange?: (next: EquationFromPictureResponse) => void;
  onSubmit?: (response: EquationFromPictureResponse) => void;
  verdict?: ExerciseVerdict | null;
  disabled?: boolean;
  label?: string;
  className?: string;
}) {
  const [held, set] = useBoardValue<EquationFromPictureResponse>(value, () => ({ sentences: [] }), onChange);
  const response = { sentences: s.slots.map((_, i) => held.sentences?.[i] ?? []) };
  const off = disabled || isFinal(verdict);
  return (
    <div role="group" aria-label={label ?? s.instruction} className={cn("flex w-full flex-col gap-4", className)}>
      <BoardPrompt text={s.instruction} speaker="none" small />
      {s.text && <p className="type-body-sm">{s.text}</p>}
      {s.scene && <PictureScene scene={s.scene} alt={s.text ?? "The picture"} disabled />}
      <EquationRows
        writing
        runDigits
        templates={s.slots.map(() => ["_"])}
        frames={s.slots}
        values={response.sentences}
        tiles={s.tiles}
        maxTiles={MAX_TILES}
        statuses={verdict?.item_statuses}
        messages={verdict?.item_messages}
        disabled={off}
        onChange={(sentences) => set({ sentences })}
      />
      <CheckRow value={response} onSubmit={onSubmit} disabled={off} />
    </div>
  );
}
