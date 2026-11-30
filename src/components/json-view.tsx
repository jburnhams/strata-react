import * as React from "react";
import { ChevronRight } from "lucide-react";
import { Button as AriaButton, Tree as AriaTree, TreeItem, TreeItemContent } from "react-aria-components";
import { cn } from "../lib/utils";
import { format } from "../lib/format";
import { Button } from "./button";
import { useExpanded, type Expanded } from "./disclosure";

// Any JSON value as a tree a person can open and close (issue #442, from strata-models' eval pages:
// a model's structured answer that its readable view cannot lay out fell back to `JSON.stringify` in
// a `<pre>`, which is a wall of braces past a few levels). This is that fallback, not the first view:
// an app shows a value in its own words first and reaches for `JsonView` when it cannot.
//
// React Aria's `Tree` (as `Tree` here uses it): the `treegrid` roles, Right opens or goes in, Left
// closes or goes out, Home/End, and type-ahead over each row's key. Unlike `Tree`, the whole value is
// in hand, so there is no loading row and no `ClosedChild` stand-in: a closed branch's children are
// still in the collection (React Aria draws only the open ones), which is what makes it a branch.
//
// Not virtualised, unlike `Tree`: a long string wraps here (a JSON viewer that cuts the one string
// you opened it for is no use), so rows have no fixed height, and `ListLayout` needs one. The values
// this is for (an answer, a record) are small; past `openDepth` the branches start closed, so a big
// value opens as a few rows.
//
// Syntax colours are theme roles, so they follow the palette and the dark scheme: strings `success`,
// numbers `info`, true/false `primary`, null muted and italic, punctuation muted. Each row names its
// type in words for a screen reader too ("3 keys", "5 items"), since the colour alone says nothing.
// The open set is `Expanded` (from `useExpanded`), keyed by JSON Pointer (`/answer/0`), so an app can
// keep it in the URL; without one the tree keeps its own.

type Kind = "object" | "array" | "string" | "number" | "boolean" | "null" | "other";

const kindOf = (v: unknown): Kind =>
  v === null
    ? "null"
    : Array.isArray(v)
      ? "array"
      : typeof v === "object"
        ? "object"
        : typeof v === "string"
          ? "string"
          : typeof v === "number"
            ? "number"
            : typeof v === "boolean"
              ? "boolean"
              : "other";

const entriesOf = (v: unknown): [string, unknown][] =>
  Array.isArray(v)
    ? v.map((x, i) => [String(i), x])
    : v !== null && typeof v === "object"
      ? Object.entries(v as Record<string, unknown>)
      : [];

const isBranch = (v: unknown) => entriesOf(v).length > 0;

// JSON Pointer (RFC 6901): `~` and `/` in a key are escaped, so a key with a slash cannot collide
// with a nested one.
const child = (path: string, key: string) => `${path}/${key.replaceAll("~", "~0").replaceAll("/", "~1")}`;

/** Every branch's path under `value` down to `depth` levels (all of them with `Infinity`): what `JsonView` opens at first, and what "Expand all" opens. */
export function jsonBranchPaths(value: unknown, depth = Infinity, path = ""): string[] {
  if (!isBranch(value) || depth <= 0) return [];
  return [path, ...entriesOf(value).flatMap(([k, v]) => jsonBranchPaths(v, depth - 1, child(path, k)))];
}

function Scalar({ value }: { value: unknown }) {
  const kind = kindOf(value);
  if (kind === "string")
    return (
      <span className="whitespace-pre-wrap break-words text-success">
        <span className="text-muted-foreground">"</span>
        {value as string}
        <span className="text-muted-foreground">"</span>
      </span>
    );
  if (kind === "number") return <span className="text-info tabular-nums">{String(value)}</span>;
  if (kind === "boolean") return <span className="text-primary">{String(value)}</span>;
  if (kind === "null") return <span className="italic text-muted-foreground">null</span>;
  if (kind === "array") return <span className="text-muted-foreground">[]</span>;
  if (kind === "object") return <span className="text-muted-foreground">{"{}"}</span>;
  // undefined, a function: not JSON, so said as what it is rather than dropped.
  return <span className="italic text-muted-foreground">{String(value)}</span>;
}

const sizeOf = (v: unknown) => {
  const n = entriesOf(v).length;
  return Array.isArray(v) ? format.count(n, "item") : format.count(n, "key");
};

