import { isFinal } from "../lib/verdict";
import { BoardPrompt } from "./board-prompt";
import * as React from "react";
import type { SceneData } from "../lib/scene";
import { cn } from "../lib/utils";
import { Act, Chip, NumberKeys } from "./answer-chips";
import type { EquationFromPictureBoardProps, EquationFromPictureResponse } from "./equation-from-picture";
import { EquationRows } from "./equation-rows";
import { Input } from "./field";
import { MathText } from "./math-text";
import { PictureScene } from "./picture-scene";
import { CheckRow, useBoardValue } from "./rule-parts";

// The learner's own number statements (the MEP `equation-composer`): comparisons and chains, several pictures or
// balances, a hidden number to choose first, signs between neighbouring groups and sentences in words. Shaped that way
// because:
// - It starts with as many lines as are asked for and grows by "Add another line", so an empty sheet of twelve lines
//   does not look like twelve things to do.
// - It reports and never judges: many statements can be right, so the server decides.

/** One picture of a composed sheet. */
export type EquationComposerPanel = {
  /** Absent when the facts are only in the words. */
  scene: SceneData | null;
  alt: string;
  /** A balance's hidden number: the learner picks one of these first. */
  choose?: { name: string; values: readonly number[] };
};

/** `strata.maths.equation_from_picture@1` stimulus of a composed sheet. */
export type EquationComposerStimulus = {
  kind: "equation_from_picture";
  mode: "compose";
  panels: readonly EquationComposerPanel[];
  /** The most lines there can be; an empty template is a free line. */
  slots: readonly { template: readonly string[] }[];
  tiles: readonly string[];
  /** Printed after every line. */
  fixed_side: readonly string[];
  /** How many lines to start with. */
  lines: number;
  /** How many pairs of neighbours take a sign and their difference. */
  annotate: number;
  /** Each line is also said in words. */
  words: boolean;
  instruction: string;
};

/** A sheet of pictures and lines to write true statements about them. */
export function EquationComposer({
  stimulus: s,
  value,
  onChange,
  onSubmit,
  verdict = null,
  disabled = false,
  label,
  className,
}: Omit<EquationFromPictureBoardProps, "stimulus"> & { stimulus: EquationComposerStimulus }) {
  const chooses = s.panels.some((p) => p.choose);
  // An app's saved answer may hold only some fields, or fewer lines than the sheet has room for.
  const complete = (held?: Partial<EquationFromPictureResponse>): EquationFromPictureResponse => ({
    ...held,
    sentences: s.slots.map((_, i) => held?.sentences?.[i] ?? []),
    ...(chooses && { choices: s.panels.map((_, i) => held?.choices?.[i] ?? null) }),
    ...(s.annotate && {
      links: Array.from({ length: s.annotate }, (_, i): [string, string] => held?.links?.[i] ?? ["", ""]),
    }),
    ...(s.words && { words: s.slots.map((_, i) => held?.words?.[i] ?? "") }),
  });
  const [held, set] = useBoardValue<EquationFromPictureResponse>(value, () => complete(), onChange);
  const response = complete(held);
  // A line with only its words written is in use too.
  const used = response.sentences.reduce((n, row, i) => (row.length || response.words?.[i] ? i + 1 : n), 0);
  const [added, setAdded] = React.useState(s.lines);
  const shown = Math.min(s.slots.length, Math.max(added, used));
  const off = disabled || isFinal(verdict);
  const link = (k: number, next: [string, string]) =>
    set({ ...response, links: response.links!.map((l, i) => (i === k ? next : l)) });

  return (
    <div role="group" aria-label={label ?? s.instruction} className={cn("flex w-full flex-col gap-4", className)}>
      <BoardPrompt text={s.instruction} speaker="none" small />
      {s.panels.map((panel, p) => (
        <div key={p} className="flex flex-col items-center gap-2">
          {panel.scene && <PictureScene scene={panel.scene} alt={panel.alt} disabled />}
          {panel.choose && (
            <div
              role="group"
              aria-label={`Choose ${panel.choose.name}`}
              className="flex flex-wrap justify-center gap-1"
            >
              <span className="type-label">{panel.choose.name} is</span>
              {panel.choose.values.map((v) => (
                <Chip
                  key={v}
                  on={response.choices?.[p] === v}
                  disabled={off}
                  label={`${panel.choose!.name} is ${v}`}
                  onPress={() => set({ ...response, choices: response.choices!.map((c, i) => (i === p ? v : c)) })}
                >
                  {v}
                </Chip>
              ))}
            </div>
          )}
        </div>
      ))}
      <EquationRows
        writing
        templates={s.slots.slice(0, shown).map((slot) => (slot.template.length ? slot.template : ["_"]))}
        values={response.sentences.slice(0, shown)}
        tiles={s.tiles}
        suffix={s.fixed_side}
        maxTiles={17}
        statuses={verdict?.item_statuses}
        messages={verdict?.item_messages}
        disabled={off}
        onChange={(rows) => set({ ...response, sentences: response.sentences.map((old, i) => rows[i] ?? old) })}
      />
      {shown < s.slots.length && !off && (
        <div className="flex justify-center">
          <Act onPress={() => setAdded(shown + 1)}>Add another line</Act>
        </div>
      )}
      {s.words &&
        response.words?.slice(0, shown).map((text, i) => (
          <label key={i} className="flex flex-col gap-1 type-label">
            Line {i + 1} in words
            <Input
              value={text}
              disabled={off}
              autoComplete="off"
              onChange={(e) =>
                set({ ...response, words: response.words!.map((w, k) => (k === i ? e.target.value : w)) })
              }
            />
          </label>
        ))}
      {response.links?.map(([sign, difference], k) => (
        <div key={k} className="flex flex-col items-center gap-1">
          <div role="group" aria-label={`Groups ${k + 1} and ${k + 2}`} className="flex gap-1">
            <span className="type-label">
              Group {k + 1} and group {k + 2}
            </span>
            {["<", "=", ">"].map((op) => (
              <Chip
                key={op}
                on={sign === op}
                disabled={off}
                label={`Groups ${k + 1} and ${k + 2} ${op}`}
                onPress={() => link(k, [op, op === "=" ? "" : difference])}
              >
                <MathText>{op}</MathText>
              </Chip>
            ))}
          </div>
          {sign && sign !== "=" && (
            <NumberKeys
              label={`How many between ${k + 1} and ${k + 2}`}
              value={difference === "" ? undefined : Number(difference)}
              disabled={off}
              onValue={(n) => link(k, [sign, String(n)])}
            />
          )}
        </div>
      ))}
      <CheckRow value={response} onSubmit={onSubmit} disabled={off} />
    </div>
  );
}
