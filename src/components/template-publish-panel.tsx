import * as React from "react";
import {
  Archive,
  CircleAlert,
  CircleCheck,
  Eye,
  FlaskConical,
  LoaderCircle,
  PencilLine,
  RotateCcw,
  ShieldAlert,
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
import {
  VerificationReportView,
  shortHash,
  type VerificationReport,
  type VerifyMode,
} from "./verification-report-view";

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
export type TemplateStatus = "draft" | "reviewed" | "trial" | "live" | "retired";

/** Canary trial stage (`strata_python.templates.trial.TRIAL_STAGES`). */
export type TemplateTrialStage = "calibration" | "ramp";

/** Review provenance for a template revision (`review-and-trial.md`). */
export type TemplateReviewProvenance = "unreviewed_legacy" | "reviewed_with_findings" | "verified_clean";

/** Provenance author of an immutable revision (`strata_python.templates.model.AUTHORS`). */
export type TemplateAuthor = "human" | "strata-agent" | "migration" | (string & {});

/** Compact review/verification summary stored on `round_template_versions.review_summary`. */
export type TemplateReviewSummary = {
  ok?: boolean;
  mode?: VerifyMode;
  error_count?: number;
  warning_count?: number;
  errors?: number;
  warnings?: number;
  verify_errors?: number;
  verify_warnings?: number;
  render_defects?: number | readonly unknown[];
  review_findings?: number | readonly unknown[];
  sanity_ok?: boolean;
  model_families?: readonly string[];
  perfect_review?: boolean;
  triage_bucket?: string;
  duration_ms?: number;
  summary?: string;
  findings_url?: string;
  [key: string]: unknown;
};

/** Canary telemetry and rollback metadata stored on `round_templates.trial_meta`. */
export type TemplateTrialMeta = {
  stage?: TemplateTrialStage;
  started_at?: string | null;
  run_id?: string | null;
  t1_pass?: number;
  t1_miss?: number;
  t2_seen?: number;
  t2_right?: number;
  t2_expected_right?: number | null;
  left_count?: number;
  sad_count?: number;
  runtime_errors?: number;
  leak_flags?: number | readonly unknown[];
  prior_live_version?: number | null;
  queue_reason?: string;
  quarantine_reason?: string | null;
  quarantined_version?: number | null;
  quarantined_at?: string | null;
  promoted_version?: number | null;
  promoted_at?: string | null;
  rolled_back_from?: number | null;
  rolled_back_to?: number | null;
  [key: string]: unknown;
};

/** Mutable template identity & lifecycle record matching `round_templates`. */
export type TemplateSummary = {
  id: string;
  status: TemplateStatus;
  live_version: number | null;
  latest_version: number;
  trial_version?: number | null;
  trial_meta?: TemplateTrialMeta | null;
  review_provenance?: TemplateReviewProvenance;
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
  /** Currently active trial version pointer from `round_templates.trial_version`. */
  trialVersion?: number | null;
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

/** Props for `TemplateProvenanceBadge`. */
export type TemplateProvenanceBadgeProps = {
  /** Provenance verdict for a revision or template. */
  provenance: TemplateReviewProvenance;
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
  /** Starts a canary trial for the selected revision. */
  onStartTrial?: (version: number, note: string) => void | Promise<unknown>;
  /** Promotes the currently active `trial_version` to `live`. */
  onPromoteTrial?: (note: string) => void | Promise<unknown>;
  /** Quarantines the currently active trial back to `draft` (or clears `trial_version` on a live refinement). */
  onQuarantineTrial?: (reason: string, note: string) => void | Promise<unknown>;
  /** One-click rollback of `live_version` to `trial_meta.prior_live_version`. */
  onRollbackLive?: (version: number, note: string) => void | Promise<unknown>;
  /** Controlled loading state for Verify (auto-tracked for async `onVerify` when omitted). */
  verifying?: boolean;
  /** Controlled loading state for Publish (auto-tracked for async `onPublish` when omitted). */
  publishing?: boolean;
  /** Controlled loading state for trial actions (start/promote/quarantine/rollback). */
  trialBusy?: boolean;
  /** External error sentence displayed in an inline `Alert`. */
  error?: string | null;
  /** Disables Verify, Publish, and trial controls. */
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
  trial: { label: "Trial", tone: "info", icon: FlaskConical },
  live: { label: "Live", tone: "success", icon: CircleCheck },
  retired: { label: "Retired", tone: "neutral", icon: Archive },
};

const PROVENANCE_META: Record<TemplateReviewProvenance, { label: string; tone: Tone; icon: IconComponent }> = {
  unreviewed_legacy: { label: "Unreviewed legacy", tone: "neutral", icon: Archive },
  reviewed_with_findings: { label: "Reviewed with findings", tone: "warning", icon: ShieldAlert },
  verified_clean: { label: "Verified clean", tone: "success", icon: ShieldCheck },
};

/** Counts a numeric or array audit/flag field (`null` when missing or invalid). */
export function countAuditItems(raw: number | readonly unknown[] | null | undefined): number | null {
  if (typeof raw === "number" && Number.isInteger(raw) && raw >= 0) return raw;
  if (Array.isArray(raw)) return raw.length;
  return null;
}

/** Derives review provenance (`unreviewed_legacy`, `reviewed_with_findings`, or `verified_clean`) from a revision's `review_summary`. */
export function templateReviewProvenance(summary: TemplateReviewSummary | null | undefined): TemplateReviewProvenance {
  if (!summary) return "unreviewed_legacy";
  const hasAudit =
    "sanity_ok" in summary ||
    "review_findings" in summary ||
    "model_families" in summary ||
    "triage_bucket" in summary ||
    "perfect_review" in summary;
  if (!hasAudit) return "unreviewed_legacy";
  if (summary.ok === false || summary.perfect_review === false) return "reviewed_with_findings";
  if (summary.triage_bucket !== undefined && summary.triage_bucket !== "perfect_review") {
    return "reviewed_with_findings";
  }
  const verifyErrors = summary.verify_errors ?? summary.errors ?? summary.error_count;
  const verifyWarnings = summary.verify_warnings ?? summary.warnings ?? summary.warning_count;
  const renderDefects = countAuditItems(summary.render_defects);
  const reviewFindings = countAuditItems(summary.review_findings);
  const families = new Set(
    Array.isArray(summary.model_families)
      ? summary.model_families
          .filter((f): f is string => typeof f === "string")
          .map((f) => f.trim().toLowerCase())
          .filter(Boolean)
      : [],
  );
  if (
    summary.ok === true &&
    verifyErrors === 0 &&
    verifyWarnings === 0 &&
    renderDefects === 0 &&
    reviewFindings === 0 &&
    summary.sanity_ok === true &&
    families.size >= 2
  ) {
    return "verified_clean";
  }
  return "reviewed_with_findings";
}

/** Status badge displaying a template's review provenance (`unreviewed_legacy`, `reviewed_with_findings`, or `verified_clean`). */
export function TemplateProvenanceBadge({ provenance, className }: TemplateProvenanceBadgeProps) {
  const meta = PROVENANCE_META[provenance];
  return (
    <Status tone={meta.tone} icon={meta.icon} className={className}>
      {meta.label}
    </Status>
  );
}

function ReviewSummaryBadge({ summary }: { summary: TemplateReviewSummary | null | undefined }) {
  if (!summary) return <span className="type-caption text-muted-foreground">Not reviewed</span>;
  const rawErrors = summary.error_count ?? summary.errors ?? summary.verify_errors;
  const rawWarnings = summary.warning_count ?? summary.warnings ?? summary.verify_warnings;
  const errors = typeof rawErrors === "number" ? rawErrors : undefined;
  const warnings = typeof rawWarnings === "number" ? rawWarnings : undefined;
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
  trialVersion = null,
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
        const isTrial = trialVersion !== null && rev.version === trialVersion;
        const isLatest = latestVersion !== null && rev.version === latestVersion;
        const isSelected = selectedVersion !== null && rev.version === selectedVersion;
        const content = (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono type-label text-foreground tabular-nums">{`v${rev.version}`}</span>{" "}
                {isLive && (
                  <Status tone="success" icon={CircleCheck}>
                    Live
                  </Status>
                )}
                {isTrial && (
                  <Status tone="info" icon={FlaskConical}>
                    Trial
                  </Status>
                )}
                {isLatest && !isLive && <Status tone="info">Latest</Status>}
                {isLatest && isLive && <Status tone="neutral">Latest</Status>}{" "}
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
  onStartTrial,
  onPromoteTrial,
  onQuarantineTrial,
  onRollbackLive,
  verifying: verifyingProp,
  publishing: publishingProp,
  trialBusy: trialBusyProp,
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
  const [internalTrialBusy, setInternalTrialBusy] = React.useState(false);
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
  const trialBusy = trialBusyProp ?? internalTrialBusy;
  const busy = verifying || publishing || trialBusy;
  const shownError = errorProp ?? internalError;

  const statusMeta = STATUS_META[template.status];
  const isRetired = template.status === "retired";
  const isAlreadyLive = template.live_version !== null && activeVersion === template.live_version;
  const trialVersion = template.trial_version ?? null;
  const trialMeta = template.trial_meta ?? null;
  const priorLiveVersion =
    typeof trialMeta?.prior_live_version === "number" &&
    Number.isInteger(trialMeta.prior_live_version) &&
    trialMeta.prior_live_version >= 1
      ? trialMeta.prior_live_version
      : null;
  const canStartTrial =
    Boolean(onStartTrial) && !isRetired && activeRevision !== null && !isAlreadyLive && activeVersion !== trialVersion;
  const canRollback =
    Boolean(onRollbackLive) &&
    !isRetired &&
    template.live_version !== null &&
    priorLiveVersion !== null &&
    priorLiveVersion !== template.live_version;
  const leakCount = countAuditItems(trialMeta?.leak_flags) ?? 0;
  const runTrialAction = async (fn: () => void | Promise<unknown>, fallback: string) => {
    if (disabled || busy) return;
    setInternalError(null);
    setInternalTrialBusy(true);
    try {
      await fn();
    } catch (thrown) {
      setInternalError(describeActionError(thrown) ?? fallback);
    } finally {
      setInternalTrialBusy(false);
    }
  };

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
              {template.status === "live" && trialVersion !== null && (
                <Status tone="info" icon={FlaskConical}>
                  {`Trial v${trialVersion}`}
                </Status>
              )}
              {template.review_provenance && <TemplateProvenanceBadge provenance={template.review_provenance} />}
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
            {canStartTrial && onStartTrial && (
              <Button
                variant="outline"
                disabled={disabled || busy}
                aria-busy={trialBusy || undefined}
                onPress={() =>
                  void runTrialAction(
                    () => onStartTrial(activeVersion, note),
                    "Could not start trial. Check template status and try again.",
                  )
                }
              >
                <FlaskConical aria-hidden />
                {`Start trial v${activeVersion}`}
              </Button>
            )}
            {canRollback && onRollbackLive && priorLiveVersion !== null && (
              <Button
                variant="outline"
                disabled={disabled || busy}
                aria-busy={trialBusy || undefined}
                onPress={() =>
                  void runTrialAction(
                    () => onRollbackLive(priorLiveVersion, note),
                    "Rollback did not complete. Check live version before retrying.",
                  )
                }
              >
                <RotateCcw aria-hidden />
                {`Rollback to v${priorLiveVersion}`}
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
        {trialVersion !== null && <Metric label="Trial version" value={`v${trialVersion}`} />}
        <Metric label="Latest version" value={`v${template.latest_version}`} />
        <Metric label="Revisions" value={format.integer(revisions.length)} />
        <Metric label="Updated" value={template.updated_at ? format.date(template.updated_at) : format.missing} />
      </MetricStrip>

      {(trialVersion !== null || trialMeta?.quarantine_reason) && (
        <section
          aria-label="Canary trial status"
          className="grid gap-3 rounded-surface border border-border bg-muted p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {trialVersion !== null ? (
                <>
                  <Status tone="info" icon={FlaskConical}>
                    {trialMeta?.stage === "ramp" ? "T2 ramp" : "T1 calibration"}
                  </Status>
                  <span className="type-label text-foreground">
                    {`Canary v${trialVersion}${template.live_version !== null ? ` (serving live v${template.live_version})` : ""}`}
                  </span>
                </>
              ) : (
                <>
                  <Status tone="warning" icon={TriangleAlert}>
                    Quarantined
                  </Status>
                  <span className="type-body-sm text-foreground">
                    {`Last trial pulled back: ${String(trialMeta?.quarantine_reason)}`}
                  </span>
                </>
              )}
              {trialMeta?.queue_reason && (
                <span className="type-caption text-muted-foreground">{trialMeta.queue_reason}</span>
              )}
            </div>
            {trialVersion !== null && !isRetired && (onPromoteTrial || onQuarantineTrial) && (
              <div className="flex flex-wrap items-center gap-2">
                {onPromoteTrial && (
                  <Button
                    variant="outline"
                    disabled={disabled || busy}
                    aria-busy={trialBusy || undefined}
                    onPress={() =>
                      void runTrialAction(
                        () => onPromoteTrial(note),
                        "Could not promote trial. Check verification status and try again.",
                      )
                    }
                  >
                    {`Promote trial v${trialVersion}`}
                  </Button>
                )}
                {onQuarantineTrial && (
                  <Button
                    variant="outline"
                    disabled={disabled || busy}
                    aria-busy={trialBusy || undefined}
                    onPress={() =>
                      void runTrialAction(
                        () => onQuarantineTrial("manual_quarantine", note),
                        "Could not quarantine trial. Try again.",
                      )
                    }
                  >
                    Quarantine trial
                  </Button>
                )}
              </div>
            )}
          </div>
          {trialMeta && (
            <div className="flex flex-wrap gap-x-6 gap-y-1 type-caption text-muted-foreground tabular-nums">
              <span>{`T1 calibration: ${format.integer(trialMeta.t1_pass ?? 0)} pass / ${format.integer(trialMeta.t1_miss ?? 0)} miss`}</span>
              <span>{`T2 ramp: ${format.integer(trialMeta.t2_right ?? 0)} / ${format.integer(trialMeta.t2_seen ?? 0)} right`}</span>
              <span>{`Abandoned: ${format.integer(trialMeta.left_count ?? 0)}`}</span>
              <span>{`Sad ratings: ${format.integer(trialMeta.sad_count ?? 0)}`}</span>
              <span>{`Errors: ${format.integer(trialMeta.runtime_errors ?? 0)}`}</span>
              <span>{`Leak flags: ${format.integer(leakCount)}`}</span>
            </div>
          )}
        </section>
      )}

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
          trialVersion={trialVersion}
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
