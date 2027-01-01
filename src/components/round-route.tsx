import { BoardPrompt } from "./board-prompt";
import * as React from "react";
import { Undo2 } from "lucide-react";
import { cn } from "../lib/utils";
import { Button } from "./button";
import { judged, MARKED, type ListBoardProps } from "./list-parts";
import { RouteNet } from "./route-net";
import { CheckRow, DigitBox, useBoardValue } from "./rule-parts";
import { WriteNumber } from "./write-number";

// Plan a walk past every place and back, and add up its length (`strata.maths.round_route@1`, MEP
// `other-interactions`). Shaped that way because:
// - Tap places in turn or draw along the paths; only a place joined to the last one is taken, and Undo takes back a step.
// - The names walked are listed; no running total, since adding the lengths is the exercise.

/** `strata.maths.round_route@1` stimulus payload. */
export type RoundRouteStimulus = {
  kind: "round_route";
  nodes: readonly { id: string; label: string; x: number; y: number }[];
  edges: readonly { a: string; b: string; m: number }[];
  start: string;
  parts: readonly { id: string; max?: number }[];
  prompt: string;
};

/** The response `check()` reads, keyed by part id. */
export type RoundRouteResponse = Record<string, { route: string[]; length: number | null }>;

type Props = ListBoardProps<RoundRouteStimulus, RoundRouteResponse>;

function Board({ stimulus: s, value, onChange, onSubmit, verdict, disabled = false, label, className }: Props) {
  const [response, set] = useBoardValue<RoundRouteResponse>(value, () => ({}), onChange);
  const [said, setSaid] = React.useState("");
  const { marked, off } = judged(verdict, disabled);
  const name = (id: string) => s.nodes.find((n) => n.id === id)?.label ?? id;
  return (
    <div
      role="group"
      aria-label={label ?? s.prompt}
      className={cn("flex w-full flex-col items-center gap-4", className)}
    >
      <BoardPrompt text={s.prompt} speaker="none" small />
      {s.parts.map((part, k) => {
        const mine = response[part.id] ?? { route: [], length: null };
        const put = (next: typeof mine) => set({ ...response, [part.id]: next });
        const tag = s.parts.length > 1 ? `Walk ${String.fromCharCode(97 + k)}` : "Your walk";
        return (
          <section
            key={part.id}
            aria-label={tag}
            className={cn(
              "grid w-full justify-items-center gap-2 rounded-surface border border-border p-3",
              marked.has(part.id) && MARKED,
            )}
          >
            <h3 className="type-label">
              {tag}
              {part.max !== undefined && `: less than ${part.max} m`}
            </h3>
            <RouteNet
              label={tag}
              nodes={s.nodes}
              edges={s.edges.map((e) => ({ a: e.a, b: e.b, text: `${e.m} m` }))}
              path={mine.route}
              disabled={off}
              onStep={(id) => {
                setSaid("");
                put({ ...mine, route: [...mine.route, id] });
              }}
              onRefuse={(id) => setSaid(`There is no path from ${name(mine.route.at(-1)!)} to ${name(id)}.`)}
            />
            <p className="type-body-sm text-center" aria-label={`${tag} so far`}>
              {mine.route.length ? mine.route.map(name).join(", ") : "Tap the places in turn."}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button
                variant="outline"
                disabled={off || !mine.route.length}
                onPress={() => put({ ...mine, route: mine.route.slice(0, -1) })}
              >
                <Undo2 aria-hidden />
                Undo step
              </Button>
              <span className="flex items-center gap-1 type-title">
                <DigitBox
                  label={`${tag}: length in metres`}
                  value={mine.length}
                  disabled={off}
                  onValue={(length) => put({ ...mine, length })}
                />
                m
              </span>
              <WriteNumber into={`${tag} length`} disabled={off} onUse={(d) => put({ ...mine, length: Number(d) })} />
            </div>
          </section>
        );
      })}
      <p role="status" className="type-body-sm">
        {said}
      </p>
      <CheckRow value={response} onSubmit={onSubmit} disabled={off} />
    </div>
  );
}

/** Walk past every place and back on a map, and write the length. */
export function RoundRouteBoard(props: Props) {
  return <Board key={JSON.stringify(props.stimulus)} {...props} />;
}
