// `strata_python.exercises.Verdict` says `correct: false` for answers it has not judged wrong: an open question
// ("answered"), one kept for a person ("review"), a mark the judge could not reach ("unsure") and a game nobody can lose
// ("unscored"). Showing any of them as wrong tells a child they were mistaken when nobody has decided that.

const UNJUDGED: ReadonlySet<string> = new Set(["answered", "review", "unsure", "unscored"]);

/** Whether a verdict is neither right nor wrong: show it neutrally. */
export function isUnjudged(verdict: { correct: boolean; reason?: string | null } | null | undefined): boolean {
  return !!verdict && !verdict.correct && UNJUDGED.has(verdict.reason ?? "");
}

/** Whether a verdict ends the question: right, or not to be judged. A wrong one does not: the board stays open so the
 * answer can be changed and checked again, and the app sets `disabled` once there are no more tries. Boards that locked
 * on any verdict left a learner with nothing to press after a miss (Flashtap's owner, 2027-01-01). */
export function isFinal(verdict: { correct: boolean; reason?: string | null } | null | undefined): boolean {
  return !!verdict && (verdict.correct || isUnjudged(verdict));
}

/** What to say about an unjudged answer when the server sends no sentence of its own. */
export function unjudgedMessage(reason: string | null | undefined): string {
  // Nothing here says the answer was kept or that anyone will read it: only the app knows, and says so in `feedback`.
  if (reason === "review") return "Thank you. This one is not marked yet.";
  if (reason === "unsure") return "Not sure about that one.";
  if (reason === "unscored") return "Finished. This one is not marked.";
  return "Thank you.";
}

/** The one sentence a board says for a verdict: the server's own, else right, neutral or not yet. */
export function verdictSentence(verdict: {
  correct: boolean;
  reason?: string | null;
  feedback?: string | null;
}): string {
  return (
    verdict.feedback ?? (verdict.correct ? "Right" : isUnjudged(verdict) ? unjudgedMessage(verdict.reason) : "Not yet")
  );
}
