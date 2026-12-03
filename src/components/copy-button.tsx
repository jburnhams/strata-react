import * as React from "react";
import { cn } from "../lib/utils";
import { AsyncButton, useAsyncAction, type AsyncLabels } from "./async-button";
import type { ButtonProps } from "./button";

// Copy text to the clipboard (issue #464, from strata-voice's Write screen: a model's text the person copies out).
// An app had hand-built it from `AsyncButton` and `navigator.clipboard.writeText`; the parts that were easy to get
// wrong now live here once:
// - It is `AsyncButton` through `useAsyncAction`, so "Copy text" becomes "Copying…" becomes "Copied" in place, the
//   button keeps the width of its longest label, and the outcome is announced politely. The labels can be changed
//   (`labels`), the verb staying the same through the three.
// - The clipboard can be refused (an insecure context has no `navigator.clipboard`; the browser can deny the
//   permission). The sentence says which, and what to do ("Select the text and copy it yourself"), and is shown
//   beside the button as well as announced, because a failed copy the person does not see is a lie by omission.
// - `text` may be a function, so a long or costly string (an export) is built when the button is pressed, not on
//   every render; it may also be async.
// - Not a React Aria part: nothing in `react-aria` copies to the clipboard (its `useClipboard` reads and pastes
//   in a drag-and-drop scope); the press, focus and keyboard behaviour come from `Button`.

/** Props of `CopyButton`. */
export type CopyButtonProps = Omit<ButtonProps, "children" | "onClick" | "onPress"> & {
  /** What to copy, or a function that makes it when the button is pressed (it may be async). */
  text: string | (() => string | Promise<string>);
  /** The three labels, the same verb through them; "Copy text", "Copying…" and "Copied" by default. */
  labels?: Partial<AsyncLabels>;
  /** Called once the text is on the clipboard. */
  onCopied?: (text: string) => void;
  /** How long "Copied" shows before the label returns; 2000 ms by default. */
  settleMs?: number;
};

const DEFAULT_LABELS: AsyncLabels = { idle: "Copy text", pending: "Copying…", done: "Copied" };

/** Why a copy failed, in words that say what to do next. */
export function describeCopyError(error: unknown): string {
  if (error instanceof DOMException && error.name === "NotAllowedError")
    return "The browser would not let this page copy. Select the text and copy it yourself.";
  if (error instanceof Error && error.name === "ClipboardUnavailable")
    return "This page cannot reach the clipboard here (it needs a secure connection). Select the text and copy it yourself.";
  return "The text could not be copied. Select it and copy it yourself.";
}

async function writeToClipboard(text: string) {
  if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
    const unavailable = new Error("No clipboard");
    unavailable.name = "ClipboardUnavailable";
    throw unavailable;
  }
  await navigator.clipboard.writeText(text);
}

/** A button that copies text to the clipboard: "Copy text", "Copying…", "Copied", and a sentence beside it when the clipboard refuses. */
export function CopyButton({
  text,
  labels,
  onCopied,
  settleMs,
  className,
  variant = "outline",
  ...props
}: CopyButtonProps) {
  const messageId = React.useId();
  const { phase, run, error } = useAsyncAction(
    async () => {
      const value = typeof text === "function" ? await text() : text;
      await writeToClipboard(value);
      onCopied?.(value);
    },
    { settleMs, describeError: describeCopyError },
  );
  return (
    <span className={cn("inline-flex flex-wrap items-center gap-2", className)}>
      <AsyncButton
        {...props}
        variant={variant}
        phase={phase}
        labels={{ ...DEFAULT_LABELS, ...labels, error: labels?.error ?? "Try again" }}
        error={error}
        aria-describedby={phase === "error" ? messageId : undefined}
        onPress={() => void run()}
      />
      {phase === "error" && error && (
        <span id={messageId} className="type-caption text-danger">
          {error}
        </span>
      )}
    </span>
  );
}
