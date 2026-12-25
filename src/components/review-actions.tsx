import * as React from "react";
import { cn } from "../lib/utils";
import { AsyncButton, useAsyncAction, type AsyncLabels } from "./async-button";

// The buttons that decide about one asset, from where it stands: the browser half of
// `strata_python.assets.store`, whose rules these are (a waiting asset is approved or rejected; an
// approved or rejected one goes back to waiting first; a superseded one can be brought back). Etch
// and strata-threedee each worked out which buttons to show, and what they say while they work.
//
// While a button works, and while it says it is done, the row stays as it was when it was pressed.
// The decision changes `status`, so the row would otherwise swap under the finger, and take the
// focus and the button's own news with it.

export type ReviewStatus = "candidate" | "approved" | "rejected" | "superseded";
export type ReviewAction = "approve" | "reject" | "reopen" | "prefer";

const labels: Record<ReviewAction | "restore", AsyncLabels> = {
  approve: { idle: "Approve", pending: "Approving…", done: "Approved" },
  reject: { idle: "Reject", pending: "Rejecting…", done: "Rejected" },
  reopen: { idle: "Put back to waiting", pending: "Putting back…", done: "Put back" },
  prefer: { idle: "Use for its name", pending: "Choosing…", done: "Chosen" },
  restore: { idle: "Bring this one back", pending: "Bringing back…", done: "Brought back" },
};

/** What a person can do about an asset, the likeliest first. */
export function reviewActions(status: ReviewStatus, preferred = false): ReviewAction[] {
  if (status === "candidate") return ["approve", "reject"];
  if (status === "rejected") return ["reopen"];
  if (status === "superseded") return ["approve"];
  return preferred ? ["reopen"] : ["prefer", "reopen"];
}

type Row = { status: ReviewStatus; actions: ReviewAction[] };

export type ReviewActionsProps = {
  status: ReviewStatus;
  /** Whether it is already the one its name is answered with. */
  preferred?: boolean;
  /** Names the group: "Decide about chair". */
  label: string;
  /** Carry it out, and update the asset the screen shows. What it throws is said under the buttons. */
  onDecide: (action: ReviewAction) => Promise<unknown>;
  /** No button is filled: for rows of them side by side, where a view has one filled button at most. */
  quiet?: boolean;
  className?: string;
};

/** Approve, reject, put back to waiting or prefer: the decisions open to one asset of a library, each an `AsyncButton`, one at a time. The app's `onDecide` makes the request. */
export function ReviewActions({ status, preferred, label, onDecide, quiet, className }: ReviewActionsProps) {
  const [pressed, setPressed] = React.useState<(Row & { action: ReviewAction }) | null>(null);
  const { phase, error, run } = useAsyncAction(onDecide);
  const row: Row = phase === "idle" || !pressed ? { status, actions: reviewActions(status, preferred) } : pressed;
  return (
    <div className={cn("grid gap-2", className)}>
      <div role="group" aria-label={label} className="flex flex-wrap gap-3">
        {row.actions.map((action, i) => {
          const mine = pressed?.action === action && phase !== "idle";
          return (
            <AsyncButton
              key={action}
              variant={!quiet && i === 0 && action !== "reopen" ? "default" : "outline"}
              phase={mine ? phase : "idle"}
              error={mine ? error : undefined}
              disabled={!mine && phase === "pending"}
              labels={labels[row.status === "superseded" ? "restore" : action]}
              onClick={() => {
                setPressed({ ...row, action });
                void run(action);
              }}
            />
          );
        })}
      </div>
      {phase === "error" && <p className="type-body-sm text-danger">{error} Nothing was changed.</p>}
    </div>
  );
}
