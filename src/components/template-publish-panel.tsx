import * as React from "react";
import {
  Archive,
  CircleAlert,
  CircleCheck,
  Eye,
  LoaderCircle,
  PencilLine,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import { describeActionError } from "../lib/errors";
import { format } from "../lib/format";
import type { IconComponent } from "../lib/icon";
import { cn } from "../lib/utils";
import { Alert } from "./alert";
import { Button } from "./button";
import { CopyButton } from "./copy-button";
import { AlertDialog } from "./dialog";
import { EmptyState } from "./data-view";
import { Field, Input } from "./field";
import { Metric, MetricStrip } from "./metric";
import { Status, type Tone } from "./status";
import { VerificationReportView, type VerificationReport, type VerifyMode } from "./verification-report-view";

// Lifecycle review and publish panel for DB-backed `RoundTemplate` records (`round_templates` and
// immutable `round_template_versions` in `strata_python.templates.store`). Shaped that way because:
// - Agents draft and edit revisions; a human promotes a revision to `live`. Keeping metadata,
//   revision history, the embedded `VerificationReportView`, and the Verify / Publish actions in
//   one shared component ensures Flashtap and future learning apps enforce the same human gate.
// - Respects the one-filled-button rule: `Verify` is `outline`, and `Publish` is the panel's
//   single filled `default` action.
// - Publishing is irreversible for learners seeing the new revision right away, so it opens an
//   `AlertDialog` confirmation (`tone="default"`, Cancel focused first, stays open with any server
//   error) unless `confirmPublish={false}`.
// - Disabled Publish buttons always explain why in visible text (`retired`, already live, failed
//   verification report, or missing passing verification when `requirePassingVerification` is set).

/** Lifecycle status of a `RoundTemplate` (`strata_python.templates.model.STATUSES`). */
export type TemplateStatus = "draft" | "reviewed" | "live" | "retired";

/** Provenance author of an immutable revision (`strata_python.templates.model.AUTHORS`). */
export type TemplateAuthor = "human" | "strata-agent" | "migration" | (string & {});

/** Compact review/verification summary stored on `round_template_versions.review_summary`. */
export type TemplateReviewSummary = {
  ok?: boolean;
  mode?: VerifyMode;
  error_count?: number;
  warning_count?: number;
  duration_ms?: number;
  summary?: string;
  findings_url?: string;
  [key: string]: unknown;
};

/** Mutable template identity & lifecycle record matching `round_templates`. */
export type TemplateSummary = {
  id: string;
  status: TemplateStatus;
  live_version: number | null;
  latest_version: number;
  note?: string;
  title?: string;
  description?: string;
  created_at?: string | null;
  updated_at?: string | null;
};

/** Immutable revision record matching `round_template_versions`. */
export type TemplateRevision = {
  template_id?: string;
  version: number;
  content_hash: string;
  author: TemplateAuthor;
  author_run_id?: string | null;
  created_at: string;
  review_summary?: TemplateReviewSummary | null;
};

/** Props for `TemplateRevisionList`. */
export type TemplateRevisionListProps = {
  /** Immutable template revisions (sorted newest-first for display). */
  revisions: readonly TemplateRevision[];
  /** Currently live version pointer from `round_templates.live_version`. */
  liveVersion?: number | null;
  /** Latest version number from `round_templates.latest_version`. */
  latestVersion?: number | null;
  /** Currently selected revision version being inspected. */
  selectedVersion?: number | null;
  /** Called when the reviewer chooses a revision row to inspect. */
  onSelectVersion?: (version: number) => void;
  /** Accessible label for the revision list. */
  label?: string;
  /** Layout classes at the call site. */
  className?: string;
};

/** Props for `TemplatePublishPanel`. */
export type TemplatePublishPanelProps = {
  /** Template identity and lifecycle metadata. */
  template: TemplateSummary;
  /** Immutable revisions available for inspection/publishing. */
  revisions: readonly TemplateRevision[];
  /** Verification report for the selected revision, if run. */
  report?: VerificationReport | null;
  /** Controlled selected version; defaults to `template.latest_version`. */
  selectedVersion?: number;
  /** Called when the reviewer selects a different revision. */
  onSelectVersion?: (version: number) => void;
  /** Verification mode passed to `onVerify` (default `"publish"`). */
  verifyMode?: VerifyMode;
  /** Runs programmatic verification for the selected version. */
  onVerify?: (version: number, mode: VerifyMode) => void | Promise<unknown>;
  /** Promotes the selected version to `live`, optionally carrying an updated human note. */
  onPublish?: (version: number, note: string) => void | Promise<unknown>;
  /** Controlled loading state for Verify (auto-tracked for async `onVerify` when omitted). */
  verifying?: boolean;
  /** Controlled loading state for Publish (auto-tracked for async `onPublish` when omitted). */
  publishing?: boolean;
  /** External error sentence displayed in an inline `Alert`. */
  error?: string | null;
  /** Disables Verify and Publish controls. */
  disabled?: boolean;
  /** When `true`, blocks Publish until `report` exists and passed (`report.ok === true`). Default `false` (blocks only on a failing report). */
  requirePassingVerification?: boolean;
  /** Show an `AlertDialog` confirmation before invoking `onPublish`. Default `true`. */
  confirmPublish?: boolean;
  /** Layout classes at the call site. */
  className?: string;
};

const STATUS_META: Record<TemplateStatus, { label: string; tone: Tone; icon: IconComponent }> = {
  draft: { label: "Draft", tone: "warning", icon: PencilLine },
  reviewed: { label: "Reviewed", tone: "info", icon: Eye },
  live: { label: "Live", tone: "success", icon: CircleCheck },
  retired: { label: "Retired", tone: "neutral", icon: Archive },
};

function shortHash(hash: string): string {
  return hash.length > 12 ? hash.slice(0, 12) : hash;
}

function ReviewSummaryBadge({ summary }: { summary: TemplateReviewSummary | null | undefined }) {
  if (!summary) return <span className="type-caption text-muted-foreground">Not reviewed</span>;
  const errors = typeof summary.error_count === "number" ? summary.error_count : undefined;
  const warnings = typeof summary.warning_count === "number" ? summary.warning_count : undefined;
  const hasOk = typeof summary.ok === "boolean";
  const failed = hasOk && (!summary.ok || (errors ?? 0) > 0);
  const warned = hasOk && !failed && (warnings ?? 0) > 0;
  const tone: Tone = !hasOk ? "info" : failed ? "danger" : warned ? "warning" : "success";
  const word = !hasOk ? "Reviewed" : failed ? "Failed" : warned ? "Warnings" : "Passed";
  const icon = !hasOk ? Eye : failed ? CircleAlert : warned ? TriangleAlert : CircleCheck;
  const counts: string[] = [];
  if (errors !== undefined) counts.push(format.count(errors, "error"));
  if (warnings !== undefined) counts.push(format.count(warnings, "warning"));
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Status tone={tone} icon={icon}>
        {word}
      </Status>
      {summary.mode && <span className="type-caption text-muted-foreground">{summary.mode}</span>}
      {counts.length > 0 && (
        <span className="type-caption text-muted-foreground tabular-nums">{counts.join(", ")}</span>
      )}
      {summary.summary && <span className="type-caption text-foreground">{summary.summary}</span>}
    </div>
  );
}

