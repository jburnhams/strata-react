import { ArrowRight } from "lucide-react";
import { cn } from "../lib/utils";
import { numberWord } from "../lib/number-words";

// An operation chain (for the `operation-chain` MEP maths family / `strata.maths.operation_chain@1`): a row of number
// nodes linked by directed arithmetic arrows (`+`, `-`, `*`, `/`). The app owns generation, exact integer division,
// reverse solvability and checking (`strata_python.maths.operation_chain`). Shaped that way because:
// - Nodes and arrows flow left to right in order so learners follow the sequence directly when solving forward and
//   can trace back against the arrows when the starting node is hidden.
// - Raw ASCII ops (`+`, `-`, `*`, `/`) match the generator payload and render as typographic symbols (`+`, `−`, `×`, `÷`).
// - Hidden nodes match `NumberPyramid`: dashed border when blank, primary border when filled, active focus ring, and
//   `success`/`danger` subtle roles when checked. When `onSelectNode` is supplied, only hidden nodes render native
//   `<button type="button">` elements (matching `NumberPyramid`, `StampGrid` and `TileGrid`, where simple slot buttons
//   use native buttons with explicit `aria-label`, `aria-pressed` and base-layer focus rings; React Aria's `Button`
//   was considered and left out for the same reason).

/** Arithmetic operator carried on an `OperationChain` arrow (matches `strata_python.maths.operation_chain`). */
export type OperationChainOp = "+" | "-" | "*" | "/";

/** Props of `OperationChain`. */
export type OperationChainProps = {
  /** Node values in chain order; `null` marks a hidden node the learner must find. Length must be `operations.length + 1`. */
  nodes: readonly (number | null)[];
  /** Directed `[op, operand]` steps connecting `nodes[i]` to `nodes[i + 1]`. */
  operations: readonly (readonly [OperationChainOp, number])[];
  /** Optional learner-entered values keyed by node index. */
  values?: Readonly<Record<number, number | null | undefined>>;
  /** Optional feedback status keyed by node index. */
  statuses?: Readonly<Record<number, "correct" | "wrong">>;
  /** Currently selected hidden node index. */
  active?: number | null;
  /** Called when the learner selects a hidden node. Omit for a read-only diagram. */
  onSelectNode?: (index: number) => void;
  /** Disable interactive hidden-node buttons (for locked/review states). */
  disabled?: boolean;
  /** Accessible name for the chain; defaults to `operationChainWords(...)`. */
  label?: string;
  /** Layout classes at the call site. */
  className?: string;
};

const OP_SYMBOL: Record<OperationChainOp, string> = {
  "+": "+",
  "-": "−",
  "*": "×",
  "/": "÷",
};

const OP_WORD: Record<OperationChainOp, string> = {
  "+": "plus",
  "-": "minus",
  "*": "times",
  "/": "divided by",
};

function sayNum(value: number | null | undefined): string {
  if (value === null || value === undefined) return "blank";
  return numberWord(value) ?? String(value);
}

/** Accessible description of the chain: each node, arrow operation, blank slot and feedback status in order. */
export function operationChainWords(
  nodes: readonly (number | null)[],
  operations: readonly (readonly [OperationChainOp, number])[],
  values?: Readonly<Record<number, number | null | undefined>>,
  statuses?: Readonly<Record<number, "correct" | "wrong">>,
): string {
  const parts: string[] = [];
  for (let i = 0; i < nodes.length; i++) {
    const given = nodes[i]!;
    if (given !== null) {
      parts.push(sayNum(given));
    } else {
      const status = statuses?.[i];
      parts.push(`${sayNum(values?.[i])}${status ? `, ${status}` : ""}`);
    }
    const step = operations[i];
    if (step) {
      parts.push(`${OP_WORD[step[0]]} ${sayNum(step[1])}`);
    }
  }
  return `Operation chain: ${parts.join(", ")}`;
}

/** Directed sequence of numbers connected by arithmetic arrow operations with hidden start, middle or end nodes. */
export function OperationChain({
  nodes,
  operations,
  values,
  statuses,
  active = null,
  onSelectNode,
  disabled = false,
  label,
  className,
}: OperationChainProps) {
  if (nodes.length < 2) {
    throw new RangeError(`an operation chain needs at least 2 nodes, not ${nodes.length}`);
  }
  if (operations.length !== nodes.length - 1) {
    throw new RangeError(`expected ${nodes.length - 1} operations for ${nodes.length} nodes, not ${operations.length}`);
  }
  for (const node of nodes) {
    if (node !== null && !Number.isInteger(node)) {
      throw new RangeError(`node values must be whole numbers or null, not ${node}`);
    }
  }
  for (const [op, operand] of operations) {
    if (!Number.isInteger(operand) || operand <= 0) {
      throw new RangeError(`operation operands must be positive whole numbers, not ${operand}`);
    }
    if (!(op in OP_SYMBOL)) {
      throw new RangeError(`unsupported operation: ${String(op)}`);
    }
  }

  const baseNode =
    "flex h-12 min-w-16 items-center justify-center rounded-control px-3 type-title tabular-nums select-none";

  return (
    <div
      role={onSelectNode ? "group" : "img"}
      aria-label={label ?? operationChainWords(nodes, operations, values, statuses)}
      className={cn("flex w-full flex-wrap items-center justify-center gap-y-4 gap-x-2", className)}
    >
      {nodes.map((given, i) => {
        const entered = given === null ? values?.[i] : undefined;
        const status = given === null ? statuses?.[i] : undefined;
        const isActive = active === i && given === null;
        const hasValue = entered !== null && entered !== undefined;
        const shown = given !== null ? String(given) : hasValue ? String(entered) : "?";
        const state =
          given !== null
            ? "given"
            : status === "correct"
              ? "correct"
              : status === "wrong"
                ? "wrong"
                : hasValue
                  ? "filled"
                  : "hidden";
        const stateClass =
          state === "given"
            ? "border border-border bg-muted text-foreground"
            : state === "correct"
              ? "border-2 border-success bg-success-subtle text-foreground"
              : state === "wrong"
                ? "border-2 border-danger bg-danger-subtle text-foreground"
                : state === "filled"
                  ? "border-2 border-primary bg-card text-foreground"
                  : "border-2 border-dashed border-foreground bg-card text-muted-foreground";
        const nodeClasses = cn(
          baseNode,
          stateClass,
          isActive && "ring-2 ring-primary ring-offset-2 ring-offset-background",
          onSelectNode && given === null && !disabled && "press cursor-pointer hover:bg-accent",
          onSelectNode && given === null && disabled && "cursor-not-allowed opacity-70",
        );
        const step = operations[i];

        return (
          <div key={i} className="flex items-center gap-2">
            {onSelectNode && given === null ? (
              <button
                type="button"
                disabled={disabled}
                data-node={i}
                data-state={state}
                aria-label={`Box ${i + 1}, ${hasValue ? sayNum(entered) : "blank"}${status ? `, ${status}` : ""}`}
                aria-pressed={isActive}
                onClick={() => onSelectNode(i)}
                className={nodeClasses}
              >
                {shown}
              </button>
            ) : (
              <span aria-hidden data-node={i} data-state={state} className={nodeClasses}>
                {shown}
              </span>
            )}
            {step && (
              <div aria-hidden data-operation={i} className="flex min-w-12 flex-col items-center gap-0.5 px-1">
                <span className="rounded-pill border border-border bg-card px-2 py-0.5 type-label text-foreground tabular-nums">
                  {OP_SYMBOL[step[0]]} {step[1]}
                </span>
                <ArrowRight className="size-4 text-muted-foreground" />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
