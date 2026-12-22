import type { Meta, StoryObj } from "@storybook/react-vite";
import { TemplatePublishPanel, type TemplateRevision, type TemplateSummary, type VerificationReport } from "../src";

// Lifecycle review/publish panel for DB-backed `RoundTemplate` records across draft, live, retired, and error states.

const DRAFT_TEMPLATE: TemplateSummary = {
  id: "number_pyramid",
  title: "Number pyramid",
  description: "Fill missing cells where each brick equals the sum of the two beneath it",
  status: "draft",
  live_version: 1,
  latest_version: 3,
  note: "Tightened step 2 bounds after blind review",
  updated_at: "2026-12-21T14:30:00Z",
};

const REVISIONS: TemplateRevision[] = [
  {
    version: 3,
    content_hash: "9f2a4c6e8b0d1f3a5c7e9b1d3f5a7c9e1b3d5f7a9c1e3b5d",
    author: "strata-agent",
    author_run_id: "run_01J9XK2M",
    created_at: "2026-12-21T14:20:00Z",
    review_summary: { ok: true, mode: "publish", error_count: 0, warning_count: 0, summary: "Ready for promotion" },
  },
  {
    version: 2,
    content_hash: "4b7c2d9e1f0a3b5c6d8e9f0a1b2c3d4e5f6a7b8c9d0e1f2a",
    author: "strata-agent",
    author_run_id: "run_01J9X99A",
    created_at: "2026-12-21T11:05:00Z",
    review_summary: { ok: false, mode: "draft", error_count: 1, warning_count: 1, summary: "Trap missing" },
  },
  {
    version: 1,
    content_hash: "1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f",
    author: "migration",
    author_run_id: null,
    created_at: "2026-12-20T09:00:00Z",
    review_summary: null,
  },
];

const PASS_REPORT: VerificationReport = {
  ok: true,
  mode: "publish",
  template_id: "number_pyramid",
  content_hash: "9f2a4c6e8b0d1f3a5c7e9b1d3f5a7c9e1b3d5f7a9c1e3b5d",
  snapshots: { curriculum_bundle: "36e9dcc4d820b077", etch_manifest: "a1b2c3d4e5f60708" },
  duration_ms: 412,
  steps: [
    { step: 0, seeds_run: 1000, distinct_answers: 64, most_common_share: 0.04, trap_hits: { sum_mismatch: 1000 } },
    { step: 1, seeds_run: 1000, distinct_answers: 148, most_common_share: 0.02, trap_hits: { given_changed: 840 } },
  ],
  issues: [],
};

const FAIL_REPORT: VerificationReport = {
  ok: false,
  mode: "draft",
  template_id: "number_pyramid",
  content_hash: "4b7c2d9e1f0a3b5c6d8e9f0a1b2c3d4e5f6a7b8c9d0e1f2a",
  duration_ms: 198,
  steps: [{ step: 0, seeds_run: 200, distinct_answers: 18, most_common_share: 0.12 }],
  issues: [
    {
      code: "SWEEP_CHECK_FAILED",
      severity: "error",
      stage: "sweep",
      path: "/steps/0",
      step: 0,
      seed: 19,
      message: "Checker accepted a mutated given brick instead of returning 'given_changed'.",
      hint: "Validate response.grid against puzzle givens before scoring hidden values.",
    },
  ],
};

const noop = () => undefined;

