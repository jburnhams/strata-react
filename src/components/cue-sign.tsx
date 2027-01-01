import {
  ArrowDownUp,
  ArrowRight,
  ChevronsDown,
  ChevronsUp,
  Ear,
  Equal,
  EqualNot,
  Hand,
  Link2,
  Search,
  Shapes,
  Speech,
} from "lucide-react";
import type { IconComponent } from "../lib/icon";
import { cn } from "../lib/utils";

// The picture layer of a round's instruction (the owner's plan of 2026-12-31, learning-research
// `design/flashtap-way-forward.md`, "Three layers of instruction"): one sign from a small fixed set, shown large beside
// what the question is about the moment the round appears, so the aim is clear before any sentence has been said. The
// set is fixed and lives here, not in an app, so the same sign means the same thing in every round: a child who cannot
// read still learns the crossed equals as "the odd one" within a few rounds. An app cannot pass its own icon; a round
// that needs a new aim adds a sign here, with its story.
//
// It is a picture with a name (`role="img"`, `label` required): the app words it ("Which is different?"), since the
// sign carries the aim and the app's short spoken cue carries the words. Drawn in the foreground ink on the card
// surface with a border, never a status colour: a sign is an instruction, not a verdict.

const signs = {
  same: Equal,
  different: EqualNot,
  listen: Ear,
  say: Speech,
  most: ChevronsUp,
  fewest: ChevronsDown,
  next: ArrowRight,
  count: Hand,
  find: Search,
  order: ArrowDownUp,
  match: Link2,
  sort: Shapes,
} satisfies Record<string, IconComponent>;

/** The aims a round can show: the fixed set of signs. */
export type CueSignName = keyof typeof signs;

/** Every sign's name, in the order of the set (for a legend, or a check that a round names a real one). Frozen: copy it to sort it. */
export const CUE_SIGNS: readonly CueSignName[] = Object.freeze(Object.keys(signs) as CueSignName[]);

/** Whether a string names one of the signs: for an app whose rounds name their sign as data. */
export const isCueSign = (name: string): name is CueSignName => Object.hasOwn(signs, name);

/** Props of `CueSign`. */
export type CueSignProps = {
  /** Which aim: `same`, `different`, `listen`, `say`, `most`, `fewest`, `next`, `count`, `find`, `order`, `match` or `sort`. */
  sign: CueSignName;
  /** What the sign asks, in the app's words ("Which is different?"); its name for a screen reader. */
  label: string;
  /** Default `md` (a 56px box); `lg` is 88px, beside a big target. */
  size?: "md" | "lg";
  className?: string;
};

/** One of a fixed set of twelve signs that show a round's aim without words (same, different, listen, say, most, fewest, next, count, find, order, match, sort), drawn large and named by the app. */
export function CueSign({ sign, label, size = "md", className }: CueSignProps) {
  const Icon = signs[sign];
  return (
    <span
      role="img"
      aria-label={label}
      data-sign={sign}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-surface border-2 border-border bg-card text-card-foreground",
        size === "lg" ? "size-22" : "size-14",
        className,
      )}
    >
      <Icon aria-hidden className={size === "lg" ? "size-14" : "size-9"} />
    </span>
  );
}
