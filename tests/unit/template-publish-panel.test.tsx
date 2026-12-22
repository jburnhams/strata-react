import { describe, expect, it, vi } from "vite-plus/test";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expectOneFilledButton, renderWithStrata } from "../../src/testing";
import {
  TemplateProvenanceBadge,
  TemplatePublishPanel,
  TemplateRevisionList,
  templateReviewProvenance,
  type TemplateRevision,
  type TemplateSummary,
  type VerificationReport,
} from "../../src";

const TEMPLATE: TemplateSummary = {
  id: "number_pyramid",
  title: "Number pyramid",
  description: "Brick addition pyramid",
  status: "draft",
  live_version: 1,
  latest_version: 3,
  note: "Initial draft note",
  updated_at: "2026-12-21T14:30:00Z",
};

const REVISIONS: TemplateRevision[] = [
  {
    version: 1,
    content_hash: "1a2b3c4d5e6f7a8b9c0d",
    author: "migration",
    created_at: "2026-12-20T09:00:00Z",
    review_summary: null,
  },
  {
    version: 3,
    content_hash: "9f2a4c6e8b0d1f3a5c7e",
    author: "strata-agent",
    author_run_id: "run_01J9XK2M",
    created_at: "2026-12-21T14:20:00Z",
    review_summary: { ok: true, mode: "publish", error_count: 0, warning_count: 0, summary: "Clean sweep" },
  },
  {
    version: 2,
    content_hash: "4b7c2d9e1f0a3b5c6d8e",
    author: "human",
    created_at: "2026-12-21T11:05:00Z",
    review_summary: { ok: true, mode: "draft", warning_count: 1 },
  },
];

const PASS_REPORT: VerificationReport = {
  ok: true,
  mode: "publish",
  template_id: "number_pyramid",
  duration_ms: 350,
  steps: [{ step: 0, seeds_run: 1000, distinct_answers: 60 }],
  issues: [],
};

const FAIL_REPORT: VerificationReport = {
  ok: false,
  mode: "draft",
  template_id: "number_pyramid",
  issues: [
    {
      code: "SWEEP_CHECK_FAILED",
      severity: "error",
      stage: "sweep",
      path: "/steps/0",
      message: "Checker failed.",
    },
  ],
};

describe("TemplateRevisionList", () => {
  it("sorts revisions newest-first, labels live/latest, and handles selection", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    renderWithStrata(
      <TemplateRevisionList
        revisions={REVISIONS}
        liveVersion={1}
        latestVersion={3}
        selectedVersion={3}
        onSelectVersion={onSelect}
      />,
    );

    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(3);
    expect(buttons[0]).toHaveTextContent("v3");
    expect(buttons[0]).toHaveAttribute("aria-pressed", "true");
    expect(buttons[1]).toHaveTextContent("v2");
    expect(buttons[2]).toHaveTextContent("v1");
    expect(within(buttons[2]!).getByText("Live")).toBeInTheDocument();
    expect(within(buttons[0]!).getByText("Latest")).toBeInTheDocument();
    expect(within(buttons[0]!).getByText("Clean sweep")).toBeInTheDocument();
    expect(within(buttons[1]!).getByText("Warnings")).toBeInTheDocument();
    expect(within(buttons[2]!).getByText("Not reviewed")).toBeInTheDocument();

    await user.click(buttons[1]!);
    expect(onSelect).toHaveBeenCalledWith(2);
  });

  it("renders empty state when there are no revisions and handles non-interactive rows", () => {
    const { rerender } = renderWithStrata(<TemplateRevisionList revisions={[]} />);
    expect(screen.getByText("No revisions")).toBeInTheDocument();

    rerender(
      <TemplateRevisionList
        revisions={[
          {
            version: 1,
            content_hash: "short",
            author: "human",
            created_at: "2026-12-20T09:00:00Z",
            review_summary: { summary: "Manual sign-off" },
          },
        ]}
        liveVersion={1}
        latestVersion={1}
      />,
    );
    expect(screen.getByText("Live")).toBeInTheDocument();
    expect(screen.getByText("Latest")).toBeInTheDocument();
    expect(screen.getByText("Reviewed")).toBeInTheDocument();
    expect(screen.getByText("Manual sign-off")).toBeInTheDocument();
  });
});

