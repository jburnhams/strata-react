import { isFinal } from "../lib/verdict";
import { BoardPrompt } from "./board-prompt";
import { cn } from "../lib/utils";
import type { SceneData } from "../lib/scene";
import type { ExerciseVerdict } from "./exercise-board";
import { EquationComposer, type EquationComposerStimulus } from "./equation-composer";
import { EquationRows } from "./equation-rows";
import { TimesComposer, type TimesStimulus, type TimesResponse } from "./times-composer";
import { PictureScene } from "./picture-scene";
import { StatedComposer, type StatedStimulus } from "./stated-composer";
import { CheckRow, useBoardValue } from "./rule-parts";

// Write the number sentence a picture shows (`strata.maths.equation_from_picture@1`). The picture is `PictureScene`
// (items are drawn, never counted in numerals) and the rows are `EquationRows`. It reports sentences and never judges:
// several sentences can be right, so the server decides.

/** `strata.maths.equation_from_picture@1` stimulus payload. */
export type EquationFromPictureStimulus = {
  kind: "equation_from_picture";
  mode: "fixed" | "family" | "open" | "change";
  scene: SceneData;
  alt: string;
  slots: readonly { template: readonly string[] }[];
  tiles: readonly string[];
  instruction: string;
};

/** The response `check()` reads: one token list per slot, `[]` for an empty one. */
export type EquationFromPictureResponse = {
  sentences: string[][];
  /** A composed sheet's chosen hidden numbers, signs between neighbours and lines in words. */
  choices?: (number | null)[];
  links?: [string, string][];
  words?: string[];
};

/** What the board reports: sentences, or for a `times` sheet its lines, columns and colouring. */
export type EquationFromPictureAnswer = EquationFromPictureResponse | TimesResponse;

type Shared = {
  verdict?: ExerciseVerdict | null;
  disabled?: boolean;
  label?: string;
  className?: string;
};

type Answering<S, R> = Shared & {
  stimulus: S;
  value?: R;
  onChange?: (next: R) => void;
  onSubmit?: (response: R) => void;
};

type Sentences = EquationFromPictureStimulus | EquationComposerStimulus | StatedStimulus;

/** Props of `EquationFromPictureBoard`. The response follows the stimulus: a `times` sheet answers with
 * `TimesResponse`, the others with sentences. A union of stimuli gives a union of props, so the two cannot be crossed. */
export type EquationFromPictureBoardProps<S extends Sentences | TimesStimulus = Sentences> =
  | ([Exclude<S, TimesStimulus>] extends [never]
      ? never
      : Answering<Exclude<S, TimesStimulus>, EquationFromPictureResponse>)
  | ([Extract<S, TimesStimulus>] extends [never] ? never : Answering<Extract<S, TimesStimulus>, TimesResponse>);

function Question({
  stimulus: s,
  value,
  onChange,
  onSubmit,
  verdict = null,
  disabled = false,
  label,
  className,
}: Answering<EquationFromPictureStimulus, EquationFromPictureResponse>) {
  const [response, setResponse] = useBoardValue<EquationFromPictureResponse>(
    value,
    () => ({ sentences: s.slots.map(() => []) }),
    onChange,
  );
  return (
    <div role="group" aria-label={label ?? s.instruction} className={cn("flex w-full flex-col gap-4", className)}>
      <BoardPrompt text={s.instruction} speaker="none" small />
      <PictureScene scene={s.scene} alt={s.alt} disabled />
      <EquationRows
        writing
        templates={s.slots.map((slot) => slot.template)}
        values={response.sentences}
        tiles={s.tiles}
        statuses={verdict?.item_statuses}
        messages={verdict?.item_messages}
        disabled={disabled || isFinal(verdict)}
        onChange={(sentences) => setResponse({ sentences })}
      />
      <CheckRow value={response} onSubmit={onSubmit} disabled={disabled || isFinal(verdict)} />
    </div>
  );
}

/** A picture and rows of tiles to write its number sentences. */
export function EquationFromPictureBoard<S extends Sentences | TimesStimulus = Sentences>(
  props: EquationFromPictureBoardProps<S>,
) {
  // Keyed by the question: the draft and what is picked up must not carry into the next one.
  const key = JSON.stringify(props.stimulus);
  if (props.stimulus.mode === "times")
    return <TimesComposer key={key} {...(props as unknown as Answering<TimesStimulus, TimesResponse>)} />;
  const { stimulus, ...rest } = props as unknown as Answering<Sentences, EquationFromPictureResponse>;
  if (stimulus.mode === "stated") return <StatedComposer key={key} {...rest} stimulus={stimulus} />;
  if (stimulus.mode !== "compose") return <Question key={key} {...rest} stimulus={stimulus} />;
  return <EquationComposer key={key} {...rest} stimulus={stimulus} />;
}
