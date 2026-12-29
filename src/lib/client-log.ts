// What goes wrong in a browser, told to the server (Jonathan, 2026-12-29: Flashtap's Next sat on "1" for 18 s and
// only the login proxy's timestamps showed it). One endpoint takes every app's events, at the site's `/_events`, not
// under the app's base, so one collector and one table serve them all.
//
// - What: uncaught errors and rejections, errors an app already shows (`reportError`), and `fetch` requests (the
//   page's `fetch` is wrapped while this runs, so an app's own calls count as much as `fetchJson`'s) that
//   fail, take over `slowMs`, or are still out after `stalledMs` (a hang is otherwise seen only if it ends).
// - And what did not go wrong: each start, and whatever an app names with `logClientEvent("event", …)`, held as
//   warnings are.
// - Grouped here by fingerprint (kind, message with ids and numbers taken out, top stack frame; for an event,
//   the app's version), so a loop is one group with a count. Sent every 30 s, 5 s after an error, and as the page goes. A batch keeps its id until the
//   server takes it, so a repeat is counted once; unsent batches wait in localStorage.
// - `console.warn` too, held much harder: 5 groups a batch, 20 a page, no early send, and no stack.
// - Capped: 50 groups a batch, 5 batches kept, what is over is counted and said.
// - Never the body of a request, a query string, or an id: paths and messages are scrubbed.
// - Nothing happens until an app calls `startClientLog`, and it never throws into the app.

/** What a group of events is. */
export type ClientEventKind =
  | "event"
  | "warning"
  | "error"
  | "rejection"
  | "reported"
  | "http"
  | "network"
  | "slow"
  | "stalled";

/** A request made just before an event: what an app was doing. */
export type ClientTrail = { at: string; request: string; status?: number; ms: number };

/** Events that are the same thing, as one. `sample` is the first one's detail. */
export type ClientEventGroup = {
  fingerprint: string;
  kind: ClientEventKind;
  message: string;
  count: number;
  first: string;
  last: string;
  sample: { page: string; stack?: string; status?: number; ms?: number; trail: ClientTrail[] };
};

/** One send. `id` is the same when it is sent again. `sentAt` is the device's clock, to tell how far out it is. */
export type ClientBatch = {
  id: string;
  app: string;
  version?: string;
  agent: string;
  sentAt: string;
  dropped: number;
  events: ClientEventGroup[];
};

/** Options for `startClientLog`. */
export type ClientLogOptions = {
  /** The app's name, as the collector lists it. */
  app: string;
  version?: string;
  /** Where batches go. Default `/_events` at the site's root. */
  endpoint?: string;
  /** A request slower than this is logged. Default 3000. */
  slowMs?: number;
  /** A request still out after this is logged at once. Default 10000. */
  stalledMs?: number;
  /** How often batches are sent. Default 30000. */
  flushMs?: number;
};

const GROUPS = 50;
const BATCHES = 5;
// Warnings are far more common than faults and matter less, so a library that warns on every render stays small.
const WARNINGS = 5;
const WARNINGS_A_PAGE = 20;
const TRAIL = 10;
const SOON = 5000;
const SEND_AT_MOST = 15_000;
const KEY = "strata:client-log";

type Log = Required<Omit<ClientLogOptions, "version">> & {
  version?: string;
  groups: Map<string, ClientEventGroup>;
  trail: ClientTrail[];
  dropped: number;
  warned: Set<string>;
  soon?: ReturnType<typeof setTimeout>;
  sending: boolean;
  /** The site has no collector: nothing more is sent from this page. */
  away: boolean;
  fetch: typeof fetch;
};

let log: Log | null = null;
let stopLast: (() => void) | null = null;
let seen = new WeakSet<object>();

