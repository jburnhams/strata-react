import { Alert, type AlertProps } from "./alert";

// A tool call that asked a person for input, and what became of the request. An unattended run never waits on a
// person (agent-design DEC-KEEL-ELICITATION): an unanswered request is cancelled, and the call may already have done
// part of its work, so the words say that instead of reporting a plain failure. Built on `Alert` (the tone, icon and
// region), extended with the three outcomes a request can have. `outcome` is required, so a notice cannot be drawn
// without saying what happened to the request. `inputs` is optional: a server that does not say which inputs it
// asked for still gets a true sentence ("asked for input").

/** What became of an input request: still open, answered, or cancelled because no one answered. */
export type InputRequestOutcome = "waiting" | "answered" | "cancelled";

export type InputRequestNoticeProps = {
  /** The tool the request came from, as the person knows it by name. */
  tool: string;
  /** The inputs the server asked for, by name ("confirm", "email"), when it says which. Omit when it does not. */
  inputs?: readonly string[];
  /** What became of the request. */
  outcome: InputRequestOutcome;
  className?: string;
};

const TONE: Record<InputRequestOutcome, Pick<AlertProps, "tone">["tone"]> = {
  waiting: "info",
  answered: "success",
  cancelled: "warning",
};

const TITLE: Record<InputRequestOutcome, string> = {
  waiting: "Waiting for an answer",
  answered: "Answered",
  cancelled: "Cancelled",
};

/** The inputs as a list a person reads: “a”, “a” and “b”, “a”, “b” and “c”. */
function listOf(inputs: readonly string[]): string {
  const quoted = inputs.map((name) => `“${name}”`);
  if (quoted.length === 1) return quoted[0] as string;
  return `${quoted.slice(0, -1).join(", ")} and ${quoted[quoted.length - 1]}`;
}

/** A tool's input request and its outcome: waiting, answered, or cancelled with the reason and what to check. */
export function InputRequestNotice({ tool, inputs, outcome, className }: InputRequestNoticeProps) {
  const named = inputs !== undefined && inputs.length > 0;
  const asked = named ? `asked for ${listOf(inputs)}` : "asked for input";
  const sentence =
    outcome === "waiting"
      ? `${tool} ${asked}. The call waits until someone answers.`
      : outcome === "answered"
        ? `${tool} got ${named ? listOf(inputs) : "its answers"} and ran again.`
        : `${tool} ${asked}, which no one answered, so the call was cancelled. It may have done part of its work, so check the result before running it again.`;
  return (
    <Alert tone={TONE[outcome]} title={TITLE[outcome]} className={className}>
      {sentence}
    </Alert>
  );
}
