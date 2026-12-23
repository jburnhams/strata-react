import type * as React from "react";
import { cn } from "../lib/utils";
import type { SceneData } from "../lib/scene";
import type { ExerciseVerdict } from "./exercise-board";
import { EquationComposer, type EquationComposerStimulus } from "./equation-composer";
import { EquationRows } from "./equation-rows";
import { TimesComposer, type TimesStimulus, type TimesResponse } from "./times-composer";
import { PictureScene } from "./picture-scene";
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

/** Props of `EquationFromPictureBoard`. */
export type EquationFromPictureBoardProps = {
  stimulus: EquationFromPictureStimulus | EquationComposerStimulus | TimesStimulus;
  value?: EquationFromPictureResponse;
  onChange?: (next: EquationFromPictureResponse) => void;
  onSubmit?: (response: EquationFromPictureResponse) => void;
  verdict?: ExerciseVerdict | null;
  disabled?: boolean;
  label?: string;
  className?: string;
};

function Question({
  stimulus: s,
  value,
  onChange,
  onSubmit,
  verdict = null,
  disabled = false,
  label,
  className,
}: Omit<EquationFromPictureBoardProps, "stimulus"> & { stimulus: EquationFromPictureStimulus }) {
  const [response, setResponse] = useBoardValue<EquationFromPictureResponse>(
    value,
    () => ({ sentences: s.slots.map(() => []) }),
    onChange,
  );
  return (
    <div role="group" aria-label={label ?? s.instruction} className={cn("flex w-full flex-col gap-4", className)}>
      <p className="type-body">{s.instruction}</p>
      <PictureScene scene={s.scene} alt={s.alt} disabled />
      <EquationRows
        writing
        templates={s.slots.map((slot) => slot.template)}
        values={response.sentences}
        tiles={s.tiles}
        statuses={verdict?.item_statuses}
        messages={verdict?.item_messages}
        disabled={disabled || !!verdict}
        onChange={(sentences) => setResponse({ sentences })}
      />
      <CheckRow value={response} onSubmit={onSubmit} disabled={disabled || !!verdict} />
    </div>
  );
}

/** A picture and rows of tiles to write its number sentences. */
export function EquationFromPictureBoard(props: EquationFromPictureBoardProps) {
  // Keyed by the question: the draft and what is picked up must not carry into the next one.
  const key = JSON.stringify(props.stimulus);
  const { stimulus } = props;
  if (stimulus.mode === "times")
    return (
      <TimesComposer
        key={key}
        {...(props as unknown as React.ComponentProps<typeof TimesComposer>)}
        stimulus={stimulus}
      />
    );
  if (stimulus.mode !== "compose") return <Question key={key} {...props} stimulus={stimulus} />;
  return <EquationComposer key={key} {...props} stimulus={stimulus} />;
}
