import type { Meta, StoryObj } from "@storybook/react-vite";
import { VerificationReportView, type VerificationReport } from "../src";

// Renders `strata_python.templates.VerificationReport` JSON across pass, warnings-only, failure, and empty-filtered states.

const BASE_SNAPSHOTS = {
  curriculum_bundle: "36e9dcc4d820b077a4b92c",
  etch_manifest: "a1b2c3d4e5f607089910ab",
  "wordlist:picture-words": "e8321eb0a86808af112233",
};

const PASSED_REPORT: VerificationReport = {
  ok: true,
  mode: "publish",
  template_id: "number_pyramid",
  content_hash: "9f2a4c6e8b0d1f3a5c7e9b1d3f5a7c9e1b3d5f7a9c1e3b5d7f9a1c3e5b7d9f1a",
  snapshots: BASE_SNAPSHOTS,
  duration_ms: 412,
  steps: [
    {
      step: 0,
      seeds_run: 1000,
      distinct_answers: 64,
      expected_cardinality: null,
      most_common_share: 0.042,
      slot_max_share: null,
      trap_hits: { sum_mismatch: 1000, given_changed: 1000 },
    },
    {
      step: 1,
      seeds_run: 1000,
      distinct_answers: 148,
      expected_cardinality: null,
      most_common_share: 0.021,
      slot_max_share: null,
      trap_hits: { sum_mismatch: 1000, given_changed: 840 },
    },
  ],
  issues: [],
};

const WARNINGS_REPORT: VerificationReport = {
  ok: true,
  mode: "draft",
  template_id: "matching",
  content_hash: "4b7c2d9e1f0a3b5c6d8e9f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c",
  snapshots: BASE_SNAPSHOTS,
  duration_ms: 285,
  steps: [
    {
      step: 0,
      seeds_run: 200,
      distinct_answers: 18,
      expected_cardinality: 18,
      most_common_share: 0.085,
      slot_max_share: 0.54,
      trap_hits: {},
    },
  ],
  issues: [
    {
      code: "DIST_SLOT_BIAS",
      severity: "warning",
      stage: "distribution",
      path: "/steps/0",
      step: 0,
      seed: null,
      message: "Correct answer landed in slot 1 on 54% of sampled seeds (threshold 48%).",
      hint: "Shuffle options deterministically using the round RNG after placing distractors.",
    },
    {
      code: "ASSETS_CLIP_MISSING",
      severity: "warning",
      stage: "assets",
      path: "/wording/prompt",
      step: null,
      seed: null,
      message: "Voice clip missing for one draft line; allowed while mode is draft.",
      hint: "Run the voice build before publishing this revision.",
    },
  ],
};

const FAILED_REPORT: VerificationReport = {
  ok: false,
  mode: "draft",
  template_id: "matching",
  content_hash: "9f2a4c6e8b0d1f3a5c7e9b1d3f5a7c9e",
  snapshots: BASE_SNAPSHOTS,
  duration_ms: 194,
  steps: [
    {
      step: 0,
      seeds_run: 200,
      distinct_answers: 12,
      expected_cardinality: 18,
      most_common_share: 0.14,
      slot_max_share: 0.63,
      trap_hits: { confusable: 0 },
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
      hint: "Use one of: {a}, {answer_label}, {answer_word}, {colour}, {label}, {picture}, {word}.",
    },
    {
      code: "SWEEP_ANSWER_LEAK",
      severity: "error",
      stage: "sweep",
      path: "/steps/0/aids/hide_cue",
      step: 0,
      seed: 42,
      message: "Prompt revealed the target word while hide_cue was enabled.",
      hint: "Strip target text from wording.prompt or use heard-only phrasing when hide_cue is true.",
    },
    {
      code: "DIST_TRAP_NEVER_FIRES",
      severity: "warning",
      stage: "distribution",
      path: "/steps/0/traps/0",
      step: 0,
      seed: null,
      message: "Declared trap 'confusable' fired 0 times across 200 seeds.",
      hint: "Check distractor weights and ensure eligible confusable entries exist in the input pool.",
    },
  ],
};

const meta = { title: "Data/VerificationReportView", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Clean publish-mode pass with step statistics, trap hits, snapshots, and zero issues. */
export const Passed: Story = {
  render: () => <VerificationReportView report={PASSED_REPORT} />,
};

/** Passing draft report carrying non-blocking distribution and asset warnings with hints. */
export const WarningsOnly: Story = {
  render: () => <VerificationReportView report={WARNINGS_REPORT} />,
};

/** Failing report mixing generator, sweep (with step and seed), and distribution issues. */
export const FailedWithErrors: Story = {
  render: () => <VerificationReportView report={FAILED_REPORT} />,
};

/** Filtered empty state when the selected severity matches no findings. */
export const FilteredEmpty: Story = {
  render: () => <VerificationReportView report={WARNINGS_REPORT} defaultSeverity="error" />,
};