/** Takes ids, numbers and query strings out, so the same fault reads the same and no identifier leaves the device. */
export function scrub(text: string): string {
  return text
    .replace(/\?[^\s:)'"]*/g, "")
    .replace(
      /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|\b[0-9a-f]{12,}\b|\b(?=[a-z]*\d)[a-z0-9]{12,}\b/gi,
      ":id",
    )
    .replace(/\d+/g, "#")
    .slice(0, 500);
}

const pathOf = (url: string) => {
  try {
    return scrub(new URL(url, window.location.href).pathname);
  } catch {
    return scrub(url);
  }
};

const newId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");

/** What storage holds, or null where it cannot be read and the page's own copy is all there is. */
function read(): ClientBatch[] | null {
  try {
    const kept = JSON.parse(window.localStorage.getItem(KEY) ?? "[]") as unknown;
    return Array.isArray(kept) ? (kept as ClientBatch[]) : [];
  } catch {
    return null;
  }
}

let memory: ClientBatch[] = [];
function write(batches: ClientBatch[]): void {
  memory = batches;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(batches));
  } catch {
    // No storage: they wait in this page only.
  }
}
const queued = () => read() ?? memory;

/** Closes what has been gathered into a batch waiting to be sent. */
function seal(l: Log): void {
  if (!l.groups.size && !l.dropped) return;
  const batch: ClientBatch = {
    id: newId(),
    app: l.app,
    version: l.version,
    agent: navigator.userAgent,
    sentAt: new Date().toISOString(),
    dropped: l.dropped,
    events: [...l.groups.values()],
  };
  l.groups.clear();
  const all = [...queued(), batch];
  // What a batch over the cap held is counted, and said in the next one.
  l.dropped = all.slice(0, -BATCHES).reduce((n, b) => n + b.dropped + b.events.reduce((m, e) => m + e.count, 0), 0);
  write(all.slice(-BATCHES));
}

async function flush(): Promise<void> {
  const l = log;
  if (!l || l.sending || l.away) return;
  clearTimeout(l.soon);
  l.soon = undefined;
  seal(l);
  l.sending = true;
  try {
    for (const batch of queued()) {
      const res = await l.fetch.call(window, l.endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...batch, sentAt: new Date().toISOString() }),
        keepalive: true,
        signal: AbortSignal.timeout(SEND_AT_MOST), // a send that hangs would hold every later one
      });
      // A batch the server will never take is dropped; a server that is away, or a login that ran out, is tried later.
      // Where there is no collector at all (an app run on its own), stop asking; the batches wait for a page that has one.
      if (res.status === 404 || res.status === 405) l.away = true;
      if (!res.ok && ![400, 413, 422].includes(res.status)) break;
      write(queued().filter((b) => b.id !== batch.id));
    }
  } catch {
    // Offline: next time.
  } finally {
    l.sending = false;
  }
}

/** Records one event. Does nothing until `startClientLog`. */
export function logClientEvent(
  kind: ClientEventKind,
  message: string,
  detail: { stack?: string; status?: number; ms?: number } = {},
): void {
  const l = log;
  if (!l) return;
  const text = scrub(message);
  const stack = detail.stack === undefined ? undefined : scrub(detail.stack).slice(0, 2000);
  const frame = stack?.split("\n").find((line) => /:#/.test(line)) ?? "";
  // Events are told apart by version too, so a list says which builds have started.
  const fingerprint = `${kind}|${text}|${kind === "event" ? (l.version ?? "") : frame.trim()}`.slice(0, 700);
  const at = new Date().toISOString();
  const group = l.groups.get(fingerprint);
  if (group) {
    group.count += 1;
    group.last = at;
  } else if (l.groups.size >= GROUPS || (isQuiet(kind) && !roomFor(l, kind, fingerprint))) {
    l.dropped += 1;
  } else {
    const sample = {
      page: pathOf(window.location.href),
      stack,
      status: detail.status,
      ms: detail.ms,
      trail: [...l.trail],
    };
    l.groups.set(fingerprint, { fingerprint, kind, message: text, count: 1, first: at, last: at, sample });
  }
  if (kind !== "slow" && !isQuiet(kind)) l.soon ??= setTimeout(() => void flush(), SOON);
}

const isQuiet = (kind: ClientEventKind) => kind === "warning" || kind === "event";

function roomFor(l: Log, kind: ClientEventKind, fingerprint: string): boolean {
  if ([...l.groups.values()].filter((g) => g.kind === kind).length >= WARNINGS) return false;
  if (!l.warned.has(fingerprint) && [...l.warned].filter((f) => f.startsWith(`${kind}|`)).length >= WARNINGS_A_PAGE)
    return false;
  l.warned.add(fingerprint);
  return true;
}

/** Records something thrown, once however many listeners saw it. */
export function logClientError(kind: "error" | "rejection" | "reported", error: unknown): void {
  if ((error as { name?: unknown } | null)?.name === "AbortError") return;
  if (typeof error === "object" && error !== null) {
    if (seen.has(error)) return;
    seen.add(error);
  }
  if (error instanceof Error) logClientEvent(kind, `${error.name}: ${error.message}`, { stack: error.stack });
  else logClientEvent(kind, typeof error === "string" ? error : asText(error));
}

// A circular object or a BigInt makes JSON.stringify throw, and this is called where the app reports its own errors.
export function asText(value: unknown): string {
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return Object.prototype.toString.call(value);
  }
}

