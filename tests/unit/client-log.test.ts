import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { fetchJson, logClientEvent, reportError, startClientLog, type ClientBatch } from "../../src";

let sent: ClientBatch[] = [];
let answer: (url: string) => Promise<Response>;
let stop = () => {};

beforeEach(() => {
  vi.useFakeTimers();
  window.localStorage.clear();
  sent = [];
  answer = async () => new Response("{}", { status: 200 });
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => {
    if (url !== "/_events") return answer(url);
    sent.push(JSON.parse(init?.body as string) as ClientBatch);
    return Promise.resolve(new Response(null, { status: 204 }));
  });
});
afterEach(async () => {
  stop();
  await vi.advanceTimersByTimeAsync(0);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const start = () => {
  stop = startClientLog({ app: "test" });
};
/** Starts, and lets the start's own event go, so a test sees only its own. */
const begin = async () => {
  start();
  await vi.advanceTimersByTimeAsync(5000);
  sent = [];
};

describe("client log", () => {
  it("sends nothing until started", async () => {
    logClientEvent("error", "boom");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(sent).toEqual([]);
  });

  it("says it has started, once per start, naming the version", async () => {
    stop = startClientLog({ app: "test", version: "1.2" });
    await vi.advanceTimersByTimeAsync(5000);
    expect(sent[0].events).toMatchObject([
      { kind: "event", message: "start", count: 1, fingerprint: "event|start|1.2" },
    ]);
  });

  it("holds an app's events for the next send, a few kinds at a time, apart from warnings", async () => {
    const quiet = vi.spyOn(console, "warn").mockImplementation(() => {});
    await begin();
    for (let batch = 0; batch < 5; batch += 1) {
      for (let i = 0; i < 6; i += 1) logClientEvent("event", `step ${"z".repeat(batch * 6 + i)}`);
      await vi.advanceTimersByTimeAsync(4000);
      expect(sent).toHaveLength(batch);
      await vi.advanceTimersByTimeAsync(26_000);
      expect(sent[batch].events.length).toBeLessThanOrEqual(5);
    }
    console.warn("still heard");
    await vi.advanceTimersByTimeAsync(30_000);
    expect(sent.at(-1)?.events).toMatchObject([{ kind: "warning" }]);
    stop();
    quiet.mockRestore();
  });

  it("keeps the start when stopped while an older batch is still going", async () => {
    window.localStorage.setItem("strata:client-log", JSON.stringify([{ id: "old", events: [], dropped: 0 }]));
    vi.stubGlobal("fetch", () => new Promise(() => {}));
    start();
    stop();
    expect(window.localStorage.getItem("strata:client-log")).toContain("event|start|");
  });

  it("groups repeats and takes ids out", async () => {
    await begin();
    logClientEvent("error", "no learner 0123456789abcdef0123 at /a?q=secret");
    logClientEvent("error", "no learner fedcba98765432100000 at /a?q=other");
    await vi.advanceTimersByTimeAsync(5000);
    expect(sent).toHaveLength(1);
    expect(sent[0].events).toMatchObject([{ message: "no learner :id at /a", count: 2 }]);
  });

  it("logs a request that hangs, then that it was slow, with what went before", async () => {
    await begin();
    let land = () => {};
    answer = () => new Promise((resolve) => (land = () => resolve(new Response("{}"))));
    const request = fetchJson("/api/attempts", { json: {} });
    await vi.advanceTimersByTimeAsync(15_000);
    expect(sent[0].events).toMatchObject([{ kind: "stalled", message: "POST /api/attempts" }]);
    land();
    await request;
    await vi.advanceTimersByTimeAsync(30_000);
    expect(sent[1].events).toMatchObject([{ kind: "slow", sample: { trail: [{ status: 200, ms: 15_000 }] } }]);
  });

  it("logs a refusal, a lost connection and a reported error once each", async () => {
    await begin();
    answer = async () => new Response("{}", { status: 500 });
    await expect(fetchJson("/api/a")).rejects.toThrow();
    answer = async () => {
      throw new TypeError("Failed to fetch");
    };
    await expect(fetchJson("/api/b")).rejects.toThrow();
    const error = new Error("shown");
    reportError(error);
    reportError(error);
    await vi.advanceTimersByTimeAsync(5000);
    expect(sent[0].events.map((e) => [e.kind, e.count])).toEqual([
      ["http", 1],
      ["network", 1],
      ["reported", 1],
    ]);
  });

  it("keeps a batch with its id until the server takes it", async () => {
    let away = true;
    const tried: string[] = [];
    vi.stubGlobal("fetch", async (_url: string, init?: RequestInit) => {
      tried.push((JSON.parse(init?.body as string) as ClientBatch).id);
      if (away) throw new TypeError("offline");
      return new Response(null, { status: 204 });
    });
    start();
    logClientEvent("error", "boom");
    await vi.advanceTimersByTimeAsync(5000);
    away = false;
    await vi.advanceTimersByTimeAsync(30_000);
    expect(tried).toHaveLength(2);
    expect(tried[1]).toBe(tried[0]);
    expect(window.localStorage.getItem("strata:client-log")).toBe("[]");
  });

  it("caps groups and waiting batches, counting what it leaves out, and survives what cannot be written", async () => {
    let away = true;
    vi.stubGlobal("fetch", async (_url: string, init?: RequestInit) => {
      if (away) throw new TypeError("offline");
      sent.push(JSON.parse(init?.body as string) as ClientBatch);
      return new Response(null, { status: 204 });
    });
    start();
    const loop: Record<string, unknown> = {};
    loop.self = loop;
    expect(() => reportError(loop)).not.toThrow();
    for (let i = 0; i < 52; i += 1) logClientEvent("error", `fault ${"x".repeat(i)}`);
    await vi.advanceTimersByTimeAsync(5000);
    for (let i = 0; i < 6; i += 1) {
      logClientEvent("error", "again");
      await vi.advanceTimersByTimeAsync(30_000);
    }
    away = false;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(sent.length).toBeGreaterThanOrEqual(5);
    expect(sent.reduce((n, b) => n + b.dropped, 0)).toBeGreaterThan(3);
  });

  it("sends warnings with the next batch, and only a few", async () => {
    const quiet = vi.spyOn(console, "warn").mockImplementation(() => {});
    await begin();
    for (let i = 0; i < 8; i += 1) console.warn(`deprecated ${"y".repeat(i)}`, { name: "private" });
    await vi.advanceTimersByTimeAsync(5000);
    expect(sent).toEqual([]);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(sent[0].events).toHaveLength(5);
    expect(sent[0].dropped).toBe(3);
    expect(JSON.stringify(sent[0])).not.toContain("private");
    expect(quiet).toHaveBeenCalledTimes(8);
    stop();
    quiet.mockRestore();
  });

  it("watches an app's own fetch, and stops sending where there is no collector", async () => {
    let posts = 0;
    vi.stubGlobal("fetch", async (url: string) => {
      if (url === "/_events") posts += 1;
      return new Response(null, { status: url === "/_events" ? 405 : 503 });
    });
    start();
    await fetch("/api/sessions/sheet-k3j9x0q2m5ab", { method: "PUT" });
    await vi.advanceTimersByTimeAsync(5000);
    expect(window.localStorage.getItem("strata:client-log")).toContain("PUT /api/sessions/sheet-:id #");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(posts).toBe(1);
  });

  it("replaces an earlier start, watches a Request, skips blobs and puts fetch back", async () => {
    const seen: string[] = [];
    const bodies: string[] = [];
    const plain = vi.fn(async (input: unknown, init?: RequestInit) => {
      if (String(input) === "/_events") bodies.push(init?.body as string);
      seen.push(input instanceof Request ? input.url : String(input));
      return new Response(null, { status: String(input).includes("_events") ? 204 : 500 });
    });
    vi.stubGlobal("fetch", plain);
    start();
    start();
    await fetch(new Request("http://localhost/api/thing", { method: "DELETE" }));
    await fetch("blob:nothing");
    await vi.advanceTimersByTimeAsync(5000);
    expect(seen).toContain("/_events");
    const all = bodies.join();
    expect(all).toContain("DELETE /api/thing #");
    expect(all).not.toContain("POST /_events");
    expect(all).not.toContain("blob");
    stop();
    expect(window.fetch).toBe(plain);
  });
});