const meta = { title: "Data/TemplatePublishPanel", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Draft template with a passing publish verification report ready for human promotion. */
export const DraftReady: Story = {
  render: () => (
    <TemplatePublishPanel
      template={DRAFT_TEMPLATE}
      revisions={REVISIONS}
      report={PASS_REPORT}
      requirePassingVerification
      onVerify={noop}
      onPublish={noop}
    />
  ),
};

/** Draft revision blocked from publishing because verification reported an error. */
export const DraftBlockedByFailure: Story = {
  render: () => (
    <TemplatePublishPanel
      template={{ ...DRAFT_TEMPLATE, latest_version: 2 }}
      revisions={REVISIONS.slice(1)}
      selectedVersion={2}
      report={FAIL_REPORT}
      onVerify={noop}
      onPublish={noop}
    />
  ),
};

/** Live template with the live revision selected; Publish is disabled with an explanation. */
export const LiveSelected: Story = {
  render: () => (
    <TemplatePublishPanel
      template={{ ...DRAFT_TEMPLATE, status: "live", live_version: 3, latest_version: 3 }}
      revisions={REVISIONS}
      selectedVersion={3}
      report={PASS_REPORT}
      onVerify={noop}
      onPublish={noop}
    />
  ),
};

/** Retired template disabling both publishing and review note edits. */
export const Retired: Story = {
  render: () => (
    <TemplatePublishPanel
      template={{ ...DRAFT_TEMPLATE, status: "retired", live_version: null, note: "Superseded by v2 family" }}
      revisions={REVISIONS}
      report={null}
      onVerify={noop}
      onPublish={noop}
    />
  ),
};

/** Reviewed template requiring verification before publishing, showing inline verifying and error state. */
export const VerifyingWithError: Story = {
  render: () => (
    <TemplatePublishPanel
      template={{ ...DRAFT_TEMPLATE, status: "reviewed", live_version: null }}
      revisions={REVISIONS}
      report={null}
      requirePassingVerification
      verifying
      error="Verification endpoint timed out while sweeping step 2. Try again."
      onVerify={noop}
      onPublish={noop}
    />
  ),
};

/** Unpublished template in T1 calibration trial with verified clean provenance. */
export const TrialCalibration: Story = {
  render: () => (
    <TemplatePublishPanel
      template={{
        ...DRAFT_TEMPLATE,
        status: "trial",
        live_version: null,
        trial_version: 3,
        review_provenance: "verified_clean",
        trial_meta: {
          stage: "calibration",
          t1_pass: 2,
          t1_miss: 0,
          t2_seen: 0,
          t2_right: 0,
          left_count: 0,
          sad_count: 0,
          runtime_errors: 0,
          leak_flags: 0,
          queue_reason: "unpublished:B1",
        },
      }}
      revisions={REVISIONS}
      report={PASS_REPORT}
      onVerify={noop}
      onPublish={noop}
      onPromoteTrial={noop}
      onQuarantineTrial={noop}
    />
  ),
};

/** Live template serving v1 while canarying v3 in T2 ramp, with 1-click rollback to prior live v2. */
export const LiveWithRampTrial: Story = {
  render: () => (
    <TemplatePublishPanel
      template={{
        ...DRAFT_TEMPLATE,
        status: "live",
        live_version: 1,
        trial_version: 3,
        review_provenance: "verified_clean",
        trial_meta: {
          stage: "ramp",
          t1_pass: 3,
          t1_miss: 0,
          t2_seen: 6,
          t2_right: 5,
          left_count: 0,
          sad_count: 0,
          runtime_errors: 0,
          leak_flags: 0,
          prior_live_version: 2,
          queue_reason: "live_refinement:B1",
        },
      }}
      revisions={REVISIONS}
      report={PASS_REPORT}
      onVerify={noop}
      onPublish={noop}
      onPromoteTrial={noop}
      onQuarantineTrial={noop}
      onRollbackLive={noop}
    />
  ),
};

/** Live template serving v2 after a canary trial was quarantined, with 1-click rollback to prior live v1. */
export const QuarantinedWithRollback: Story = {
  render: () => (
    <TemplatePublishPanel
      template={{
        ...DRAFT_TEMPLATE,
        status: "live",
        live_version: 2,
        trial_version: null,
        review_provenance: "reviewed_with_findings",
        trial_meta: {
          stage: "calibration",
          t1_pass: 1,
          t1_miss: 2,
          left_count: 1,
          sad_count: 1,
          runtime_errors: 0,
          leak_flags: 0,
          prior_live_version: 1,
          quarantine_reason: "mastered_misses",
        },
      }}
      revisions={REVISIONS}
      report={null}
      onVerify={noop}
      onStartTrial={noop}
      onRollbackLive={noop}
      onPublish={noop}
    />
  ),
};