function Node({ name, value, path, index }: { name: string; value: unknown; path: string; index: boolean }) {
  const branch = isBranch(value);
  const array = Array.isArray(value);
  const text = kindOf(value) === "string" ? (value as string) : branch ? sizeOf(value) : String(value);
  return (
    <TreeItem id={path} textValue={`${name} ${text}`.trim()} className="outline-none">
      <TreeItemContent>
        {({ level, isExpanded, isFocusVisible }) => (
          <div
            className={cn(
              "flex min-h-(--control-h-sm) min-w-0 items-start gap-1 rounded-control py-1 pr-2 font-mono type-body-sm hover:bg-muted",
              isFocusVisible && "outline-2 -outline-offset-2 outline-ring",
            )}
            style={{ paddingInlineStart: `${(level - 1) * 1.25}rem` }}
          >
            {branch ? (
              <AriaButton
                slot="chevron"
                aria-label={isExpanded ? `Close ${name}` : `Open ${name}`}
                className="grid size-5 shrink-0 place-items-center rounded-control text-muted-foreground"
              >
                <ChevronRight aria-hidden className={cn("size-4", isExpanded && "rotate-90")} />
              </AriaButton>
            ) : (
              <span aria-hidden className="size-5 shrink-0" />
            )}
            <span className="min-w-0 flex-1">
              <span className={index ? "text-muted-foreground" : "font-medium text-foreground"}>{name}</span>
              <span className="text-muted-foreground">: </span>
              {branch ? (
                <>
                  <span className="text-muted-foreground">
                    {array ? (isExpanded ? "[" : "[…]") : isExpanded ? "{" : "{…}"}
                  </span>{" "}
                  <span className="font-sans type-caption text-muted-foreground">{sizeOf(value)}</span>
                </>
              ) : (
                <Scalar value={value} />
              )}
            </span>
          </div>
        )}
      </TreeItemContent>
      {branch &&
        entriesOf(value).map(([k, v]) => <Node key={k} name={k} value={v} path={child(path, k)} index={array} />)}
    </TreeItem>
  );
}

export type JsonViewProps = {
  /** Any value: what `JSON.parse` gives, or a record from an API. Strings, numbers, booleans and null are coloured; objects and arrays open and close. */
  value: unknown;
  /** Names the tree for assistive technology: "Model output". Required. */
  label: string;
  /** How many levels are open at first. Default 2: the top and its children. Ignored when `expanded` is given. */
  openDepth?: number;
  /** The open set, keyed by JSON Pointer (`""` is the top, `/answer/0` below it), from `useExpanded`, to keep it in the URL. Default: the tree keeps its own. */
  expanded?: Expanded;
  /** The name shown on the top row. Default "value". */
  rootName?: string;
  /** The tallest the tree may be before it scrolls, as a CSS length. Default 32rem. */
  height?: string;
  className?: string;
};

/** Any JSON value as a tree: objects and arrays open and close (arrows, type-ahead, Expand all / Collapse all), values coloured by type with theme roles, long strings wrapped. The fallback for a value an app cannot show in its own words. */
export function JsonView({
  value,
  label,
  openDepth = 2,
  expanded: given,
  rootName = "value",
  height = "32rem",
  className,
}: JsonViewProps) {
  // Read once, as `useExpanded` reads `initial` once: a new value keeps what the person opened.
  const [initial] = React.useState(() => (given ? [] : jsonBranchPaths(value, openDepth)));
  const own = useExpanded({ initial });
  const expanded = given ?? own;
  const branch = isBranch(value);
  const all = React.useMemo(() => jsonBranchPaths(value), [value]);
  return (
    <div className={cn("grid min-w-0 gap-1", className)}>
      {branch && (
        <div className="flex items-center gap-1">
          <Button size="sm" variant="ghost" onPress={() => expanded.onChange(new Set(all))}>
            Expand all
          </Button>
          <Button size="sm" variant="ghost" onPress={() => expanded.onChange(new Set())}>
            Collapse all
          </Button>
        </div>
      )}
      <AriaTree
        aria-label={label}
        expandedKeys={expanded.expanded}
        onExpandedChange={(keys) => expanded.onChange(new Set([...keys].map(String)))}
        className="min-w-0 overflow-y-auto rounded-control bg-surface-sunken p-1 outline-none"
        style={{ maxHeight: height }}
        data-strata-scroll=""
      >
        <Node name={rootName} value={value} path="" index={false} />
      </AriaTree>
    </div>
  );
}