/** Watches one request; call what it returns with the status, or with nothing when no answer came. */
export function watchRequest(url: string, method = "GET"): (status?: number, error?: unknown) => void {
  const l = log;
  if (!l) return () => {};
  const request = `${method.toUpperCase()} ${pathOf(url)}`;
  const began = Date.now();
  const timer = setTimeout(() => logClientEvent("stalled", request, { ms: l.stalledMs }), l.stalledMs);
  return (status, error) => {
    clearTimeout(timer);
    if ((error as { name?: unknown } | null)?.name === "AbortError") return;
    const ms = Date.now() - began;
    l.trail = [...l.trail, { at: new Date().toISOString(), request, status, ms }].slice(-TRAIL);
    if (status === undefined) logClientEvent("network", request, { ms });
    else if (status >= 400) logClientEvent("http", `${request} ${status}`, { status, ms });
    else if (ms >= l.slowMs) logClientEvent("slow", request, { status, ms });
  };
}

/**
 * Starts sending this page's errors and slow or failed requests to the collector: call it once, where the app starts
 * (`startClientLog({ app: "flashtap", version })`). Returns the stop, which sends what is left.
 */
export function startClientLog({
  app,
  version,
  endpoint = "/_events",
  slowMs = 3000,
  stalledMs = 10_000,
  flushMs = 30_000,
}: ClientLogOptions): () => void {
  if (typeof window === "undefined") return () => {};
  stopLast?.(); // a second start (hot reload, two entry points) replaces the first rather than wrapping it
  log = {
    app,
    version,
    endpoint,
    slowMs,
    stalledMs,
    flushMs,
    groups: new Map(),
    trail: [],
    dropped: 0,
    warned: new Set(),
    sending: false,
    away: false,
    fetch: window.fetch,
  };
  seen = new WeakSet();
  const onError = (e: ErrorEvent) => {
    if (e.error != null) logClientError("error", e.error);
  };
  const onRejection = (e: PromiseRejectionEvent) => logClientError("rejection", e.reason);
  const onHidden = () => {
    if (document.visibilityState === "hidden") void flush();
  };
  // `console.warn` still warns. Only the first argument is sent: the rest is often the data warned about.
  const warn = console.warn;
  const tapped = (...args: unknown[]) => {
    warn.apply(console, args);
    logClientEvent("warning", typeof args[0] === "string" ? args[0] : asText(args[0]));
  };
  console.warn = tapped;
  const plain = window.fetch;
  const watched: typeof fetch = async (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    const method = init?.method ?? (input instanceof Request ? input.method : "GET");
    const done = /^(blob|data):/.test(url) ? () => {} : watchRequest(url, method);
    let res: Response;
    try {
      res = await plain.call(window, input, init);
    } catch (error) {
      done(undefined, error);
      throw error;
    }
    done(res.status);
    return res;
  };
  window.fetch = watched;
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);
  document.addEventListener("visibilitychange", onHidden);
  const every = setInterval(() => void flush(), flushMs);
  void flush(); // what an earlier visit could not send
  const stop = () => {
    if (stopLast !== stop) return;
    stopLast = null;
    if (console.warn === tapped) console.warn = warn;
    if (window.fetch === watched) window.fetch = plain;
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onRejection);
    document.removeEventListener("visibilitychange", onHidden);
    clearInterval(every);
    void flush();
    if (log) seal(log); // a send already under way leaves the newest unsealed: keep them for the next page
    clearTimeout(log?.soon);
    log = null;
  };
  stopLast = stop;
  logClientEvent("event", "start");
  log.soon ??= setTimeout(() => void flush(), SOON); // a start is sent at once: it says the app is reporting
  return stop;
}
