import * as React from "react";
import { cn } from "../lib/utils";
import { Button } from "./button";
import { NativeSelect } from "./field";

// A branching (dichotomous) key that the learner builds from the features they can see on specimen cards
// (learning-research `museum_evidence_desk`, "Build a key"). Shaped that way because:
// - The key is the answer, as data: a question `{ask, yes, no}` or an end `{name}`, the shape strata-python
//   `science.check_key` walks. The app owns it; the board only proposes the next one.
// - Each end is chosen with two native selects (ask a yes/no question, or give it a name), which work by touch, mouse and
//   keys alike; the tree is nested lists, so a screen reader hears where it is ("Yes, then ...").
// - The board never sorts the specimens itself: that would answer the question. `follow` shows one card's route (the
//   app's, from `science.place_in_key`) for the illustrated first step or for feedback.

/** A node of a key: a question with two branches, or an end with a name. An empty name is unfinished. */
export type KeyNode = { ask: string; yes: KeyNode; no: KeyNode } | { name: string };

/** A yes/no question the learner may ask; `id` is the feature the server knows. */
export type KeyFeature = { id: string; question: string };

/** A name an end may be given. */
export type KeyName = { id: string; label: string };

/** A card to look at. */
export type KeySpecimen = { id: string; label: string; picture?: React.ReactNode };

/** Props of `BranchingKey`. */
export type BranchingKeyProps = {
  /** Names the key ("Sort the pond animals"). */
  label: string;
  features: readonly KeyFeature[];
  names: readonly KeyName[];
  /** The cards to sort; the board shows them, it does not place them. */
  specimens: readonly KeySpecimen[];
  value: KeyNode;
  onChange?: (value: KeyNode) => void;
  /** A card's route to show: its yes (`true`) and no answers down the tree. */
  follow?: { specimen: string; path: readonly boolean[] };
  locked?: boolean;
  className?: string;
};

/** A blank key, for the app's first state. */
export const emptyKey: KeyNode = { name: "" };

function Branch({
  node,
  path,
  onChange,
  props,
}: {
  node: KeyNode;
  path: readonly boolean[];
  onChange: (node: KeyNode) => void;
  props: BranchingKeyProps;
}) {
  const { features, names, follow, specimens, locked } = props;
  const readOnly = locked || props.onChange === undefined;
  const onRoute = follow !== undefined && path.every((answer, i) => follow.path[i] === answer);
  const here = onRoute && follow.path.length === path.length;
  const where = path.length === 0 ? "First step" : path.map((a) => (a ? "yes" : "no")).join(", then ");
  const asked = "ask" in node;
  // Adding or removing a question replaces the control that had focus: once the app has taken the change, focus moves
  // to the first choice of what replaced it. Names and the app's own updates move nothing.
  const root = React.useRef<HTMLDivElement>(null);
  const proposed = React.useRef<string | null>(null);
  React.useLayoutEffect(() => {
    if (proposed.current === null) return;
    if (JSON.stringify(node) === proposed.current) root.current?.querySelector("select")?.focus();
    proposed.current = null;
  }, [node]);
  const restructure = (next: KeyNode) => {
    proposed.current = JSON.stringify(next);
    onChange(next);
  };
  return (
    <div
      ref={root}
      data-branch={path.map((a) => (a ? "y" : "n")).join("") || "root"}
      data-route={onRoute || undefined}
      className={cn(
        "grid gap-2 rounded-surface border-2 p-3",
        onRoute ? "border-info bg-info-subtle" : "border-border",
      )}
    >
      {asked ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <p className="type-body font-medium">{features.find((f) => f.id === node.ask)?.question ?? node.ask}</p>
            {!readOnly && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => restructure(emptyKey)}
                aria-label={`Remove question: ${where}`}
              >
                Remove
              </Button>
            )}
          </div>
          <ul className="grid gap-2 pl-4">
            {([true, false] as const).map((answer) => (
              <li key={String(answer)} className="grid gap-1">
                <span className="type-label">{answer ? "Yes" : "No"}</span>
                <Branch
                  node={answer ? node.yes : node.no}
                  path={[...path, answer]}
                  onChange={(next) => onChange({ ...node, [answer ? "yes" : "no"]: next })}
                  props={props}
                />
              </li>
            ))}
          </ul>
        </>
      ) : readOnly ? (
        <p className="type-body">{names.find((n) => n.id === node.name)?.label ?? (node.name || "Not finished")}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          <NativeSelect
            aria-label={`Name: ${where}`}
            value={node.name}
            onChange={(e) => onChange({ name: e.target.value })}
          >
            <option value="">It is a…</option>
            {names.map((n) => (
              <option key={n.id} value={n.id}>
                {n.label}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect
            aria-label={`Question: ${where}`}
            value=""
            onChange={(e) => restructure({ ask: e.target.value, yes: emptyKey, no: emptyKey })}
          >
            <option value="">Or ask a question…</option>
            {features.map((f) => (
              <option key={f.id} value={f.id}>
                {f.question}
              </option>
            ))}
          </NativeSelect>
        </div>
      )}
      {here && follow && (
        <p role="status" className="type-label">
          {specimens.find((s) => s.id === follow.specimen)?.label ?? follow.specimen} gets here
        </p>
      )}
    </div>
  );
}

/** Build a yes/no key over specimen cards; the app judges it by sending cards down it. */
export function BranchingKey(props: BranchingKeyProps) {
  const { label, specimens, value, onChange, className } = props;
  return (
    <section aria-label={label} className={cn("grid min-w-0 gap-3", className)}>
      <ul aria-label="Cards" className="flex flex-wrap gap-2">
        {specimens.map((s) => (
          <li
            key={s.id}
            data-specimen={s.id}
            className={cn(
              "flex min-w-20 flex-col items-center rounded-surface border-2 p-2",
              props.follow?.specimen === s.id ? "border-info bg-info-subtle" : "border-border bg-card",
            )}
          >
            {s.picture && (
              <span aria-hidden className="type-title">
                {s.picture}
              </span>
            )}
            <span className="type-caption">{s.label}</span>
          </li>
        ))}
      </ul>
      <Branch node={value} path={[]} onChange={(next) => onChange?.(next)} props={props} />
    </section>
  );
}