describe("TemplatePublishPanel", () => {
  it("renders one filled button, verifies, confirms publish with note, and handles rejection", async () => {
    const user = userEvent.setup();
    const onVerify = vi.fn().mockResolvedValue(undefined);
    const onPublish = vi
      .fn()
      .mockRejectedValueOnce(new Error("Server rejected promotion"))
      .mockResolvedValueOnce(undefined);

    renderWithStrata(
      <TemplatePublishPanel
        template={TEMPLATE}
        revisions={REVISIONS}
        report={PASS_REPORT}
        requirePassingVerification
        onVerify={onVerify}
        onPublish={onPublish}
      />,
    );

    expectOneFilledButton();
    await user.click(screen.getByRole("button", { name: "Verify" }));
    expect(onVerify).toHaveBeenCalledWith(3, "publish");

    const noteInput = screen.getByLabelText("Review note");
    await user.clear(noteInput);
    await user.type(noteInput, "Approved by teacher");

    await user.click(screen.getByRole("button", { name: "Publish v3" }));
    const dialog = screen.getByRole("alertdialog", { name: "Publish number_pyramid v3?" });
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toHaveFocus();

    await user.click(within(dialog).getByRole("button", { name: "Publish v3" }));
    expect(onPublish).toHaveBeenNthCalledWith(1, 3, "Approved by teacher");
    expect(within(dialog).getByRole("alert")).toHaveTextContent("Server rejected promotion");

    await user.click(within(dialog).getByRole("button", { name: "Publish v3" }));
    expect(onPublish).toHaveBeenNthCalledWith(2, 3, "Approved by teacher");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("blocks Publish with visible reasons for retired, live, failing, and missing reports", () => {
    const { rerender } = renderWithStrata(
      <TemplatePublishPanel
        template={{ ...TEMPLATE, status: "retired" }}
        revisions={REVISIONS}
        onPublish={() => undefined}
      />,
    );
    expect(screen.getByRole("button", { name: "Publish v3" })).toBeDisabled();
    expect(screen.getByText("Retired templates cannot be published.")).toBeInTheDocument();

    rerender(
      <TemplatePublishPanel
        template={{ ...TEMPLATE, status: "live", live_version: 3 }}
        revisions={REVISIONS}
        onPublish={() => undefined}
      />,
    );
    expect(screen.getByRole("button", { name: "Publish v3" })).toBeDisabled();
    expect(screen.getByText("Revision v3 is already live.")).toBeInTheDocument();

    rerender(
      <TemplatePublishPanel
        template={TEMPLATE}
        revisions={REVISIONS}
        report={FAIL_REPORT}
        onPublish={() => undefined}
      />,
    );
    expect(screen.getByRole("button", { name: "Publish v3" })).toBeDisabled();
    expect(screen.getByText("Fix verification errors before publishing this revision.")).toBeInTheDocument();

    rerender(
      <TemplatePublishPanel
        template={TEMPLATE}
        revisions={REVISIONS}
        report={null}
        requirePassingVerification
        onVerify={() => undefined}
        onPublish={() => undefined}
      />,
    );
    expect(screen.getByRole("button", { name: "Publish v3" })).toBeDisabled();
    expect(screen.getByText("Run verification and pass all checks before publishing.")).toBeInTheDocument();
    expect(screen.getByText("No verification report")).toBeInTheDocument();
  });

  it("supports confirmPublish={false}, inline verify errors, and read-only note display", async () => {
    const user = userEvent.setup();
    const onVerify = vi.fn().mockRejectedValue(new Error("Verify crashed"));
    const onPublish = vi.fn().mockRejectedValue(new Error("Publish crashed"));

    const { rerender } = renderWithStrata(
      <TemplatePublishPanel
        template={TEMPLATE}
        revisions={REVISIONS}
        report={PASS_REPORT}
        confirmPublish={false}
        onVerify={onVerify}
        onPublish={onPublish}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Verify" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Verify crashed");

    await user.click(screen.getByRole("button", { name: "Publish v3" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Publish crashed");

    rerender(<TemplatePublishPanel template={TEMPLATE} revisions={REVISIONS} />);
    expect(screen.getByText("Initial draft note")).toBeInTheDocument();
  });

  it("resets uncontrolled selection, errors, and open confirm when template/eligibility changes and binds reports by hash", async () => {
    const user = userEvent.setup();
    const onPublish = vi.fn().mockRejectedValue("unknown failure");
    const matchingRevs: TemplateRevision[] = [
      {
        version: 3,
        content_hash: "hash-v3",
        author: "strata-agent",
        created_at: "2026-12-21T14:20:00Z",
      },
      {
        version: 2,
        content_hash: "hash-v2",
        author: "human",
        created_at: "2026-12-21T11:05:00Z",
      },
    ];
    const v3PassReport: VerificationReport = {
      ok: true,
      mode: "publish",
      template_id: TEMPLATE.id,
      content_hash: "hash-v3",
      issues: [],
    };

    const { rerender } = renderWithStrata(
      <TemplatePublishPanel
        template={TEMPLATE}
        revisions={matchingRevs}
        report={v3PassReport}
        requirePassingVerification
        onVerify={() => undefined}
        onPublish={onPublish}
      />,
    );

    // Matching v3 report enables Publish.
    expect(screen.getByRole("button", { name: "Publish v3" })).toBeEnabled();

    // Selecting v2 invalidates v3's report and hides the mismatched report.
    await user.click(screen.getByRole("button", { name: /v2/ }));
    expect(screen.getByRole("button", { name: "Publish v2" })).toBeDisabled();
    expect(screen.getByText(/belongs to a different template or revision/i)).toBeInTheDocument();

    // Back on v3, open confirm and verify non-describable rejection omits "Nothing was promoted".
    await user.click(screen.getByRole("button", { name: /v3/ }));
    await user.click(screen.getByRole("button", { name: "Publish v3" }));
    const dialog = screen.getByRole("alertdialog", { name: "Publish number_pyramid v3?" });
    await user.click(within(dialog).getByRole("button", { name: "Publish v3" }));
    expect(within(dialog).getByRole("alert")).toHaveTextContent(
      "Publish did not complete. Check the template status before trying again.",
    );

    // Switching to disabled closes the open confirm instead of allowing silent completion.
    rerender(
      <TemplatePublishPanel
        template={TEMPLATE}
        revisions={matchingRevs}
        report={v3PassReport}
        requirePassingVerification
        disabled
        onVerify={() => undefined}
        onPublish={onPublish}
      />,
    );
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();

    // Non-confirm publish fallback also avoids claiming nothing was promoted, and resets on template.id change.
    rerender(
      <TemplatePublishPanel
        template={TEMPLATE}
        revisions={matchingRevs}
        report={v3PassReport}
        confirmPublish={false}
        onPublish={onPublish}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Publish v3" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Publish did not complete. Check the template status before trying again.",
    );

    const otherRevs: TemplateRevision[] = [
      {
        version: 1,
        content_hash: "hash-other-1",
        author: "migration",
        created_at: "2026-12-20T09:00:00Z",
      },
    ];
    rerender(
      <TemplatePublishPanel
        template={{ ...TEMPLATE, id: "other_template", live_version: null, latest_version: 1 }}
        revisions={otherRevs}
        onPublish={() => undefined}
      />,
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Publish v1" })).toBeEnabled();

    // A report whose template_id differs from template.id is treated as missing verification even with matching hash.
    rerender(
      <TemplatePublishPanel
        template={TEMPLATE}
        revisions={matchingRevs}
        report={{ ...v3PassReport, template_id: "other_template" }}
        requirePassingVerification
        onVerify={() => undefined}
        onPublish={() => undefined}
      />,
    );
    expect(screen.getByRole("button", { name: "Publish v3" })).toBeDisabled();
    expect(screen.getByText(/belongs to a different template or revision/i)).toBeInTheDocument();
  });

  it("derives review provenance fail-closed and renders TemplateProvenanceBadge", () => {
    expect(templateReviewProvenance(null)).toBe("unreviewed_legacy");
    expect(templateReviewProvenance({ ok: true, mode: "publish", errors: 0, warnings: 0 })).toBe("unreviewed_legacy");
    expect(
      templateReviewProvenance({
        ok: true,
        verify_errors: 0,
        verify_warnings: 0,
        render_defects: 0,
        review_findings: [],
        sanity_ok: true,
        model_families: ["Claude", "Gemini"],
      }),
    ).toBe("verified_clean");
    expect(
      templateReviewProvenance({
        ok: true,
        errors: 0,
        warnings: 0,
        render_defects: [],
        review_findings: 0,
        sanity_ok: true,
        model_families: ["anthropic", "  Anthropic  "],
      }),
    ).toBe("reviewed_with_findings");
    expect(
      templateReviewProvenance({
        ok: true,
        verify_errors: 0,
        verify_warnings: 1,
        render_defects: 0,
        review_findings: 0,
        sanity_ok: true,
        model_families: ["anthropic", "openai"],
      }),
    ).toBe("reviewed_with_findings");
    expect(
      templateReviewProvenance({
        verify_errors: 0,
        verify_warnings: 0,
        render_defects: 0,
        review_findings: 0,
        sanity_ok: true,
        model_families: ["anthropic", "openai"],
      }),
    ).toBe("reviewed_with_findings");
    expect(
      templateReviewProvenance({
        ok: false,
        sanity_ok: true,
        model_families: ["anthropic", "openai"],
      }),
    ).toBe("reviewed_with_findings");
    expect(
      templateReviewProvenance({
        ok: true,
        triage_bucket: "template_curable",
        verify_errors: 0,
        verify_warnings: 0,
        render_defects: 0,
        review_findings: 0,
        sanity_ok: true,
        model_families: ["anthropic", "openai"],
      }),
    ).toBe("reviewed_with_findings");

    const { rerender } = renderWithStrata(<TemplateProvenanceBadge provenance="unreviewed_legacy" />);
    expect(screen.getByText("Unreviewed legacy")).toBeInTheDocument();
    rerender(<TemplateProvenanceBadge provenance="reviewed_with_findings" />);
    expect(screen.getByText("Reviewed with findings")).toBeInTheDocument();
    rerender(<TemplateProvenanceBadge provenance="verified_clean" />);
    expect(screen.getByText("Verified clean")).toBeInTheDocument();
  });

  it("renders trial badge, errors/warnings fallback, and accessible spacing in TemplateRevisionList", () => {
    renderWithStrata(
      <TemplateRevisionList
        revisions={[
          {
            version: 2,
            content_hash: "22222222222222222222",
            author: "strata-agent",
            created_at: "2026-12-21T12:00:00Z",
            review_summary: { ok: true, mode: "publish", errors: 0, warnings: 0 },
          },
          {
            version: 1,
            content_hash: "11111111111111111111",
            author: "migration",
            created_at: "2026-12-20T09:00:00Z",
            review_summary: null,
          },
        ]}
        liveVersion={1}
        trialVersion={2}
        latestVersion={2}
        onSelectVersion={() => undefined}
      />,
    );

    const buttons = screen.getAllByRole("button");
    expect(within(buttons[0]!).getByText("Trial")).toBeInTheDocument();
    expect(within(buttons[0]!).getByText("0 errors, 0 warnings")).toBeInTheDocument();
    expect(buttons[1]).toHaveTextContent(/v1\s+Live\s+111111111111/);
    expect(buttons[1]?.textContent).not.toContain("v1111111111111");
  });

  it("handles canary trial status, start/promote/quarantine/rollback actions, and quarantined banner", async () => {
    const user = userEvent.setup();
    const onStartTrial = vi.fn().mockResolvedValue(undefined);
    const onPromoteTrial = vi.fn().mockRejectedValueOnce(new Error("Promote refused")).mockResolvedValueOnce(undefined);
    const onQuarantineTrial = vi.fn().mockResolvedValue(undefined);
    const onRollbackLive = vi.fn().mockResolvedValue(undefined);

    const { rerender } = renderWithStrata(
      <TemplatePublishPanel
        template={{
          ...TEMPLATE,
          status: "live",
          live_version: 2,
          trial_version: 3,
          latest_version: 3,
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
            leak_flags: ["seed:1"],
            prior_live_version: 1,
            queue_reason: "live_refinement:B1",
          },
        }}
        revisions={REVISIONS}
        report={PASS_REPORT}
        onPublish={() => undefined}
        onStartTrial={onStartTrial}
        onPromoteTrial={onPromoteTrial}
        onQuarantineTrial={onQuarantineTrial}
        onRollbackLive={onRollbackLive}
      />,
    );

    expectOneFilledButton();
    expect(screen.getByText("Trial v3")).toBeInTheDocument();
    expect(screen.getByText("Verified clean")).toBeInTheDocument();
    expect(screen.getByText("T2 ramp")).toBeInTheDocument();
    expect(screen.getByText("Canary v3 (serving live v2)")).toBeInTheDocument();
    expect(screen.getByText("T1 calibration: 3 pass / 0 miss")).toBeInTheDocument();
    expect(screen.getByText("T2 ramp: 5 / 6 right")).toBeInTheDocument();
    expect(screen.getByText("Leak flags: 1")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Promote trial v3" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Promote refused");
    await user.click(screen.getByRole("button", { name: "Promote trial v3" }));
    expect(onPromoteTrial).toHaveBeenCalledTimes(2);

    await user.click(screen.getByRole("button", { name: "Quarantine trial" }));
    expect(onQuarantineTrial).toHaveBeenCalledWith("manual_quarantine", "Initial draft note");

    await user.click(screen.getByRole("button", { name: "Rollback to v1" }));
    expect(onRollbackLive).toHaveBeenCalledWith(1, "Initial draft note");

    // Unpublished template in trial exposes Start trial when inspecting another revision, plus quarantined banner.
    rerender(
      <TemplatePublishPanel
        template={{
          ...TEMPLATE,
          status: "trial",
          live_version: null,
          trial_version: 2,
          latest_version: 3,
          trial_meta: { stage: "calibration", t1_pass: 1, t1_miss: 0 },
        }}
        revisions={REVISIONS}
        selectedVersion={3}
        onStartTrial={onStartTrial}
        onPublish={() => undefined}
      />,
    );
    expect(screen.getByText("T1 calibration")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Start trial v3" }));
    expect(onStartTrial).toHaveBeenCalledWith(3, "Initial draft note");

    rerender(
      <TemplatePublishPanel
        template={{
          ...TEMPLATE,
          status: "draft",
          live_version: null,
          trial_version: null,
          trial_meta: { quarantine_reason: "mastered_misses", t1_pass: 0, t1_miss: 2 },
        }}
        revisions={REVISIONS}
      />,
    );
    expect(screen.getByText("Quarantined")).toBeInTheDocument();
    expect(screen.getByText("Last trial pulled back: mastered_misses")).toBeInTheDocument();
  });
});
