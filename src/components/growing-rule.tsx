import { cn } from "../lib/utils";
import { format } from "../lib/format";
import { Button } from "./button";
import { useSteps } from "./gesture";

// A rule given as chips, for `GrowingPatternBoard`: tap + − × in order, then the number pad gives each its number. The
// steps go round and round. After a wrong check the learner's own rule is run from the first number, one term at a time,
// against what they wrote; nothing of an expected rule is known here.

/** One step of a rule: a sign and its number, null until one is given. */
export type RuleStep = [string, number | null];

const OPS = [
  { op: "+", word: "add" },
  { op: "\u2212", word: "take away" },
  { op: "\u00d7", word: "times" },
] as const;
const word = (op: string) => OPS.find((o) => o.op === op)?.word ?? op;

/** Props of `RuleChips`. */
export type RuleChipsProps = {
  name: string;
  steps: RuleStep[];
  onSteps: (next: RuleStep[]) => void;
  disabled: boolean;
};

/** The chips of one rule and the pad that fills the last one. */
export function RuleChips({ name, steps, onSteps, disabled }: RuleChipsProps) {
  const last = steps.at(-1);
  const digit = (d: number) => {
    const n = (last![1] ?? 0) * 10 + d;
    if (n <= 1000) onSteps([...steps.slice(0, -1), [last![0], n]]);
  };
  return (
    <div role="group" aria-label={`Rule for ${name}`} className="grid justify-items-center gap-2">
      <ol aria-label="Your steps" className="flex min-h-12 flex-wrap justify-center gap-2">
        {steps.map(([op, n], i) => (
          <li
            key={i}
            aria-label={`${word(op)} ${n ?? "what"}`}
            className="enter-moment rounded-control border-2 border-border bg-card px-3 py-2 type-title tabular-nums"
          >
            {op} {n ?? "?"}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap justify-center gap-2">
        {OPS.map((o) => (
          <Button
            key={o.op}
            variant="outline"
            size="lg"
            aria-label={`Step: ${o.word}`}
            disabled={disabled || steps.length >= 6 || last?.[1] === null}
            onPress={() => onSteps([...steps, [o.op, null]])}
          >
            {o.op}
          </Button>
        ))}
        <Button variant="ghost" size="lg" disabled={disabled || !last} onPress={() => onSteps(steps.slice(0, -1))}>
          Remove step
        </Button>
      </div>
      <div role="group" aria-label={`Numbers for ${name}`} className="flex max-w-xs flex-wrap justify-center gap-1">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((d) => (
          <Button key={d} variant="outline" className="size-12" disabled={disabled || !last} onPress={() => digit(d)}>
            {d}
          </Button>
        ))}
      </div>
    </div>
  );
}

/** The learner's rule run over the numbers, one term at a time, up to where it stops agreeing. */
export function RuleWalk({ line, steps }: { line: readonly string[]; steps: readonly RuleStep[] }) {
  const usable = steps.length > 0 && steps.every(([, n]) => n !== null);
  const said: { text: string; agrees: boolean }[] = [];
  let at = Number(line[0]?.replace("\u2212", "-"));
  for (let i = 1; usable && i < line.length; i++) {
    const [op, n] = steps[(i - 1) % steps.length]!;
    const next = op === "+" ? at + n! : op === "\u2212" ? at - n! : at * n!;
    const written = line[i] ?? "";
    const agrees = written !== "" && Number(written.replace("\u2212", "-")) === next;
    said.push({
      agrees,
      text: `${format.integer(at)} ${word(op)} ${format.integer(n!)} is ${format.integer(next)}${agrees ? "" : `, you wrote ${written || "nothing"}`}`,
    });
    if (!agrees) break;
    at = next;
  }
  const shown = useSteps(said.length, 700, said.map((s) => s.text).join(";"));
  if (!said.length) return null;
  return (
    <ol aria-label="Your rule, step by step" data-walk className="flex flex-wrap justify-center gap-2">
      {said.slice(0, shown).map((s, i) => (
        <li
          key={i}
          className={cn(
            "enter-moment rounded-control px-2 type-body-sm",
            s.agrees ? "bg-info-subtle" : "bg-danger-subtle",
          )}
        >
          {s.text}
        </li>
      ))}
    </ol>
  );
}
