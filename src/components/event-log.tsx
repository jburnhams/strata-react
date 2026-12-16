import * as React from "react";
import { format as defaultFormat, type DateInput, type Format } from "../lib/format";
import { cn } from "../lib/utils";
import { Disclosure, type Expanded } from "./disclosure";
import { MediaPlayer } from "./media-player";
import { Status, type Tone } from "./status";
import { Thumbnail, type AspectRatio } from "./thumbnail";

// An ordered, structured event ledger: agent run traces, job histories, audit trails.
//
// Apps that show an immutable sequence of events (`#1 llm_response`, `#2 tool_call`, `#3 stage_done`)
// otherwise hand-roll `<ol>` + `<pre>` + `<img>`, losing consistent tabular numerals, lazy-loaded
// thumbnails with missing-image states, accessible status badges, and optional disclosure folding.
//
// - Each row is an `<li>` inside an `<ol>` named by `label`.
// - Sequence numbers (`#1`) and timestamps (`format.dateTime`) use `tabular-nums` so rows align.
// - `status` is always a word with a `Tone` via `Status`, never colour alone.
// - `images` render through `Thumbnail` (lazy, shaped box before load, explicit missing copy, optional
//   link to the full-size image in a new tab).
// - `audio` (what the agent heard: a speech model's clips, MCP audio blocks) plays in place through
//   `MediaPlayer` with `controls="native"` (the browser's own bar, as the media rule says for a file): a
//   named player per clip and a failed load shown and retried (the shared media keys are off under
//   native controls, so the browser's bar is the only control; strata-react issue #565). Unlike `images`,
//   clips mount at once and read metadata (also in folded rows): a log with dozens of clips should page
//   its entries; lazy mounting is a follow-up if a real run needs it.
// - When `collapsible` is true, each entry's `payload` and `detail` live inside `Disclosure` (mounted
//   only while open), optionally coordinated by `useExpanded`.

/** One image attached to an event row (e.g. a rendered artifact or inspection crop). */
export type EventLogImage = {
  src: string;
  alt: string;
  /** Opens the full image in a new tab when given. */
  href?: string;
  /** Words shown if the image fails to load. Default `"Image unavailable"`. */
  missing?: string;
  /** Thumbnail aspect ratio. Default `"4/3"`. */
  aspect?: AspectRatio;
};

/** One audio clip attached to an event row (e.g. what the agent heard). */
export type EventLogAudio = {
  src: string;
  /** Names the player, so a row with several clips says which is which. */
  label: string;
};

/** One row in an `EventLog`. */
export type EventLogEntry = {
  /** Stable key for the row. */
  id: string | number;
  /** Optional 1-based sequence number, drawn as `#N`. */
  seq?: number;
  /** Monospace event kind (e.g. `"llm_response"`, `"tool_call"`). */
  kind: string;
  /** When the event occurred. */
  at?: DateInput | null;
  /** Optional short inline summary shown beside the kind. */
  summary?: React.ReactNode;
  /** Optional status word (rendered with `Status`). */
  status?: string;
  /** Tone for `status`. Default `"neutral"`. */
  tone?: Tone;
  /** Optional structured payload, formatted as JSON when present. */
  payload?: unknown;
  /** Optional images attached to the event. */
  images?: readonly EventLogImage[];
  /** Optional audio clips attached to the event, played in place. */
  audio?: readonly EventLogAudio[];
  /** Optional custom detail content rendered below the payload. */
  detail?: React.ReactNode;
};

export type EventLogProps = {
  /** Ordered list of events. */
  entries: readonly EventLogEntry[];
  /** Accessible name for the `<ol>` list (e.g. `"Run events"`). */
  label?: string;
  /** Formatter instance for timestamps. Default en-GB `format`. */
  format?: Format;
  /** Collapse each entry's payload/detail inside a `Disclosure` (mounted only when open). Default `false`. */
  collapsible?: boolean;
  /** Shared open state from `useExpanded` when `collapsible` is true. */
  expanded?: Expanded;
  /** Shown when `entries` is empty. */
  empty?: React.ReactNode;
  className?: string;
};