/** Displays immutable `round_template_versions` rows with hash, author provenance, timestamp, and review summary. */
export function TemplateRevisionList({
  revisions,
  liveVersion = null,
  latestVersion = null,
  selectedVersion = null,
  onSelectVersion,
  label = "Revisions",
  className,
}: TemplateRevisionListProps) {
  const ordered = React.useMemo(() => [...revisions].sort((a, b) => b.version - a.version), [revisions]);

  if (ordered.length === 0) {
    return (
      <EmptyState title="No revisions">
        Save a draft revision to inspect its hash, provenance, and verification summary.
      </EmptyState>
    );
  }

  return (
    <ul aria-label={label} className={cn("grid gap-2", className)}>
      {ordered.map((rev) => {
        const isLive = liveVersion !== null && rev.version === liveVersion;
        const isLatest = latestVersion !== null && rev.version === latestVersion;
        const isSelected = selectedVersion !== null && rev.version === selectedVersion;
        const content = (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono type-label text-foreground tabular-nums">{`v${rev.version}`}</span>
                {isLive && (
                  <Status tone="success" icon={CircleCheck}>
                    Live
                  </Status>
                )}
                {isLatest && !isLive && <Status tone="info">Latest</Status>}
                {isLatest && isLive && <Status tone="neutral">Latest</Status>}
                <code className="font-mono type-caption text-muted-foreground">{shortHash(rev.content_hash)}</code>
              </div>
              <span className="type-caption text-muted-foreground">{format.dateTime(rev.created_at)}</span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 type-caption text-muted-foreground">
                <span>
                  {"Author: "}
                  <span className="text-foreground">{rev.author}</span>
                </span>
                {rev.author_run_id && (
                  <code className="rounded-control border border-border bg-muted px-1.5 py-0.5 font-mono text-foreground">
                    {`run ${rev.author_run_id}`}
                  </code>
                )}
              </div>
              <ReviewSummaryBadge summary={rev.review_summary} />
            </div>
          </>
        );

        return (
          <li key={rev.version}>
            {onSelectVersion ? (
              <button
                type="button"
                aria-pressed={isSelected}
                aria-current={isSelected ? "true" : undefined}
                onClick={() => onSelectVersion(rev.version)}
                className={cn(
                  "grid w-full cursor-pointer gap-2 rounded-surface border p-3 text-left transition-state press",
                  isSelected ? "border-2 border-foreground bg-muted" : "border-border bg-card hover:bg-muted",
                )}
              >
                {content}
              </button>
            ) : (
              <div
                data-selected={isSelected || undefined}
                className={cn(
                  "grid gap-2 rounded-surface border p-3",
                  isSelected ? "border-2 border-foreground bg-muted" : "border-border bg-card",
                )}
              >
                {content}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Human-gated review and publish panel combining template metadata, revision list, verification report, and actions. */
export function TemplatePublishPanel({
  template,
  revisions,
  report = null,
  selectedVersion,
  onSelectVersion,
  verifyMode = "publish",
  onVerify,
  onPublish,
  verifying: verifyingProp,
  publishing: publishingProp,
  error: errorProp = null,
  disabled = false,
  requirePassingVerification = false,
  confirmPublish = true,
  className,
}: TemplatePublishPanelProps) {
  const headingId = React.useId();
  const [internalVersion, setInternalVersion] = React.useState(template.latest_version);
  const [note, setNote] = React.useState(template.note ?? "");
  const [internalVerifying, setInternalVerifying] = React.useState(false);
  const [internalPublishing, setInternalPublishing] = React.useState(false);
  const [internalError, setInternalError] = React.useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = React.useState<{ templateId: string; version: number } | null>(null);

  React.useEffect(() => {
    setNote(template.note ?? "");
  }, [template.id, template.note]);

  React.useEffect(() => {
    setInternalVersion(template.latest_version);
    setInternalError(null);
    setConfirmTarget(null);
    // Reset only when the template identity changes, not when refetches update latest_version or note.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [template.id]);

  const activeVersion = selectedVersion ?? internalVersion;
  const activeRevision = revisions.find((r) => r.version === activeVersion) ?? null;
  const handleSelectVersion = (version: number) => {
    if (selectedVersion === undefined) setInternalVersion(version);
    setConfirmTarget(null);
    onSelectVersion?.(version);
  };

  const verifying = verifyingProp ?? internalVerifying;
  const publishing = publishingProp ?? internalPublishing;
  const busy = verifying || publishing;
  const shownError = errorProp ?? internalError;

  const statusMeta = STATUS_META[template.status];
  const isRetired = template.status === "retired";
  const isAlreadyLive = template.live_version !== null && activeVersion === template.live_version;

  // Bind a supplied report strictly to the selected template and revision hash.
  const reportTemplateMismatch = report !== null && report.template_id != null && report.template_id !== template.id;
  const reportHashMismatch =
    report !== null &&
    report.content_hash != null &&
    activeRevision !== null &&
    report.content_hash !== activeRevision.content_hash;
  const reportMismatch = reportTemplateMismatch || reportHashMismatch;
  const activeReport = reportMismatch ? null : report;

  const reportFailed =
    activeReport !== null && (!activeReport.ok || (activeReport.issues ?? []).some((i) => i.severity === "error"));
  const missingRequiredPass = requirePassingVerification && (!activeReport || !activeReport.ok);

  let publishBlockedReason: string | null = null;
  if (!activeRevision) publishBlockedReason = "No revision is selected to publish.";
  else if (isRetired) publishBlockedReason = "Retired templates cannot be published.";
  else if (isAlreadyLive) publishBlockedReason = `Revision v${activeVersion} is already live.`;
  else if (reportFailed) publishBlockedReason = "Fix verification errors before publishing this revision.";
  else if (missingRequiredPass) publishBlockedReason = "Run verification and pass all checks before publishing.";

  const verifyDisabled = disabled || busy || !activeRevision || !onVerify;
  const publishDisabled = disabled || busy || !onPublish || publishBlockedReason !== null;

  const confirmOpen =
    confirmTarget !== null &&
    confirmTarget.templateId === template.id &&
    confirmTarget.version === activeVersion &&
    (publishing || !publishDisabled);

  React.useEffect(() => {
    if (confirmTarget !== null && !confirmOpen) {
      setConfirmTarget(null);
    }
  }, [confirmTarget, confirmOpen]);

  const runVerify = async () => {
    if (!onVerify || !activeRevision || verifyDisabled) return;
    setInternalError(null);
    setInternalVerifying(true);
    try {
      await onVerify(activeRevision.version, verifyMode);
    } catch (thrown) {
      setInternalError(describeActionError(thrown) ?? "Verification could not be completed. Try again.");
    } finally {
      setInternalVerifying(false);
    }
  };

  const PUBLISH_UNKNOWN_ERROR = "Publish did not complete. Check the template status before trying again.";

  const runPublish = async (showInlineError: boolean) => {
    if (!onPublish || !activeRevision || publishDisabled) {
      if (!showInlineError) {
        throw new Error(publishBlockedReason ?? "Publishing is currently unavailable.");
      }
      return;
    }
    setInternalError(null);
    setInternalPublishing(true);
    try {
      await onPublish(activeRevision.version, note);
    } catch (thrown) {
      const message = describeActionError(thrown) ?? PUBLISH_UNKNOWN_ERROR;
      if (showInlineError) {
        setInternalError(message);
      }
      throw new Error(message);
    } finally {
      setInternalPublishing(false);
    }
  };

  return (
    <section aria-labelledby={headingId} className={cn("grid gap-6", className)}>
      <header className="grid gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id={headingId} className="type-title text-foreground">
                {template.title ?? template.id}
              </h2>
              <Status tone={statusMeta.tone} icon={statusMeta.icon}>
                {statusMeta.label}
              </Status>
            </div>
            {template.title && template.title !== template.id && (
              <code className="font-mono type-caption text-muted-foreground">{template.id}</code>
            )}
            {template.description && <p className="type-body-sm text-muted-foreground">{template.description}</p>}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onVerify && (
              <Button
                variant="outline"
                disabled={verifyDisabled}
                aria-busy={verifying || undefined}
                onPress={() => void runVerify()}
              >
                {verifying ? (
                  <LoaderCircle aria-hidden className="motion-safe:animate-spin" />
                ) : (
                  <ShieldCheck aria-hidden />
                )}
                {verifying ? "Verifying…" : "Verify"}
              </Button>
            )}
            {onPublish &&
              (confirmPublish ? (
                <>
                  <Button
                    variant="default"
                    disabled={publishDisabled}
                    aria-busy={publishing || undefined}
                    onPress={() => {
                      setInternalError(null);
                      setConfirmTarget({ templateId: template.id, version: activeVersion });
                    }}
                  >
                    {publishing && <LoaderCircle aria-hidden className="motion-safe:animate-spin" />}
                    {publishing ? "Publishing…" : `Publish v${activeVersion}`}
                  </Button>
                  <AlertDialog
                    open={confirmOpen}
                    onOpenChange={(open) =>
                      setConfirmTarget(open ? { templateId: template.id, version: activeVersion } : null)
                    }
                    tone="default"
                    title={`Publish ${template.id} v${activeVersion}?`}
                    description={`Learners will receive revision v${activeVersion} once promoted${note.trim() ? ` with note: “${note.trim()}”` : ""}.`}
                    confirm={`Publish v${activeVersion}`}
                    onConfirm={async () => {
                      await runPublish(false);
                    }}
                  />
                </>
              ) : (
                <Button
                  variant="default"
                  disabled={publishDisabled}
                  aria-busy={publishing || undefined}
                  onPress={() => void runPublish(true).catch(() => undefined)}
                >
                  {publishing && <LoaderCircle aria-hidden className="motion-safe:animate-spin" />}
                  {publishing ? "Publishing…" : `Publish v${activeVersion}`}
                </Button>
              ))}
          </div>
        </div>

        {publishBlockedReason && onPublish && (
          <p role="status" className="type-body-sm text-muted-foreground">
            {publishBlockedReason}
          </p>
        )}

        {shownError && (
          <Alert tone="danger" title="Action failed" announce>
            {shownError}
          </Alert>
        )}
      </header>

      <MetricStrip label="Template metadata">
        <Metric label="Live version" value={template.live_version === null ? "None" : `v${template.live_version}`} />
        <Metric label="Latest version" value={`v${template.latest_version}`} />
        <Metric label="Revisions" value={format.integer(revisions.length)} />
        <Metric label="Updated" value={template.updated_at ? format.date(template.updated_at) : format.missing} />
      </MetricStrip>

      {onPublish ? (
        <Field
          label="Review note"
          hint="Recorded with the template lifecycle status when promoting a revision."
          className="max-w-xl"
        >
          <Input
            value={note}
            maxLength={300}
            disabled={disabled || busy || isRetired}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Why this revision is ready for learners"
          />
        </Field>
      ) : (
        template.note && (
          <p className="type-body-sm text-foreground">
            <span className="font-medium text-muted-foreground">Note: </span>
            {template.note}
          </p>
        )
      )}

      {activeRevision && (
        <dl className="grid gap-x-6 gap-y-1.5 rounded-surface border border-border bg-muted p-3 type-body-sm sm:grid-cols-[max-content_1fr]">
          <dt className="text-muted-foreground">Selected revision</dt>
          <dd className="font-mono text-foreground">{`v${activeRevision.version}`}</dd>
          <dt className="text-muted-foreground">Content hash</dt>
          <dd className="flex flex-wrap items-center gap-2">
            <code className="font-mono text-foreground">{shortHash(activeRevision.content_hash)}</code>
            <CopyButton
              size="sm"
              text={activeRevision.content_hash}
              labels={{ idle: "Copy hash", pending: "Copying…", done: "Copied" }}
            />
          </dd>
          <dt className="text-muted-foreground">Author</dt>
          <dd className="text-foreground">
            {activeRevision.author}
            {activeRevision.author_run_id && (
              <span className="ml-2 font-mono type-caption text-muted-foreground">
                {`(${activeRevision.author_run_id})`}
              </span>
            )}
          </dd>
        </dl>
      )}

      <div className="grid gap-3">
        <h3 className="type-heading text-foreground">Revision history</h3>
        <TemplateRevisionList
          revisions={revisions}
          liveVersion={template.live_version}
          latestVersion={template.latest_version}
          selectedVersion={activeVersion}
          onSelectVersion={handleSelectVersion}
        />
      </div>

      <div className="grid gap-3">
        {activeReport ? (
          <VerificationReportView report={activeReport} />
        ) : (
          <EmptyState title="No verification report">
            {reportMismatch
              ? `The available verification report belongs to a different template or revision. ${
                  onVerify ? `Run Verify (${verifyMode} mode) to check revision v${activeVersion}.` : ""
                }`.trim()
              : onVerify
                ? `Run Verify (${verifyMode} mode) to check revision v${activeVersion} before publishing.`
                : `No verification report has been recorded for revision v${activeVersion} yet.`}
          </EmptyState>
        )}
      </div>
    </section>
  );
}
