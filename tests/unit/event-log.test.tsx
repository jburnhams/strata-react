import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { EventLog, createFormat, format, useExpanded, type EventLogEntry } from "../../src";

const ENTRIES: EventLogEntry[] = [
  {
    id: 1,
    seq: 1,
    kind: "llm_request",
    at: "2026-11-29T10:00:00Z",
    summary: "claude-haiku-5-5-api",
    status: "queued",
    tone: "info",
    payload: { turn: 1, tokens_in: 120 },
  },
  {
    id: 2,
    seq: 2,
    kind: "tool_result",
    at: "2026-11-29T10:00:04Z",
    status: "ok",
    tone: "success",
    payload: "rendered preview",
    images: [
      {
        src: "data:image/png;base64,iVBORw0KGgo=",
        alt: "Artifact a1b2c3d4",
        href: "/api/artifacts/a1b2c3d4/raw",
      },
    ],
  },
];

describe("EventLog", () => {
  it("renders an ordered list with seq, kind, status, timestamp, inline payload, and images", () => {
    render(<EventLog label="Run events" entries={ENTRIES} />);
    const list = screen.getByRole("list", { name: "Run events" });
    expect(list.tagName).toBe("OL");
    expect(screen.getByText("#1")).toBeInTheDocument();
    expect(screen.getByText("llm_request")).toBeInTheDocument();
    expect(screen.getByText("claude-haiku-5-5-api")).toBeInTheDocument();
    expect(screen.getByText("queued")).toBeInTheDocument();
    expect(screen.getByText(/"tokens_in": 120/)).toBeInTheDocument();
    expect(screen.getByText("rendered preview")).toBeInTheDocument();
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/api/artifacts/a1b2c3d4/raw");
  });

  it("mounts payloads only while open when collapsible and defers serialization", async () => {
    const user = userEvent.setup();
    const toJSON = vi.fn(() => ({ turn: 1, tokens_in: 120 }));
    const entries: EventLogEntry[] = [{ ...ENTRIES[0]!, payload: { toJSON } }, ENTRIES[1]!];
    render(<EventLog label="Trace" entries={entries} collapsible />);
    expect(toJSON).not.toHaveBeenCalled();
    expect(screen.queryByText(/"tokens_in": 120/)).not.toBeInTheDocument();
    const buttons = screen.getAllByRole("button");
    expect(buttons[0]).toHaveAttribute("aria-expanded", "false");
    await user.click(buttons[0]!);
    expect(buttons[0]).toHaveAttribute("aria-expanded", "true");
    expect(toJSON).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/"tokens_in": 120/)).toBeInTheDocument();
  });

  it("coordinates open rows with useExpanded", async () => {
    const user = userEvent.setup();
    function Harness() {
      const expanded = useExpanded({ initial: ["1"], single: true });
      return <EventLog label="Trace" entries={ENTRIES} collapsible expanded={expanded} />;
    }
    render(<Harness />);
    expect(screen.getByText(/"tokens_in": 120/)).toBeInTheDocument();
    expect(screen.queryByText("rendered preview")).not.toBeInTheDocument();
    await user.click(screen.getAllByRole("button")[1]!);
    expect(screen.queryByText(/"tokens_in": 120/)).not.toBeInTheDocument();
    expect(screen.getByText("rendered preview")).toBeInTheDocument();
  });

  it("renders empty state when there are no entries", () => {
    render(<EventLog entries={[]} empty={<p>No events recorded.</p>} />);
    expect(screen.getByText("No events recorded.")).toBeInTheDocument();
  });

  it("plays audio attached to an event with a named player per clip", () => {
    render(
      <EventLog
        entries={[
          {
            id: 1,
            kind: "tool_result",
            audio: [
              { src: "/clips/a.wav", label: "Heard: knock" },
              { src: "/clips/b.wav", label: "Heard: voice" },
            ],
          },
        ]}
      />,
    );
    expect(screen.getByLabelText("Heard: knock, audio")).toHaveAttribute("src", "/clips/a.wav");
    expect(screen.getByLabelText("Heard: voice, audio")).toHaveAttribute("src", "/clips/b.wav");
  });
});

describe("format.currency", () => {
  it("formats USD and GBP with narrow symbols and optional fixed decimals", () => {
    expect(format.currency(0.0042, { decimals: 4 })).toBe("$0.0042");
    expect(format.currency(12.5, { currency: "GBP" })).toBe("£12.50");
    const us = createFormat("en-US");
    expect(us.currency(1234.5)).toBe("$1,234.50");
  });

  it("prints the missing placeholder for null, undefined, or non-finite values", () => {
    expect(format.currency(null)).toBe("–");
    expect(format.currency(undefined)).toBe("–");
    expect(format.currency(Number.NaN)).toBe("–");
    expect(format.currency(Number.POSITIVE_INFINITY)).toBe("–");
  });
});
