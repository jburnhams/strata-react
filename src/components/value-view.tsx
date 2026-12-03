import * as React from "react";
import { cn } from "../lib/utils";
import { format } from "../lib/format";
import { Disclosure } from "./disclosure";

// An arbitrary JSON value laid out for a person (issue #442, from strata-models' eval pages: every model role
// answers an object, so a reply reached a reader as `{"text": "..."}` and a structured answer as raw JSON).
// `JsonView` is the tree for when an app cannot say what a value is; this is the first view, in words:
// - Main text first. A string, a transcript's joined `segments`, or the first string under one of `mainKeys`
//   (`text`, `answer`, `reply`, `content`, `summary`, `caption`, `transcript`, `output`) is body text with its line
//   breaks kept; the rest of the object follows as labelled rows. An answer under `json` is opened, so its fields
//   read as the output's own.
// - Labelled rows are a description list (`dl`), so a screen reader hears term and value together. The label is the
//   key in sentence case (`max_tokens`, `maxTokens` → "Max tokens"); numbers go through `format` (a count is an
//   integer, anything else keeps three significant figures), booleans read Yes and No, `null` is `format.missing`,
//   an empty list "None".
// - A short list of scalars is one comma-separated line; any other list is a numbered list of nested values.
// - How it was made (`madeKeys`: model, cost, tokens, timing) sits in a closed `Disclosure`; `blind` leaves it out
//   entirely, because a model's name gives a blind candidate away. A blind view still shows every other field.
// - Nesting past `maxDepth` (4) falls back to JSON in a code block, and a long text or list collapses past
//   `collapseLines` / `collapseItems` behind "Show more", so one reply cannot push a comparison off the screen.
// The set of main-text and "made" keys are props with the eval defaults, so an app with other words changes them
// without a copy.

/** The keys whose first string value is shown as the body text of an object. */
export const DEFAULT_MAIN_KEYS: readonly string[] = [
  "text",
  "answer",
  "reply",
  "content",
  "summary",
  "caption",
  "transcript",
  "output",
];

/** The keys that say how a value was made (model, cost, tokens, timing), shown in a closed disclosure and left out when `blind`. */
export const DEFAULT_MADE_KEYS: readonly string[] = [
  "model",
  "model_id",
  "modelId",
  "provider",
  "cost",
  "tokens",
  "usage",
  "latency",
  "duration",
  "elapsed",
  "timing",
  "seconds",
];

/** Props of `ValueView`. */
export type ValueViewProps = {
  /** Any JSON value. */
  value: unknown;
  /** Keys whose first string is the main text of an object; the eval defaults (`text`, `answer`, `reply`…). */
  mainKeys?: readonly string[];
  /** Keys that say how it was made, held in a closed disclosure; model, cost, tokens and timing by default. */
  madeKeys?: readonly string[];
  /** Leave the "how it was made" fields out entirely, so a model's name does not give a blind candidate away. */
  blind?: boolean;
  /** Levels of nesting shown as rows before the rest is JSON in a code block; 4 by default. */
  maxDepth?: number;
  /** Lines of main text shown before "Show more"; 12 by default. */
  collapseLines?: number;
  /** Items of a list shown before "Show more"; 8 by default. */
  collapseItems?: number;
  /** The disclosure's summary; "How it was made" by default. */
  madeLabel?: string;
  className?: string;
};

type Opts = Required<Pick<ValueViewProps, "mainKeys" | "madeKeys" | "maxDepth" | "collapseLines" | "collapseItems">> & {
  blind: boolean;
};

const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);

/** A key in sentence case: `max_tokens` and `maxTokens` are both "Max tokens". */
export function keyLabel(key: string): string {
  const words = key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_\-.]+/g, " ")
    .trim()
    .toLowerCase();
  return words ? words[0]!.toUpperCase() + words.slice(1) : key;
}

/**
 * The main text of a value and the key it came from, or `undefined` when there is none: a string is its own text,
 * a transcript's `segments` (each with a `text`) are joined with spaces, and an object gives its first string under
 * one of `mainKeys`.
 */
export function mainText(
  value: unknown,
  mainKeys: readonly string[] = DEFAULT_MAIN_KEYS,
): { text: string; key: string | null } | undefined {
  if (typeof value === "string") return { text: value, key: null };
  if (!isObject(value)) return undefined;
  const segments = value.segments;
  if (
    Array.isArray(segments) &&
    segments.length > 0 &&
    segments.every((s) => isObject(s) && typeof s.text === "string")
  )
    return { text: segments.map((s) => String((s as { text: string }).text).trim()).join(" "), key: "segments" };
  for (const key of mainKeys) {
    const found = value[key];
    if (typeof found === "string") return { text: found, key };
  }
  return undefined;
}

/** What a structured answer under `json` opens to: its fields stand beside the object's own. */
function openJson(value: Record<string, unknown>): Record<string, unknown> {
  const inner = value.json;
  if (!isObject(inner)) return value;
  // Both stay when a key is in both (an outer `cost` and the answer's own `cost`): the answer is left under `json`.
  if (Object.keys(inner).some((k) => k in value && k !== "json")) return value;
  const { json: _opened, ...rest } = value;
  return { ...rest, ...inner };
}

/** A value with every "how it was made" key removed at every depth, for a blind view. */
function withoutMade(value: unknown, madeKeys: readonly string[]): unknown {
  if (Array.isArray(value)) return value.map((v) => withoutMade(v, madeKeys));
  if (!isObject(value)) return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([k]) => !madeKeys.includes(k))
      .map(([k, v]) => [k, withoutMade(v, madeKeys)]),
  );
}

const isScalar = (v: unknown) => v === null || ["string", "number", "boolean"].includes(typeof v);