function formatPayload(payload: unknown): string {
  if (typeof payload === "string") return payload;
  return JSON.stringify(payload, null, 2);
}

function EventBody({ payload, detail }: { payload?: unknown; detail?: React.ReactNode }) {
  return (
    <div className="grid min-w-0 gap-2">
      {payload !== undefined && (
        <pre className="overflow-x-auto rounded-control bg-muted p-2 font-mono type-body-sm text-foreground">
          {formatPayload(payload)}
        </pre>
      )}
      {detail}
    </div>
  );
}

function EventImages({ images }: { images: readonly EventLogImage[] }) {
  if (images.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-3">
      {images.map((img) => {
        const thumb = (
          <Thumbnail
            src={img.src}
            alt={img.alt}
            aspect={img.aspect ?? "4/3"}
            fit="contain"
            missing={img.missing ?? "Image unavailable"}
            className="w-36 rounded-control border border-border bg-surface-sunken"
          />
        );
        return img.href ? (
          <a
            key={`${img.src}-${img.alt}`}
            href={img.href}
            target="_blank"
            rel="noreferrer"
            className="block rounded-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {thumb}
          </a>
        ) : (
          <div key={`${img.src}-${img.alt}`}>{thumb}</div>
        );
      })}
    </div>
  );
}

function EventAudio({ audio }: { audio: readonly EventLogAudio[] }) {
  return (
    <div className="grid min-w-0 gap-2">
      {audio.map((clip) => (
        <div key={`${clip.src}-${clip.label}`} className="grid min-w-0 gap-1">
          <span className="text-muted-foreground type-label">{clip.label}</span>
          <MediaPlayer kind="audio" controls="native" label={clip.label} src={clip.src} />
        </div>
      ))}
    </div>
  );
}

/** Ordered, structured event ledger for run histories, agent traces, and audit logs. */
export function EventLog({
  entries,
  label = "Events",
  format = defaultFormat,
  collapsible = false,
  expanded,
  empty,
  className,
}: EventLogProps) {
  if (entries.length === 0) {
    return empty ? <>{empty}</> : null;
  }

  return (
    <ol aria-label={label} className={cn("grid min-w-0", className)}>
      {entries.map((entry) => {
        const key = String(entry.id);
        const hasBody = entry.payload !== undefined || entry.detail !== undefined;
        const header = (
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 type-body-sm">
            {entry.seq !== undefined && (
              <span className="font-mono text-muted-foreground tabular-nums">#{entry.seq}</span>
            )}
            <span className="font-mono font-medium text-foreground">{entry.kind}</span>
            {entry.status && <Status tone={entry.tone ?? "neutral"}>{entry.status}</Status>}
            {entry.summary && <span className="text-muted-foreground">{entry.summary}</span>}
            {entry.at != null && (
              <time className="text-muted-foreground tabular-nums">{format.dateTime(entry.at)}</time>
            )}
          </div>
        );

        return (
          <li key={key} className="grid min-w-0 gap-2 border-b border-border py-3 last:border-b-0">
            {collapsible && hasBody ? (
              expanded ? (
                <Disclosure
                  summary={header}
                  open={expanded.isOpen(key)}
                  onOpenChange={(open) => expanded.setOpen(key, open)}
                >
                  <EventBody payload={entry.payload} detail={entry.detail} />
                </Disclosure>
              ) : (
                <Disclosure summary={header}>
                  <EventBody payload={entry.payload} detail={entry.detail} />
                </Disclosure>
              )
            ) : (
              <>
                {header}
                {hasBody && <EventBody payload={entry.payload} detail={entry.detail} />}
              </>
            )}
            {entry.images && entry.images.length > 0 && <EventImages images={entry.images} />}
            {entry.audio && entry.audio.length > 0 && <EventAudio audio={entry.audio} />}
          </li>
        );
      })}
    </ol>
  );
}
