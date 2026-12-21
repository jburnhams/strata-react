import * as React from "react";
import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import { format } from "../lib/format";
import { cn } from "../lib/utils";
import { Button } from "./button";
import { CopyButton } from "./copy-button";
import { DataTable, type Column } from "./data-table";
import { EmptyState } from "./data-view";
import { Field, NativeSelect } from "./field";
import { Metric, MetricStrip } from "./metric";
import { Status } from "./status";
import { ToggleGroup } from "./toggle";

// Renders `strata_python.templates.VerificationReport` JSON emitted by the 6-layer programmatic
// template verifier (`schema`, `generator`, `references`, `sweep`, `distribution`, `assets`). Shaped
// that way because:
// - Both authoring tools (`strata-agent` review) and human publish gates (`/kinds` in Flashtap) need
//   the exact same pass/warning/fail reading without each app re-building table columns, JSON Pointer
//   formatting, and severity/stage filters.
// - Severity is always carried by a word (`Passed`, `Passed with warnings`, `Failed`, `Error`,
//   `Warning`) plus an icon, never colour alone.
// - Filter state stays local rather than in URL params so multiple reports or embedded panels
//   (inside `TemplatePublishPanel`) never fight over query parameters.
// - Step numbers display 1-based (`Step 1`, `Step 2`) matching Flashtap's existing `KindScreen`,
//   while JSON Pointer paths (`/steps/0/...`) remain verbatim so agents and engineers can patch
//   the exact field immediately.

/** Mode passed to `strata_python.templates.verify_template`. */
export type VerifyMode = "draft" | "publish";

/** Severity of a `VerificationIssue`. */
export type VerificationIssueSeverity = "error" | "warning";

/** Verification stage in `strata_python.templates.verify`. */
export type VerificationIssueStage = "schema" | "generator" | "references" | "sweep" | "distribution" | "assets";

const ISSUE_STAGES: readonly VerificationIssueStage[] = [
  "schema",
  "generator",
  "references",
  "sweep",
  "distribution",
  "assets",
];

/** Single machine-readable finding matching `strata_python.templates.VerificationIssue`. */
export type VerificationIssue = {
  code: string;
  severity: VerificationIssueSeverity;
  stage: VerificationIssueStage;
  path: string;
  step?: number | null;
  seed?: number | null;
  message: string;
  hint?: string;
};

/** Per-step sweep statistics matching `strata_python.templates.StepStats`. */
export type VerificationStepStats = {
  step: number;
  seeds_run: number;
  distinct_answers: number;
  expected_cardinality?: number | null;
  most_common_share?: number;
  slot_max_share?: number | null;
  trap_hits?: Readonly<Record<string, number>>;
};

/** Verification report JSON matching `strata_python.templates.VerificationReport`. */
export type VerificationReport = {
  ok: boolean;
  mode: VerifyMode;
  template_id?: string | null;
  content_hash?: string | null;
  snapshots?: Readonly<Record<string, string>>;
  duration_ms?: number;
  steps?: readonly VerificationStepStats[];
  issues?: readonly VerificationIssue[];
};

/** Props for `VerificationReportView`. */
export type VerificationReportViewProps = {
  /** Serialized `strata_python.templates.VerificationReport` payload. */
  report: VerificationReport;
  /** Initial severity filter (`"all"`, `"error"`, or `"warning"`). */
  defaultSeverity?: "all" | VerificationIssueSeverity;
  /** Initial stage filter (`"all"` or one of the 6 verification stages). */
  defaultStage?: "all" | VerificationIssueStage;
  /** Accessible label for the report region; defaults to `"Verification report"`. */
  label?: string;
  /** Layout classes at the call site. */
  className?: string;
};

/** @internal Truncates a content/snapshot hash to 12 hex characters for compact display. */
export function shortHash(hash: string): string {
  return hash.length > 12 ? hash.slice(0, 12) : hash;
}

function formatDurationMs(ms: number | undefined): string {
  if (ms == null || !Number.isFinite(ms)) return format.missing;
  return `${format.integer(ms)}\u00a0ms`;
}

function formatTrapHits(hits: Readonly<Record<string, number>> | undefined): string {
  if (!hits) return format.missing;
  const entries = Object.entries(hits);
  if (entries.length === 0) return format.missing;
  return entries.map(([name, count]) => `${name}: ${format.integer(count)}`).join(", ");
}

