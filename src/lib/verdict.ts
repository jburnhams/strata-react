// `strata_python.exercises.Verdict` says `correct: false` for answers it has not judged wrong: an open question
// ("answered"), one kept for a person ("review"), a mark the judge could not reach ("unsure") and a game nobody can lose
// ("unscored"). Showing any of them as wrong tells a child they were mistaken when nobody has decided that.

const UNJUDGED: ReadonlySet<string> = new Set(["answered", "review", "unsure", "unscored"]);

/** Whether a verdict is neither right nor wrong: show it neutrally. */
export function isUnjudged(verdict: { correct: boolean; reason?: string | null } | null | undefined): boolean {
  return !!verdict && !verdict.correct && UNJUDGED.has(verdict.reason ?? "");
}

/** What to say about an unjudged answer when the server sends no sentence of its own. */
export function unjudgedMessage(reason: string | null | undefined): string {
  if (reason === "review") return "Saved for someone to look at.";
  if (reason === "unsure") return "Not sure about that one. Someone will look at it.";
  if (reason === "unscored") return "Finished. This one is not marked.";
  return "Your answer is saved.";
}
