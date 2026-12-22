import * as React from "react";
import { ArrowRight, CircleCheck, FlaskConical, RotateCcw, ShieldAlert, TriangleAlert } from "lucide-react";
import { describeActionError } from "../lib/errors";
import { format } from "../lib/format";
import { cn } from "../lib/utils";
import { Alert } from "./alert";
import { Button } from "./button";
import { DataTable, type Column } from "./data-table";
import { EmptyState } from "./data-view";
import { Metric, MetricStrip } from "./metric";
import { Status } from "./status";
import {
  TemplateProvenanceBadge,
  type TemplateReviewProvenance,
  type TemplateStatus,
  type TemplateTrialMeta,
} from "./template-publish-panel";

// Overview table for the WIP-capped, strictly easiest-first `trial` canary queue (`review-and-trial.md`).
// Shaped that way because:
// - Capping active trials globally (default 4) and per band (default 2) keeps evidence focused on a small set
//   of revisions at once; the MetricStrip puts active/cap/open slots right above the tables.
// - Displaying the ordered queue beside active trials makes easiest-first priority (`live` refinements before
//   unpublished drafts, `B0 -> B7`) legible without digging into individual templates.
// - Every row action uses `variant="outline"` so embedding the queue on `/kinds` never violates the screen's
//   one-filled-button rule.

/** Active canary trial row displayed by `TemplateTrialQueue`. */
export type TemplateTrialEntry = {
  id: string;
  title?: string;
  band?: string | null;
  status: TemplateStatus;
  live_version: number | null;
  trial_version: number;
  trial_meta?: TemplateTrialMeta | null;
  review_provenance?: TemplateReviewProvenance;
};

/** Queued `perfect_review` revision awaiting a WIP-capped trial slot. */
export type TemplateTrialQueueItem = {
  id: string;
  title?: string;
  version: number;
  band?: string | null;
  is_live_refinement?: boolean;
  skill_served?: boolean;
  queue_reason?: string;
  review_provenance?: TemplateReviewProvenance;
};

/** Props for `TemplateTrialQueue`. */
export type TemplateTrialQueueProps = {
  /** Currently active canary trials (unpublished `status="trial"` or live refinements with `trial_version`). */
  active: readonly TemplateTrialEntry[];
  /** Ordered revisions awaiting a trial slot (omit to show only active trials). */
  queued?: readonly TemplateTrialQueueItem[];
  /** Global WIP cap shown in the summary strip. Default `4`. */
  maxActive?: number;
  /** Optional per-band WIP cap shown in the summary strip. Default `2`. */
  maxPerBand?: number | null;
  /** Optional renderer turning a template id/title into an app link. */
  renderLink?: (templateId: string, label: string) => React.ReactNode;
  /** Promotes an active trial revision to `live`. */
  onPromote?: (entry: TemplateTrialEntry) => void | Promise<unknown>;
  /** Quarantines an active trial back to `draft` (or clears `trial_version` on a live refinement). */
  onQuarantine?: (entry: TemplateTrialEntry) => void | Promise<unknown>;
  /** One-click rollback of `live_version` to `trial_meta.prior_live_version`. */
  onRollback?: (entry: TemplateTrialEntry) => void | Promise<unknown>;
  /** Controlled busy template id (auto-tracked for async handlers when omitted). */
  busyId?: string | null;
  /** External error sentence displayed in an inline `Alert`. */
  error?: string | null;
  /** Accessible label for the section. Default `"Canary trial queue"`. */
  label?: string;
  /** Layout classes at the call site. */
  className?: string;
};

function leakCountOf(meta: TemplateTrialMeta | null | undefined): number {
  const raw = meta?.leak_flags;
  if (typeof raw === "number" && Number.isInteger(raw) && raw >= 0) return raw;
  if (Array.isArray(raw)) return raw.length;
  return 0;
}

function priorLiveOf(entry: TemplateTrialEntry): number | null {
  const raw = entry.trial_meta?.prior_live_version;
  if (typeof raw === "number" && Number.isInteger(raw) && raw >= 1 && raw !== entry.live_version) {
    return raw;
  }
  return null;
}

function safetySummary(meta: TemplateTrialMeta | null | undefined): {
  tone: "success" | "warning" | "danger";
  label: string;
} {
  const left = meta?.left_count ?? 0;
  const sad = meta?.sad_count ?? 0;
  const errors = meta?.runtime_errors ?? 0;
  const leaks = leakCountOf(meta);
  if (left === 0 && sad === 0 && errors === 0 && leaks === 0) {
    return { tone: "success", label: "Clean" };
  }
  const parts: string[] = [];
  if (errors > 0) parts.push(`${format.integer(errors)} err`);
  if (leaks > 0) parts.push(`${format.integer(leaks)} leak`);
  if (left > 0) parts.push(`${format.integer(left)} left`);
  if (sad > 0) parts.push(`${format.integer(sad)} sad`);
  const tone = errors > 0 || leaks > 0 || left >= 2 || sad >= 2 ? "danger" : "warning";
  return { tone, label: parts.join(", ") };
}