const stepColumns: Column<VerificationStepStats>[] = [
  {
    key: "step",
    header: "Step",
    numeric: true,
    value: (s) => s.step,
    cell: (s) => format.integer(s.step + 1),
  },
  {
    key: "seeds_run",
    header: "Seeds",
    numeric: true,
    value: (s) => s.seeds_run,
    cell: (s) => format.integer(s.seeds_run),
  },
  {
    key: "distinct_answers",
    header: "Distinct answers",
    numeric: true,
    value: (s) => s.distinct_answers,
    cell: (s) => format.integer(s.distinct_answers),
  },
  {
    key: "expected_cardinality",
    header: "Expected",
    numeric: true,
    hideBelow: "sm",
    value: (s) => s.expected_cardinality ?? null,
    cell: (s) => format.integer(s.expected_cardinality),
  },
  {
    key: "most_common_share",
    header: "Top answer share",
    numeric: true,
    value: (s) => s.most_common_share ?? null,
    cell: (s) => format.share(s.most_common_share),
  },
  {
    key: "slot_max_share",
    header: "Max slot share",
    numeric: true,
    hideBelow: "md",
    value: (s) => s.slot_max_share ?? null,
    cell: (s) => format.share(s.slot_max_share),
  },
  {
    key: "trap_hits",
    header: "Trap hits",
    hideBelow: "lg",
    sort: false,
    cell: (s) => {
      const formatted = formatTrapHits(s.trap_hits);
      return formatted === format.missing ? (
        <span className="text-muted-foreground">{format.missing}</span>
      ) : (
        <span className="font-mono type-caption tabular-nums">{formatted}</span>
      );
    },
  },
];

