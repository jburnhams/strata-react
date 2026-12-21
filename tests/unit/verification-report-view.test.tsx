import { describe, expect, it, vi } from "vite-plus/test";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithStrata } from "../../src/testing";
import { VerificationReportView, type VerificationReport } from "../../src";

const FULL_REPORT: VerificationReport = {
  ok: false,
  mode: "draft",
  template_id: "matching",
  content_hash: "9f2a4c6e8b0d1f3a5c7e9b1d3f5a7c9e",
  snapshots: {
    curriculum_bundle: "36e9dcc4d820b077",
    etch_manifest: "a1b2c3d4e5f60708",
  },
  duration_ms: 412,
  steps: [
    {
      step: 0,
      seeds_run: 200,
      distinct_answers: 18,
      expected_cardinality: 18,
      most_common_share: 0.085,
      slot_max_share: 0.54,
      trap_hits: { confusable: 14 },
    },
    {
      step: 1,
      seeds_run: 200,
      distinct_answers: 12,
      expected_cardinality: null,
      most_common_share: 0.002,
      slot_max_share: null,
      trap_hits: {},
    },
  ],
  issues: [
    {
      code: "WORDING_UNKNOWN_PLACEHOLDER",
      severity: "error",
      stage: "generator",
      path: "/wording/prompt",
      step: null,
      seed: null,
      message: "Placeholder '{animal}' is not declared by generator 'flashtap.pool_pick'.",
      hint: "Use one of: {word}, {label}.",
    },
    {
      code: "SWEEP_ANSWER_LEAK",
      severity: "error",
      stage: "sweep",
      path: "/steps/0/aids/hide_cue",
      step: 0,
      seed: 42,
      message: "Prompt revealed the target word while hide_cue was enabled.",
      hint: "Remove the target word from prompt.",
    },
    {
      code: "DIST_SLOT_BIAS",
      severity: "warning",
      stage: "distribution",
      path: "/steps/0",
      step: 0,
      seed: null,
      message: "Correct answer landed in slot 1 too often.",
    },
  ],
};

describe("VerificationReportView", () => {
  it("renders summary metadata, step statistics, snapshots, and all issue details", () => {
    renderWithStrata(<VerificationReportView report={FULL_REPORT} />);

    expect(screen.getByRole("heading", { name: "Verification report" })).toBeInTheDocument();
    expect(screen.getByText("Failed")).toBeInTheDocument();
    expect(screen.getByText("Draft mode")).toBeInTheDocument();
    expect(screen.getByText("matching")).toBeInTheDocument();
    expect(screen.getByText("9f2a4c6e8b0d")).toBeInTheDocument();
    expect(screen.getByText("curriculum_bundle")).toBeInTheDocument();
    expect(screen.getByText("36e9dcc4d820")).toBeInTheDocument();
    expect(screen.getByText(/412\sms/)).toBeInTheDocument();

    const table = screen.getByRole("grid", { name: "Verification step statistics" });
    expect(within(table).getByText("confusable: 14")).toBeInTheDocument();
    expect(within(table).getByText("<1%")).toBeInTheDocument();
    expect(within(table).getByText("54%")).toBeInTheDocument();

    expect(screen.getByText("WORDING_UNKNOWN_PLACEHOLDER")).toBeInTheDocument();
    expect(screen.getByText("/wording/prompt")).toBeInTheDocument();
    expect(screen.getByText(/Use one of: \{word\}, \{label\}\./)).toBeInTheDocument();
    expect(screen.getByText("SWEEP_ANSWER_LEAK")).toBeInTheDocument();
    expect(screen.getByText(/Seed\s42/)).toBeInTheDocument();
    expect(screen.getAllByText(/Step\s1/)).toHaveLength(2);
    expect(screen.getByText("DIST_SLOT_BIAS")).toBeInTheDocument();
  });

  it("filters issues by severity and stage and clears filters from the empty state", async () => {
    const user = userEvent.setup();
    renderWithStrata(<VerificationReportView report={FULL_REPORT} />);

    await user.click(screen.getByRole("radio", { name: "Warnings (1)" }));
    expect(screen.getByText("DIST_SLOT_BIAS")).toBeInTheDocument();
    expect(screen.queryByText("WORDING_UNKNOWN_PLACEHOLDER")).not.toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText("Stage"), "sweep");
    expect(screen.getByText("No matching issues")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(screen.getByText("WORDING_UNKNOWN_PLACEHOLDER")).toBeInTheDocument();
    expect(screen.getByText("SWEEP_ANSWER_LEAK")).toBeInTheDocument();
    expect(screen.getByText("DIST_SLOT_BIAS")).toBeInTheDocument();
  });

  it("renders passed and warnings-only summary states cleanly", () => {
    const { rerender } = renderWithStrata(
      <VerificationReportView report={{ ok: true, mode: "publish", steps: [], issues: [] }} />,
    );
    expect(screen.getByText("Passed")).toBeInTheDocument();
    expect(screen.getByText("Publish mode")).toBeInTheDocument();
    expect(screen.getByText("No issues found")).toBeInTheDocument();

    rerender(
      <VerificationReportView
        report={{
          ok: true,
          mode: "draft",
          duration_ms: Number.NaN,
          issues: [
            {
              code: "ASSETS_CLIP_MISSING",
              severity: "warning",
              stage: "assets",
              path: "/wording/say",
              message: "Voice clip missing.",
            },
          ],
        }}
      />,
    );
    expect(screen.getByText("Passed with warnings")).toBeInTheDocument();
    expect(screen.getByText("ASSETS_CLIP_MISSING")).toBeInTheDocument();

    rerender(<VerificationReportView report={{ ok: false, mode: "publish", issues: [] }} />);
    expect(screen.getByText("Failed")).toBeInTheDocument();
    expect(screen.getByText("No issue details")).toBeInTheDocument();
    expect(screen.getByText("Verification failed, but no issue details were reported.")).toBeInTheDocument();
  });

  it("treats ok: true with an error issue as failed and supports copying content_hash", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    renderWithStrata(
      <VerificationReportView
        report={{
          ok: true,
          mode: "publish",
          content_hash: "short",
          issues: [
            {
              code: "SCHEMA_INVALID",
              severity: "error",
              stage: "schema",
              path: "/",
              message: "Invalid field.",
            },
          ],
        }}
      />,
    );
    expect(screen.getByText("Failed")).toBeInTheDocument();
    expect(screen.getByText("short")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Copy hash" }));
    expect(writeText).toHaveBeenCalledWith("short");
  });
});
