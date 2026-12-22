import { describe, expect, it, vi } from "vite-plus/test";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { filledButtons, renderWithStrata } from "../../src/testing";
import { TemplateTrialQueue, type TemplateTrialEntry, type TemplateTrialQueueItem } from "../../src";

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
      prior_live_version: 3,
    },
  },
  {
    id: "number_pyramid",
    title: "Number pyramid",
    band: "B2",
    status: "trial",
    live_version: null,
    trial_version: 1,
    review_provenance: "reviewed_with_findings",
    trial_meta: {
      stage: "calibration",
      t1_pass: 1,
      t1_miss: 1,
      t2_seen: 0,
      t2_right: 0,
      left_count: 1,
      sad_count: 1,
      runtime_errors: 0,
      leak_flags: 0,
    },
  },
  {
    id: "fraction_shading",
    title: "Fraction shading",
    band: null,
    status: "trial",
    live_version: null,
    trial_version: 2,
    trial_meta: {
      stage: "ramp",
      t1_pass: 3,
      t1_miss: 0,
      t2_seen: 2,
      t2_right: 2,
      runtime_errors: 1,
      leak_flags: ["seed:4"],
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

describe("TemplateTrialQueue", () => {
  it("shows WIP capacity, active trials, safety tripwires, queued order, and zero filled buttons", async () => {
    const user = userEvent.setup();
    const onPromote = vi.fn().mockRejectedValueOnce(new Error("Verification failed")).mockResolvedValueOnce(undefined);
    const onQuarantine = vi.fn().mockResolvedValue(undefined);
    const onRollback = vi.fn().mockResolvedValue(undefined);

    renderWithStrata(
      <TemplateTrialQueue
        active={ACTIVE}
        queued={QUEUED}
        maxActive={4}
        maxPerBand={2}
        renderLink={(id, label) => <a href={`/kinds/${id}`}>{label}</a>}
        onPromote={onPromote}
        onQuarantine={onQuarantine}
        onRollback={onRollback}
      />,
    );

    expect(filledButtons()).toHaveLength(0);
    expect(screen.getByText("3 / 4")).toBeInTheDocument();
    expect(screen.getByText("Open slots")).toBeInTheDocument();
    expect(screen.getByText("Clean")).toBeInTheDocument();
    expect(screen.getByText("1 left, 1 sad")).toBeInTheDocument();
    expect(screen.getByText("1 err, 1 leak")).toBeInTheDocument();
    expect(screen.getByText("Verified clean")).toBeInTheDocument();
    expect(screen.getByText("Reviewed with findings")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Matching" })).toHaveAttribute("href", "/kinds/matching");

    const activeTable = screen.getByRole("grid", { name: "Active canary trials" });
    expect(
      within(activeTable).getByText((_, el) => el?.tagName === "SPAN" && el.textContent === "v1 to v2"),
    ).toBeInTheDocument();
    expect(within(activeTable).getAllByText("T1 3/3")).toHaveLength(2);
    expect(within(activeTable).getByText("T2 5/6")).toBeInTheDocument();

    const queuedTable = screen.getByRole("grid", { name: "Queued canary trials" });
    expect(within(queuedTable).getByText("#1")).toBeInTheDocument();
    expect(within(queuedTable).getByText("#2")).toBeInTheDocument();
    expect(within(queuedTable).getByText("Live refinement")).toBeInTheDocument();
    expect(within(queuedTable).getByText("Unpublished")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Promote Matching v2" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Verification failed");
    await user.click(screen.getByRole("button", { name: "Promote Matching v2" }));
    expect(onPromote).toHaveBeenCalledTimes(2);

    await user.click(screen.getByRole("button", { name: "Quarantine Number pyramid v1" }));
    expect(onQuarantine).toHaveBeenCalledWith(ACTIVE[1]);

    await user.click(screen.getByRole("button", { name: "Rollback Matching to v3" }));
    expect(onRollback).toHaveBeenCalledWith(ACTIVE[0]);
  });

  it("renders empty states and supports maxPerBand={null} and omitted queue", () => {
    renderWithStrata(<TemplateTrialQueue active={[]} queued={[]} maxActive={4} maxPerBand={null} />);
    expect(screen.getByText("No active trials")).toBeInTheDocument();
    expect(screen.getByText("Trial queue is empty")).toBeInTheDocument();
    expect(screen.getByText("None")).toBeInTheDocument();
    expect(screen.getByText("0 / 4")).toBeInTheDocument();
  });
});