/** Displays WIP-capped active canary trials, T1/T2 progress, safety signals, rollback/override actions, and queue order. */
export function TemplateTrialQueue({
  active,
  queued,
  maxActive = 4,
  maxPerBand = 2,
  renderLink,
  onPromote,
  onQuarantine,
  onRollback,
  busyId: busyIdProp,
  error: errorProp = null,
  label = "Canary trial queue",
  className,
}: TemplateTrialQueueProps) {
  const headingId = React.useId();
  const [internalBusyId, setInternalBusyId] = React.useState<string | null>(null);
  const [internalError, setInternalError] = React.useState<string | null>(null);
  const busyId = busyIdProp !== undefined ? busyIdProp : internalBusyId;
  const shownError = errorProp ?? internalError;
  const openSlots = Math.max(0, maxActive - active.length);
  const hasActions = Boolean(onPromote || onQuarantine || onRollback);

  const runAction = async (entry: TemplateTrialEntry, fn: () => void | Promise<unknown>, fallback: string) => {
    if (busyId !== null) return;
    setInternalError(null);
    setInternalBusyId(entry.id);
    try {
      await fn();
    } catch (thrown) {
      setInternalError(describeActionError(thrown) ?? fallback);
    } finally {
      setInternalBusyId(null);
    }
  };

  const activeColumns = React.useMemo<Column<TemplateTrialEntry>[]>(() => {
    const cols: Column<TemplateTrialEntry>[] = [
      {
        key: "template",
        header: "Template",
        value: (e) => e.title ?? e.id,
        cell: (e) => {
          const text = e.title ?? e.id;
          return (
            <div className="grid gap-0.5">
              <span>{renderLink ? renderLink(e.id, text) : text}</span>
              <span className="type-caption text-muted-foreground">
                {e.live_version !== null ? "Refinement" : "New"}
              </span>
            </div>
          );
        },
      },
      {
        key: "band",
        header: "Band",
        value: (e) => e.band ?? null,
        cell: (e) => e.band ?? format.missing,
      },
      {
        key: "version",
        header: "Version",
        value: (e) => e.trial_version,
        cell: (e) => (
          <span className="inline-flex items-center gap-1 whitespace-nowrap font-mono tabular-nums">
            {e.live_version !== null ? (
              <>
                {`v${e.live_version}`}
                <span className="sr-only"> to </span>
                <ArrowRight aria-hidden className="size-3.5 shrink-0" />
                {`v${e.trial_version}`}
              </>
            ) : (
              `v${e.trial_version}`
            )}
          </span>
        ),
      },
      {
        key: "stage",
        header: "Stage",
        value: (e) => e.trial_meta?.stage ?? "calibration",
        cell: (e) => (
          <Status tone="info" icon={FlaskConical}>
            {e.trial_meta?.stage === "ramp" ? "T2 ramp" : "T1 calibration"}
          </Status>
        ),
      },
      {
        key: "progress",
        header: "Progress",
        value: (e) => (e.trial_meta?.t1_pass ?? 0) + (e.trial_meta?.t1_miss ?? 0) + (e.trial_meta?.t2_seen ?? 0),
        cell: (e) => {
          const m = e.trial_meta;
          return (
            <div className="grid gap-0.5 whitespace-nowrap tabular-nums type-caption text-foreground">
              <span>{`T1 ${format.integer(m?.t1_pass ?? 0)}/${format.integer((m?.t1_pass ?? 0) + (m?.t1_miss ?? 0))}`}</span>
              <span>{`T2 ${format.integer(m?.t2_right ?? 0)}/${format.integer(m?.t2_seen ?? 0)}`}</span>
            </div>
          );
        },
      },
      {
        key: "safety",
        header: "Safety",
        value: (e) => {
          const s = safetySummary(e.trial_meta);
          return s.tone === "success" ? 0 : s.tone === "warning" ? 1 : 2;
        },
        cell: (e) => {
          const s = safetySummary(e.trial_meta);
          const icon = s.tone === "success" ? CircleCheck : s.tone === "warning" ? TriangleAlert : ShieldAlert;
          return (
            <Status tone={s.tone} icon={icon}>
              {s.label}
            </Status>
          );
        },
      },
      {
        key: "provenance",
        header: "Provenance",
        value: (e) => e.review_provenance ?? null,
        cell: (e) =>
          e.review_provenance ? <TemplateProvenanceBadge provenance={e.review_provenance} /> : format.missing,
      },
    ];
    if (hasActions) {
      cols.push({
        key: "actions",
        header: "Actions",
        hideHeader: true,
        sort: false,
        cell: (e) => {
          const isBusy = busyId !== null;
          const prior = priorLiveOf(e);
          const name = e.title ?? e.id;
          return (
            <div className="flex flex-nowrap items-center justify-end gap-1.5">
              {onPromote && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={isBusy}
                  aria-label={`Promote ${name} v${e.trial_version}`}
                  onPress={() =>
                    void runAction(e, () => onPromote(e), `Could not promote ${name}. Check verification status.`)
                  }
                >
                  Promote
                </Button>
              )}
              {onQuarantine && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={isBusy}
                  aria-label={`Quarantine ${name} v${e.trial_version}`}
                  onPress={() => void runAction(e, () => onQuarantine(e), `Could not quarantine ${name}. Try again.`)}
                >
                  Quarantine
                </Button>
              )}
              {onRollback && prior !== null && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={isBusy}
                  aria-label={`Rollback ${name} to v${prior}`}
                  onPress={() => void runAction(e, () => onRollback(e), `Could not roll back ${name}. Try again.`)}
                >
                  <RotateCcw aria-hidden />
                  {`v${prior}`}
                </Button>
              )}
            </div>
          );
        },
      });
    }
    return cols;
  }, [busyId, hasActions, onPromote, onQuarantine, onRollback, renderLink]);

  const queuedColumns = React.useMemo<Column<TemplateTrialQueueItem>[]>(
    () => [
      {
        key: "position",
        header: "Order",
        numeric: true,
        sort: false,
        cell: (item) => {
          const idx = queued ? queued.indexOf(item) : -1;
          return <span className="font-mono tabular-nums">{idx >= 0 ? `#${idx + 1}` : format.missing}</span>;
        },
      },
      {
        key: "template",
        header: "Template",
        value: (item) => item.title ?? item.id,
        cell: (item) => {
          const text = item.title ?? item.id;
          return renderLink ? renderLink(item.id, text) : text;
        },
      },
      {
        key: "priority",
        header: "Priority",
        value: (item) => (item.is_live_refinement ? 0 : 1),
        cell: (item) =>
          item.is_live_refinement ? (
            <Status tone="info">Live refinement</Status>
          ) : (
            <Status tone="neutral">Unpublished</Status>
          ),
      },
      {
        key: "band",
        header: "Band",
        value: (item) => item.band ?? null,
        cell: (item) => item.band ?? format.missing,
      },
      {
        key: "version",
        header: "Revision",
        numeric: true,
        value: (item) => item.version,
        cell: (item) => <span className="font-mono tabular-nums">{`v${format.integer(item.version)}`}</span>,
      },
      {
        key: "reason",
        header: "Reason",
        sort: false,
        value: (item) => item.queue_reason ?? null,
        cell: (item) => item.queue_reason || format.missing,
      },
    ],
    [queued, renderLink],
  );

  return (
    <section aria-labelledby={headingId} className={cn("grid gap-6", className)}>
      <h2 id={headingId} className="type-heading text-foreground">
        {label}
      </h2>

      <MetricStrip label="Trial capacity">
        <Metric label="Active trials" value={`${format.integer(active.length)} / ${format.integer(maxActive)}`} />
        <Metric label="Per-band cap" value={maxPerBand === null ? "None" : format.integer(maxPerBand)} />
        {queued !== undefined && <Metric label="Queued" value={format.integer(queued.length)} />}
        <Metric label="Open slots" value={format.integer(openSlots)} />
      </MetricStrip>

      {shownError && (
        <Alert tone="danger" title="Trial action failed" announce>
          {shownError}
        </Alert>
      )}

      <div className="grid gap-3">
        <h3 className="type-label text-foreground">Active trials</h3>
        {active.length === 0 ? (
          <EmptyState title="No active trials">
            Spotless revisions that pass two-family review enter the queue automatically.
          </EmptyState>
        ) : (
          <DataTable caption="Active canary trials" columns={activeColumns} rows={[...active]} rowKey={(e) => e.id} />
        )}
      </div>

      {queued !== undefined && (
        <div className="grid gap-3">
          <h3 className="type-label text-foreground">Queued next (easiest first)</h3>
          {queued.length === 0 ? (
            <EmptyState title="Trial queue is empty">
              No reviewed revisions are currently waiting for a trial slot.
            </EmptyState>
          ) : (
            <DataTable
              caption="Queued canary trials"
              columns={queuedColumns}
              rows={[...queued]}
              rowKey={(item) => `${item.id}@${item.version}`}
            />
          )}
        </div>
      )}
    </section>
  );
}
