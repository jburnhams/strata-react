import type { Meta, StoryObj } from "@storybook/react-vite";
import { TemplateTrialQueue, type TemplateTrialEntry, type TemplateTrialQueueItem } from "../src";

// Overview of WIP-capped active canary trials and easiest-first queued revisions.

const ACTIVE: TemplateTrialEntry[] = [
  {
    id: "matching",
    title: "Matching",
    band: "B0",
    status: "live",
    live_version: 1,
    trial_version: 2,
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
      prior_live_version: 1,
    },
  },
  {
    id: "number_pyramid",
    title: "Number pyramid",
    band: "B2",
    status: "trial",
    live_version: null,
    trial_version: 1,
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
    },
  },
  {
    id: "set_quarters",
    title: "Set the clock: quarters",
    band: "B3",
    status: "live",
    live_version: 2,
    trial_version: 3,
    review_provenance: "reviewed_with_findings",
    trial_meta: {
      stage: "ramp",
      t1_pass: 4,
      t1_miss: 1,
      t2_seen: 3,
      t2_right: 2,
      left_count: 1,
      sad_count: 0,
      runtime_errors: 0,
      leak_flags: 0,
      prior_live_version: 1,
    },
  },
];

const QUEUED: TemplateTrialQueueItem[] = [
  {
    id: "clock_read",
    title: "Clock read",
    version: 3,
    band: "B1",
    is_live_refinement: true,
    queue_reason: "live_refinement:B1",
  },
  {
    id: "roman_numerals",
    title: "Roman numerals",
    version: 1,
    band: "B5",
    is_live_refinement: false,
    queue_reason: "ahead_of_band:B5",
  },
];

const noop = () => undefined;

const meta = { title: "Data/TemplateTrialQueue", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Active trials with one open slot, safety badges, rollback action, and ordered queue below. */
export const ActiveAndQueued: Story = {
  render: () => (
    <TemplateTrialQueue
      active={ACTIVE}
      queued={QUEUED}
      maxActive={4}
      maxPerBand={2}
      onPromote={noop}
      onQuarantine={noop}
      onRollback={noop}
    />
  ),
};

/** Empty queue showing zero active trials and all four slots open. */
export const Empty: Story = {
  render: () => <TemplateTrialQueue active={[]} queued={[]} maxActive={4} maxPerBand={2} />,
};