function scalarText(v: unknown): string {
  if (v === null || v === undefined) return format.missing;
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (typeof v === "number") return Number.isInteger(v) ? format.integer(v) : format.significant(v);
  return String(v);
}

function Text({ text, lines, className }: { text: string; lines: number; className?: string }) {
  const [more, setMore] = React.useState(false);
  const total = text.split("\n").length;
  const long = total > lines;
  const shown = long && !more ? text.split("\n").slice(0, lines).join("\n") + "…" : text;
  return (
    <div className="min-w-0">
      <p className={cn("type-body whitespace-pre-wrap break-words", className)}>{shown}</p>
      {long && <ShowMore more={more} onToggle={() => setMore(!more)} hidden={total - lines} noun="line" />}
    </div>
  );
}

function ShowMore({
  more,
  onToggle,
  hidden,
  noun,
}: {
  more: boolean;
  onToggle: () => void;
  hidden: number;
  noun: string;
}) {
  return (
    <button
      type="button"
      aria-expanded={more}
      onClick={onToggle}
      className="type-label cursor-pointer rounded-control text-primary underline-offset-2 hover:underline"
    >
      {more ? "Show less" : `Show ${format.integer(hidden)} more ${noun}${hidden === 1 ? "" : "s"}`}
    </button>
  );
}

function Value({ value, depth, opts }: { value: unknown; depth: number; opts: Opts }): React.ReactNode {
  if (isScalar(value) || value === undefined) {
    if (typeof value === "string") return <Text text={value} lines={opts.collapseLines} />;
    return <span className={cn("tabular-nums", value === null && "text-muted-foreground")}>{scalarText(value)}</span>;
  }
  if (depth >= opts.maxDepth)
    return (
      <pre className="type-caption overflow-x-auto rounded-control bg-muted p-2 font-mono whitespace-pre-wrap break-words">
        {JSON.stringify(value, null, 2)}
      </pre>
    );
  if (Array.isArray(value)) return <List items={value} depth={depth} opts={opts} />;
  return <Rows value={openJson(value as Record<string, unknown>)} depth={depth} opts={opts} />;
}

function List({ items, depth, opts }: { items: unknown[]; depth: number; opts: Opts }) {
  const [more, setMore] = React.useState(false);
  if (items.length === 0) return <span className="text-muted-foreground">None</span>;
  if (
    items.length <= Math.min(12, opts.collapseItems) &&
    items.every((i) => isScalar(i) && (typeof i !== "string" || (i.length <= 40 && !i.includes("\n"))))
  )
    return <span>{items.map(scalarText).join(", ")}</span>;
  const long = items.length > opts.collapseItems;
  const shown = long && !more ? items.slice(0, opts.collapseItems) : items;
  return (
    <div className="min-w-0">
      <ol className="list-decimal space-y-2 pl-6 marker:text-muted-foreground">
        {shown.map((item, i) => (
          <li key={i} className="min-w-0">
            <Value value={item} depth={depth + 1} opts={opts} />
          </li>
        ))}
      </ol>
      {long && (
        <ShowMore more={more} onToggle={() => setMore(!more)} hidden={items.length - opts.collapseItems} noun="item" />
      )}
    </div>
  );
}

function Rows({ value, depth, opts }: { value: Record<string, unknown>; depth: number; opts: Opts }) {
  const entries = Object.entries(value);
  if (entries.length === 0) return <span className="text-muted-foreground">None</span>;
  return (
    <dl className="grid grid-cols-[minmax(0,max-content)_minmax(0,1fr)] gap-x-4 gap-y-2">
      {entries.map(([key, v]) => (
        <React.Fragment key={key}>
          <dt className="type-label text-muted-foreground">{keyLabel(key)}</dt>
          <dd className="min-w-0">
            <Value value={v} depth={depth + 1} opts={opts} />
          </dd>
        </React.Fragment>
      ))}
    </dl>
  );
}

/** Lays out an arbitrary JSON value for a person: main text first, other fields as labelled rows, how it was made in a closed disclosure (left out when `blind`). */
export function ValueView({
  value,
  mainKeys = DEFAULT_MAIN_KEYS,
  madeKeys = DEFAULT_MADE_KEYS,
  blind = false,
  maxDepth = 4,
  collapseLines = 12,
  collapseItems = 8,
  madeLabel = "How it was made",
  className,
}: ValueViewProps) {
  const opts: Opts = { mainKeys, madeKeys, maxDepth, collapseLines, collapseItems, blind };
  const shown = blind ? withoutMade(value, madeKeys) : value;
  const body = isObject(shown) ? openJson(shown) : shown;
  const main = mainText(body, mainKeys);
  const rest = isObject(body) ? Object.fromEntries(Object.entries(body).filter(([k]) => k !== main?.key)) : undefined;
  const made = rest ? Object.fromEntries(Object.entries(rest).filter(([k]) => madeKeys.includes(k))) : undefined;
  const others = rest ? Object.fromEntries(Object.entries(rest).filter(([k]) => !madeKeys.includes(k))) : undefined;
  const hasOthers = others !== undefined && Object.keys(others).length > 0;
  const hasMade = !blind && made !== undefined && Object.keys(made).length > 0;
  return (
    <div className={cn("min-w-0 space-y-3", className)}>
      {main && <Text text={main.text} lines={collapseLines} />}
      {!main && !isObject(body) && <Value value={body} depth={0} opts={opts} />}
      {!main && isObject(body) && !hasOthers && !hasMade && <span className="text-muted-foreground">None</span>}
      {hasOthers && <Rows value={others} depth={0} opts={opts} />}
      {hasMade && (
        <Disclosure summary={<span className="type-label text-muted-foreground">{madeLabel}</span>}>
          <Rows value={made} depth={0} opts={opts} />
        </Disclosure>
      )}
    </div>
  );
}
