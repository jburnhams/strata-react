import * as React from "react";
import { cn } from "../lib/utils";

// The top of every Operate screen: a noun title at 24px (never "Welcome back"), its scope, the
// screen's main action, and the finding. The finding is the one fact in today's data that most
// needs attention; it sits where it is read first, beside the action it drives. A screen whose finding comes and goes
// while someone works (a round of play: "That's right." and Next once it is answered) passes it `hidden` until then:
// it is drawn invisible and inert, holding its room, so what is under it does not jump down when it appears
// (Flashtap's owner, 2026-11-28: "the board should stay constant, just pieces move").

/** The top of an Operate screen: a noun title, its scope, the main action, and the finding (the one fact in today's data that most needs attention). */
export function PageHeader({
  title,
  scope,
  actions,
  finding,
  as: Heading = "h1",
}: {
  /** A string, or text with a part marked (`<mark>`), as where a question is about some letters of a word. */
  title: React.ReactNode;
  /** The title's element: h1 on a screen, h2 where the header is shown inside another page. */
  as?: "h1" | "h2";
  /** What the screen covers: a date, a range, a filter. */
  scope?: React.ReactNode;
  actions?: React.ReactNode;
  /** The finding and its action. `hidden`: not shown yet, but its room is held (invisible, inert, hidden from readers). */
  finding?: { text: React.ReactNode; action?: React.ReactNode; hidden?: boolean };
}) {
  return (
    <header className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="grid min-w-0 gap-0.5">
          <Heading className="type-title text-balance">{title}</Heading>
          {scope && <p className="type-body-sm text-muted-foreground">{scope}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      {finding && (
        <div
          aria-hidden={finding.hidden || undefined}
          inert={finding.hidden || undefined}
          data-hidden={finding.hidden || undefined}
          className={cn(
            "flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-y border-border py-3",
            finding.hidden && "invisible",
          )}
        >
          <p className="max-w-prose min-w-0 type-body text-pretty">{finding.text}</p>
          {finding.action}
        </div>
      )}
    </header>
  );
}