/** Renders a `strata_python.templates.VerificationReport` with summary metrics, step statistics, and filterable issues. */
export function VerificationReportView({
  report,
  defaultSeverity = "all",
  defaultStage = "all",
  label = "Verification report",
  className,
}: VerificationReportViewProps) {
  const [severityFilter, setSeverityFilter] = React.useState<"all" | VerificationIssueSeverity>(defaultSeverity);
  const [stageFilter, setStageFilter] = React.useState<"all" | VerificationIssueStage>(defaultStage);
  const headingId = React.useId();

  const steps = report.steps ?? [];
  const issues = report.issues ?? [];
  const snapshots = report.snapshots ? Object.entries(report.snapshots) : [];

  const errorCount = issues.filter((i) => i.severity === "error").length;
  const warningCount = issues.filter((i) => i.severity === "warning").length;
  const passed = report.ok && errorCount === 0;
  const hasWarnings = warningCount > 0;

  const filteredIssues = React.useMemo(
    () =>
      issues.filter((issue) => {
        if (severityFilter !== "all" && issue.severity !== severityFilter) return false;
        if (stageFilter !== "all" && issue.stage !== stageFilter) return false;
        return true;
      }),
    [issues, severityFilter, stageFilter],
  );

  const filtersActive = severityFilter !== "all" || stageFilter !== "all";
  const stageCounts = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const issue of issues) counts.set(issue.stage, (counts.get(issue.stage) ?? 0) + 1);
    return counts;
  }, [issues]);

  const statusTone = !passed ? "danger" : hasWarnings ? "warning" : "success";
  const statusIcon = !passed ? CircleAlert : hasWarnings ? TriangleAlert : CircleCheck;
  const statusWord = !passed ? "Failed" : hasWarnings ? "Passed with warnings" : "Passed";

  return (
    <section aria-labelledby={headingId} className={cn("grid gap-5", className)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 id={headingId} className="type-heading text-foreground">
            {label}
          </h3>
          <Status tone={statusTone} icon={statusIcon}>
            {statusWord}
          </Status>
          <Status tone="neutral">{report.mode === "publish" ? "Publish mode" : "Draft mode"}</Status>
        </div>
        <p className="type-body-sm text-muted-foreground tabular-nums">
          {issues.length === 0
            ? "No issues reported."
            : `${format.count(errorCount, "error")}, ${format.count(warningCount, "warning")}`}
        </p>
      </div>

      <MetricStrip label="Verification summary">
        <Metric label="Errors" value={format.integer(errorCount)} />
        <Metric label="Warnings" value={format.integer(warningCount)} />
        <Metric label="Steps" value={format.integer(steps.length)} />
        <Metric label="Duration" value={formatDurationMs(report.duration_ms)} />
      </MetricStrip>

      {(report.template_id || report.content_hash || snapshots.length > 0) && (
        <dl className="grid gap-x-6 gap-y-2 rounded-surface border border-border bg-muted p-3 type-body-sm sm:grid-cols-[max-content_1fr]">
          {report.template_id && (
            <>
              <dt className="text-muted-foreground">Template</dt>
              <dd className="font-mono type-body-sm text-foreground">{report.template_id}</dd>
            </>
          )}
          {report.content_hash && (
            <>
              <dt className="text-muted-foreground">Content hash</dt>
              <dd className="flex flex-wrap items-center gap-2">
                <code className="font-mono type-body-sm text-foreground">{shortHash(report.content_hash)}</code>
                <CopyButton
                  size="sm"
                  text={report.content_hash}
                  labels={{ idle: "Copy hash", pending: "Copying…", done: "Copied" }}
                />
              </dd>
            </>
          )}
          {snapshots.length > 0 && (
            <>
              <dt className="text-muted-foreground">Snapshots</dt>
              <dd className="flex flex-wrap gap-1.5">
                {snapshots.map(([source, hash]) => (
                  <span
                    key={source}
                    className="inline-flex items-center gap-1 rounded-control border border-border bg-card px-2 py-0.5 font-mono type-caption text-foreground"
                  >
                    <span className="text-muted-foreground">{source}</span>
                    <span>{shortHash(hash)}</span>
                  </span>
                ))}
              </dd>
            </>
          )}
        </dl>
      )}

      {steps.length > 0 && (
        <div className="grid gap-2">
          <h4 className="type-label text-foreground">Step statistics</h4>
          <DataTable
            caption="Verification step statistics"
            columns={stepColumns}
            rows={[...steps]}
            rowKey={(s) => String(s.step)}
          />
        </div>
      )}

      <div className="grid gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h4 className="type-label text-foreground">
            {issues.length === 0
              ? "Issues"
              : `Issues (${format.integer(filteredIssues.length)} of ${format.integer(issues.length)})`}
          </h4>
          {issues.length > 0 && (
            <div className="flex flex-wrap items-end gap-3">
              <ToggleGroup
                label="Filter issues by severity"
                size="sm"
                value={severityFilter}
                onChange={(v) => setSeverityFilter(v as "all" | VerificationIssueSeverity)}
                options={[
                  { value: "all", label: `All (${format.integer(issues.length)})` },
                  { value: "error", label: `Errors (${format.integer(errorCount)})` },
                  { value: "warning", label: `Warnings (${format.integer(warningCount)})` },
                ]}
              />
              <Field label="Stage" className="min-w-44">
                <NativeSelect
                  size="sm"
                  value={stageFilter}
                  onChange={(e) => setStageFilter(e.target.value as "all" | VerificationIssueStage)}
                >
                  <option value="all">All stages</option>
                  {ISSUE_STAGES.map((stage) => {
                    const count = stageCounts.get(stage) ?? 0;
                    return (
                      <option key={stage} value={stage}>
                        {`${stage} (${format.integer(count)})`}
                      </option>
                    );
                  })}
                </NativeSelect>
              </Field>
            </div>
          )}
        </div>

        {issues.length === 0 ? (
          passed ? (
            <EmptyState title="No issues found">Every verification check passed without errors or warnings.</EmptyState>
          ) : (
            <EmptyState title="No issue details">Verification failed, but no issue details were reported.</EmptyState>
          )
        ) : filteredIssues.length === 0 ? (
          <EmptyState
            title="No matching issues"
            action={
              filtersActive ? (
                <Button
                  size="sm"
                  onClick={() => {
                    setSeverityFilter("all");
                    setStageFilter("all");
                  }}
                >
                  Clear filters
                </Button>
              ) : undefined
            }
          >
            Change the severity or stage filter to inspect the other findings.
          </EmptyState>
        ) : (
          <ul aria-label="Verification issues" className="grid gap-2.5">
            {filteredIssues.map((issue, idx) => {
              const isError = issue.severity === "error";
              return (
                <li
                  key={`${issue.code}-${issue.path}-${issue.step ?? "none"}-${issue.seed ?? "none"}-${idx}`}
                  data-severity={issue.severity}
                  data-stage={issue.stage}
                  className={cn(
                    "grid gap-2 rounded-surface border p-3",
                    isError ? "border-danger bg-danger-subtle" : "border-warning bg-warning-subtle",
                  )}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Status tone={isError ? "danger" : "warning"} icon={isError ? CircleAlert : TriangleAlert}>
                      {isError ? "Error" : "Warning"}
                    </Status>
                    <code className="font-mono type-label text-foreground">{issue.code}</code>
                    <Status tone="neutral">{issue.stage}</Status>
                    {issue.step != null && (
                      <span className="rounded-control border border-border bg-card px-1.5 py-0.5 type-caption text-foreground tabular-nums">
                        {`Step\u00a0${format.integer(issue.step + 1)}`}
                      </span>
                    )}
                    {issue.seed != null && (
                      <span className="rounded-control border border-border bg-card px-1.5 py-0.5 font-mono type-caption text-foreground tabular-nums">
                        {`Seed\u00a0${format.integer(issue.seed)}`}
                      </span>
                    )}
                  </div>
                  <p className="font-mono type-caption text-muted-foreground break-all">{issue.path}</p>
                  <p className="type-body-sm text-foreground">{issue.message}</p>
                  {issue.hint && (
                    <div className="flex items-start gap-2 rounded-control border border-border bg-card px-2.5 py-2 type-body-sm text-foreground">
                      <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                      <p className="min-w-0">
                        <span className="font-medium">Hint: </span>
                        {issue.hint}
                      </p>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
