// Compact binary framing (`application/x-strata-bundle`) matching `strata_python.bundle`, plus a
// coalescing browser fetcher that batches concurrent read-only Etch asset GETs into one POST.
// Kept free of game-engine imports so any web app can use it from the top-level `strata-react` entry.

export const BUNDLE_MEDIA_TYPE = "application/x-strata-bundle";
export const BUNDLE_MAGIC = "STBD";
export const BUNDLE_VERSION = 1;

const HEADER_BYTES = 8;
const DEFAULT_MAX_CACHE_ENTRIES = 128;
const DEFAULT_MAX_CACHE_BYTES = 64 * 1024 * 1024;
const MAX_DELTA_SECONDS = 2 ** 31;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** Minimal fetch signature compatible with `globalThis.fetch` and `@ignifx/core`'s `FetchLike`. */
export type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export type BundleEntry = {
  readonly path: string;
  readonly status: number;
  readonly contentType: string;
  readonly body: Uint8Array;
  readonly headers?: Readonly<Record<string, string>>;
};

type ManifestItem = {
  readonly path: string;
  readonly status: number;
  readonly content_type: string;
  readonly offset: number;
  readonly length: number;
  readonly headers?: Record<string, string>;
};

export type BulkEtchFetchOptions = {
  /** Base URL of the Etch `/api` surface or host proxy (for example `/etch/api` or `/api/etch`). */
  readonly baseUrl: string;
  /** Underlying fetch implementation. Defaults to `globalThis.fetch`. */
  readonly fetch?: FetchLike;
  /** Coalescing window in milliseconds before flushing a queued batch. Defaults to `10`. */
  readonly batchWindowMs?: number;
  /** Maximum number of asset paths sent in one bundle POST. Defaults to `128`. */
  readonly maxBatchSize?: number;
  /** Maximum concurrent individual GETs when the server lacks `/v1/bundle`. Defaults to `6`. */
  readonly fallbackConcurrency?: number;
  /** Maximum cached entries kept in memory (honoring `Cache-Control`; un-aged `404`s are never cached). Defaults to `128`. */
  readonly maxCacheEntries?: number;
  /** Maximum total bytes held by the in-memory bundle cache. Defaults to 64 MiB. */
  readonly maxCacheBytes?: number;
};

export type BulkEtchFetch = FetchLike & {
  /** Configured Etch `/api` base URL. */
  readonly baseUrl: string;
  /** Whether `url` resolves to a bundleable read-only Etch `/v1/...` asset under `baseUrl`. */
  readonly canBundle: (url: string) => boolean;
  /** Warm the bundle cache for the supplied asset URLs; individual failures settle silently. */
  readonly prefetch: (urls: readonly string[]) => Promise<void>;
  /** Drop cached entries and forget any prior unsupported-bundle fallback flag. */
  readonly clear: () => void;
};

type CachedEntry = {
  readonly status: number;
  readonly contentType: string;
  readonly body: Uint8Array;
  readonly headers: Readonly<Record<string, string>>;
  readonly expiresAt?: number;
  readonly storedAt?: number;
};

const responseExpiries = new WeakMap<Response, number>();

/** Return the original absolute expiry (epoch ms) carried by a cached `BulkEtchFetch` response, if any. */
export function cachedResponseExpiresAt(response: Response): number | undefined {
  return responseExpiries.get(response);
}

type CacheControlDirectives = {
  readonly noStore: boolean;
  readonly noCache: boolean;
  readonly maxAge?: number;
};

function getHeader(headers: Readonly<Record<string, string>>, name: string): string | undefined {
  const target = name.toLowerCase();
  const values: string[] = [];
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target) values.push(value);
  }
  return values.length > 0 ? values.join(", ") : undefined;
}

function splitCacheControlDirectives(headerValue: string): string[] {
  const directives: string[] = [];
  let start = 0;
  let inQuotes = false;
  let escaped = false;
  for (let i = 0; i < headerValue.length; i += 1) {
    const ch = headerValue[i]!;
    if (escaped) {
      escaped = false;
      continue;
    }
    if (inQuotes && ch === "\\") {
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inQuotes = !inQuotes;
      continue;
    }
    if (!inQuotes && ch === ",") {
      directives.push(headerValue.slice(start, i));
      start = i + 1;
    }
  }
  directives.push(headerValue.slice(start));
  return directives;
}

function parseAgeSeconds(headerValue: string | undefined): number {
  if (!headerValue) return 0;
  let age = 0;
  for (const part of headerValue.split(",")) {
    const trimmed = part.trim();
    if (/^\d+$/.test(trimmed)) age = Math.max(age, Math.min(Number.parseInt(trimmed, 10), MAX_DELTA_SECONDS));
  }
  return age;
}

function parseCacheControl(headerValue: string | undefined): CacheControlDirectives {
  if (!headerValue) return { noStore: false, noCache: false };
  let noStore = false;
  let noCache = false;
  let maxAge: number | undefined;
  for (const rawDirective of splitCacheControlDirectives(headerValue)) {
    const directive = rawDirective.trim().toLowerCase();
    if (!directive) continue;
    if (directive === "no-store") {
      noStore = true;
    } else if (directive === "no-cache" || directive.startsWith("no-cache=")) {
      noCache = true;
    } else if (directive.startsWith("max-age=")) {
      const rawValue = directive
        .slice("max-age=".length)
        .trim()
        .replace(/^"(.*)"$/, "$1");
      if (/^\d+$/.test(rawValue)) {
        const parsed = Math.min(Number.parseInt(rawValue, 10), MAX_DELTA_SECONDS);
        maxAge = maxAge === undefined ? parsed : Math.min(maxAge, parsed);
      } else {
        maxAge = 0;
      }
    }
  }
  return maxAge === undefined ? { noStore, noCache } : { noStore, noCache, maxAge };
}

/** Determine whether a `200`/`404` response may be cached and its remaining TTL in milliseconds. */
export function computeCacheTtlMs(
  headers: Readonly<Record<string, string>>,
  status: number,
): { readonly cacheable: boolean; readonly ttlMs?: number } {
  if (status !== 200 && status !== 404) return { cacheable: false };
  const cc = parseCacheControl(getHeader(headers, "Cache-Control"));
  if (cc.noStore || cc.noCache || (cc.maxAge !== undefined && cc.maxAge <= 0)) return { cacheable: false };
  let remainingSeconds: number | undefined;
  if (cc.maxAge !== undefined) {
    remainingSeconds = cc.maxAge - parseAgeSeconds(getHeader(headers, "Age"));
    if (!Number.isFinite(remainingSeconds) || remainingSeconds <= 0) return { cacheable: false };
  }
  if (status === 404 && remainingSeconds === undefined) return { cacheable: false };
  return remainingSeconds !== undefined ? { cacheable: true, ttlMs: remainingSeconds * 1000 } : { cacheable: true };
}

function trimTrailingSlash(url: string): string {
  return url.endsWith("/") ? url.slice(0, -1) : url;
}

export function pageBaseUri(): string {
  return typeof globalThis.document === "object" && globalThis.document.baseURI
    ? globalThis.document.baseURI
    : "http://localhost/";
}

function extractUrlString(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

export function abortError(): Error {
  if (typeof DOMException === "function") return new DOMException("The operation was aborted.", "AbortError");
  const err = new Error("The operation was aborted.");
  err.name = "AbortError";
  return err;
}

export function raceAbort<T>(promise: Promise<T>, signal?: AbortSignal | null): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(abortError());
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(abortError());
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (err) => {
        signal.removeEventListener("abort", onAbort);
        reject(err);
      },
    );
  });
}

function isNullBodyStatus(status: number): boolean {
  return status === 204 || status === 205 || status === 304;
}

function toResponse(entry: CachedEntry): Response {
  const headers = new Headers(entry.headers);
  if (entry.contentType && !headers.has("Content-Type")) headers.set("Content-Type", entry.contentType);
  if (entry.storedAt !== undefined) {
    const elapsedSec = Math.max(0, Math.floor((Date.now() - entry.storedAt) / 1000));
    if (elapsedSec > 0) {
      const baseAge = parseAgeSeconds(getHeader(entry.headers, "Age"));
      headers.set("Age", String(Math.min(baseAge + elapsedSec, MAX_DELTA_SECONDS)));
    }
  }
  const response = new Response(isNullBodyStatus(entry.status) ? null : entry.body.slice(), {
    status: entry.status,
    headers,
  });
  if (entry.expiresAt !== undefined) responseExpiries.set(response, entry.expiresAt);
  return response;
}

function hasCallerSpecificOptions(input: RequestInfo | URL, init?: RequestInit): boolean {
  const req = input instanceof Request ? input : null;
  const headers = new Headers(init?.headers ?? req?.headers);
  if ([...headers.keys()].length > 0) return true;
  const cache = init?.cache ?? req?.cache;
  if (cache !== undefined && cache !== "default") return true;
  const credentials = init?.credentials ?? req?.credentials;
  if (credentials !== undefined && credentials !== "same-origin") return true;
  const mode = init?.mode ?? req?.mode;
  if (mode !== undefined && mode !== "cors" && mode !== "same-origin") return true;
  const redirect = init?.redirect ?? req?.redirect;
  if (redirect !== undefined && redirect !== "follow") return true;
  return false;
}

/** Serialize response entries into an `STBD` binary bundle matching `strata_python.bundle.pack_bundle`. */
export function packBundle(entries: readonly BundleEntry[]): ArrayBuffer {
  let offset = 0;
  const items: ManifestItem[] = [];
  for (const entry of entries) {
    if (!Number.isInteger(entry.status) || entry.status < 200 || entry.status > 599) {
      throw new Error(`Invalid HTTP status ${entry.status} for bundle item ${entry.path}`);
    }
    items.push({
      path: entry.path,
      status: entry.status,
      content_type: entry.contentType,
      offset,
      length: entry.body.byteLength,
      headers: entry.headers ? { ...entry.headers } : {},
    });
    offset += entry.body.byteLength;
  }
  const manifestBytes = encoder.encode(JSON.stringify({ version: BUNDLE_VERSION, items }));
  const out = new Uint8Array(HEADER_BYTES + manifestBytes.byteLength + offset);
  const view = new DataView(out.buffer);
  for (let i = 0; i < 4; i += 1) out[i] = BUNDLE_MAGIC.charCodeAt(i);
  view.setUint32(4, manifestBytes.byteLength, false);
  out.set(manifestBytes, HEADER_BYTES);
  let cursor = HEADER_BYTES + manifestBytes.byteLength;
  for (const entry of entries) {
    out.set(entry.body, cursor);
    cursor += entry.body.byteLength;
  }
  return out.buffer;
}

/** Decode and validate an `STBD` binary bundle into zero-copy `Uint8Array` views over `buffer`. */
export function unpackBundle(buffer: ArrayBuffer): BundleEntry[] {
  if (buffer.byteLength < HEADER_BYTES) throw new Error("Bundle is truncated before header.");
  const bytes = new Uint8Array(buffer);
  const magic = String.fromCharCode(bytes[0]!, bytes[1]!, bytes[2]!, bytes[3]!);
  if (magic !== BUNDLE_MAGIC) throw new Error("Invalid bundle magic header.");
  const view = new DataView(buffer);
  const headerLen = view.getUint32(4, false);
  const payloadStart = HEADER_BYTES + headerLen;
  if (payloadStart > buffer.byteLength) throw new Error("Bundle header length exceeds buffer size.");
  let manifest: unknown;
  try {
    manifest = JSON.parse(decoder.decode(bytes.subarray(HEADER_BYTES, payloadStart)));
  } catch {
    throw new Error("Bundle header is not valid UTF-8 JSON.");
  }
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
    throw new Error("Bundle manifest must be a JSON object.");
  }
  const record = manifest as Record<string, unknown>;
  if (record.version !== BUNDLE_VERSION) {
    throw new Error(`Unsupported bundle version: ${String(record.version)}.`);
  }
  if (!Array.isArray(record.items)) {
    throw new Error("Bundle manifest 'items' must be a list.");
  }
  const payloadLen = buffer.byteLength - payloadStart;
  const out: BundleEntry[] = [];
  for (const rawItem of record.items) {
    if (!rawItem || typeof rawItem !== "object" || Array.isArray(rawItem)) {
      throw new Error("Bundle item must be a JSON object.");
    }
    const item = rawItem as Record<string, unknown>;
    const { path, status, content_type: contentType, offset, length } = item;
    const rawHeaders = item.headers ?? {};
    if (typeof path !== "string" || !path) throw new Error("Bundle item 'path' must be a non-empty string.");
    if (typeof status !== "number" || !Number.isInteger(status) || status < 200 || status > 599) {
      throw new Error(`Invalid bundle item status: ${String(status)}.`);
    }
    if (typeof contentType !== "string") throw new Error("Bundle item 'content_type' must be a string.");
    if (typeof offset !== "number" || !Number.isInteger(offset) || offset < 0) {
      throw new Error("Bundle item 'offset' must be a non-negative integer.");
    }
    if (typeof length !== "number" || !Number.isInteger(length) || length < 0) {
      throw new Error("Bundle item 'length' must be a non-negative integer.");
    }
    if (offset + length > payloadLen) throw new Error("Bundle item byte range exceeds payload length.");
    if (!rawHeaders || typeof rawHeaders !== "object" || Array.isArray(rawHeaders)) {
      throw new Error("Bundle item 'headers' must map strings to strings.");
    }
    const headers: Record<string, string> = {};
    for (const [k, v] of Object.entries(rawHeaders as Record<string, unknown>)) {
      if (typeof v !== "string") throw new Error("Bundle item 'headers' must map strings to strings.");
      headers[k] = v;
    }
    out.push({
      path,
      status,
      contentType,
      body: bytes.subarray(payloadStart + offset, payloadStart + offset + length),
      headers,
    });
  }
  return out;
}

const BUNDLEABLE_PATTERNS: readonly RegExp[] = [
  /^\/api\/v1\/models\/[^/]+\/(model\.glb|still\.png)$/,
  /^\/api\/v1\/instances\/\d+\/(model\.glb|still\.png)$/,
  /^\/api\/v1\/concepts\/\d+\/(model\.glb|still\.png)$/,
  /^\/api\/v1\/sounds\/(best|\d+)\.wav$/,
  /^\/api\/v1\/pictures\/.+$/,
  /^\/api\/v1\/picture$/,
  /^\/api\/v1\/canopy\.png$/,
];

/** Whether a canonical `/api/v1/...` Etch path belongs to the read-only binary asset bundle allowlist. */
export function isBundleableEtchPath(etchPath: string): boolean {
  if (
    !etchPath.startsWith("/api/v1/") ||
    etchPath.includes("..") ||
    etchPath.includes("\\") ||
    etchPath.includes("#")
  ) {
    return false;
  }
  for (let i = 0; i < etchPath.length; i += 1) {
    const code = etchPath.charCodeAt(i);
    if (code < 32 || code === 127) return false;
  }
  const pathname = etchPath.split("?", 1)[0]!;
  if (pathname.startsWith("/api/v1/pictures/") && pathname.endsWith("/meta")) return false;
  return BUNDLEABLE_PATTERNS.some((pattern) => pattern.test(pathname));
}

export function responseHeadersRecord(headers: Headers): Record<string, string> {
  const out: Record<string, string> = {};
  headers.forEach((value, key) => {
    out[key] = value;
  });
  return out;
}

/**
 * Wraps `fetch` so concurrent read-only Etch GET requests under `baseUrl/v1/...` are deduplicated
 * (ignoring `#hash` fragments such as `#inst=N`), cached in a bounded LRU cache honoring
 * `Cache-Control` and `Age` (skipping `no-store`, `no-cache`, `max-age<=0`, expired entries, and
 * `404` responses without positive remaining freshness), and coalesced into batched
 * `POST {baseUrl}/v1/bundle` calls. Requests carrying caller-specific headers or non-default
 * cache/credentials/mode/redirect options bypass bundling. Falls back to bounded individual GETs
 * if the server returns 404, 405, or 501 for `/v1/bundle`.
 */
export function createBulkEtchFetch(options: BulkEtchFetchOptions): BulkEtchFetch {
  const baseFetch: FetchLike =
    options.fetch ?? ((input: RequestInfo | URL, init?: RequestInit) => globalThis.fetch(input, init));
  const batchWindowMs = options.batchWindowMs ?? 10;
  const maxBatchSize = Math.max(1, options.maxBatchSize ?? 128);
  const fallbackConcurrency = Math.max(1, options.fallbackConcurrency ?? 6);
  const maxCacheEntries = Math.max(0, options.maxCacheEntries ?? DEFAULT_MAX_CACHE_ENTRIES);
  const maxCacheBytes = Math.max(0, options.maxCacheBytes ?? DEFAULT_MAX_CACHE_BYTES);
  const resolvedBase = new URL(trimTrailingSlash(options.baseUrl) + "/", pageBaseUri());
  const basePath = trimTrailingSlash(resolvedBase.pathname);
  const bundleUrl = `${trimTrailingSlash(resolvedBase.href)}/v1/bundle`;
  const v1Prefix = `${basePath}/v1/`;

  const matchEtchUrl = (raw: string): { readonly resolved: URL; readonly etchPath: string } | null => {
    let resolved: URL;
    try {
      resolved = new URL(raw, pageBaseUri());
    } catch {
      return null;
    }
    if (resolved.origin !== resolvedBase.origin || !resolved.pathname.startsWith(v1Prefix)) {
      return null;
    }
    const etchPath = `/api/v1/${resolved.pathname.slice(v1Prefix.length)}${resolved.search}`;
    if (!isBundleableEtchPath(etchPath)) return null;
    return { resolved, etchPath };
  };

  const cache = new Map<string, CachedEntry>();
  let cacheBytes = 0;
  const inFlight = new Map<string, Promise<CachedEntry>>();
  type Deferred = {
    readonly path: string;
    readonly url: string;
    readonly resolve: (entry: CachedEntry) => void;
    readonly reject: (err: unknown) => void;
  };
  let pending: Deferred[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;
  let bundleUnsupported = false;
  let generation = 0;
  let fallbackActive = 0;
  const fallbackQueue: (() => void)[] = [];

  const getCached = (path: string): CachedEntry | undefined => {
    const hit = cache.get(path);
    if (!hit) return undefined;
    if (hit.expiresAt !== undefined && Date.now() >= hit.expiresAt) {
      cacheBytes -= hit.body.byteLength;
      cache.delete(path);
      return undefined;
    }
    cache.delete(path);
    cache.set(path, hit);
    return hit;
  };

  const setCached = (path: string, entry: CachedEntry) => {
    if (maxCacheEntries === 0 || entry.body.byteLength > maxCacheBytes) return;
    const prev = cache.get(path);
    if (prev) {
      cacheBytes -= prev.body.byteLength;
      cache.delete(path);
    }
    while (cache.size >= maxCacheEntries || cacheBytes + entry.body.byteLength > maxCacheBytes) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey === undefined) break;
      const oldest = cache.get(oldestKey)!;
      cacheBytes -= oldest.body.byteLength;
      cache.delete(oldestKey);
    }
    cache.set(path, entry);
    cacheBytes += entry.body.byteLength;
  };

  const cacheEntryIfAllowed = (path: string, entry: CachedEntry): CachedEntry => {
    const policy = computeCacheTtlMs(entry.headers, entry.status);
    if (!policy.cacheable) return entry;
    const now = Date.now();
    const toStore: CachedEntry =
      policy.ttlMs !== undefined ? { ...entry, storedAt: now, expiresAt: now + policy.ttlMs } : entry;
    setCached(path, toStore);
    return toStore;
  };

  const clearTimer = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const runFallbackSlot = <T>(work: () => Promise<T>): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      const start = () => {
        fallbackActive += 1;
        work()
          .then(resolve, reject)
          .finally(() => {
            fallbackActive -= 1;
            const next = fallbackQueue.shift();
            if (next) next();
          });
      };
      if (fallbackActive < fallbackConcurrency) start();
      else fallbackQueue.push(start);
    });

  const fetchOneIndividual = (path: string, url: string, gen: number): Promise<CachedEntry> =>
    runFallbackSlot(async () => {
      const res = await baseFetch(url, { method: "GET" });
      const body = new Uint8Array(await res.arrayBuffer());
      const entry: CachedEntry = {
        status: res.status,
        contentType: res.headers.get("Content-Type") ?? "application/octet-stream",
        body,
        headers: responseHeadersRecord(res.headers),
      };
      return gen === generation ? cacheEntryIfAllowed(path, entry) : entry;
    });

  const settleFallback = (batch: readonly Deferred[], gen: number) => {
    for (const item of batch) {
      fetchOneIndividual(item.path, item.url, gen).then(item.resolve, item.reject);
    }
  };

  const flushBatch = (batch: readonly Deferred[], gen: number) => {
    if (batch.length === 0) return;
    if (bundleUnsupported && gen === generation) {
      settleFallback(batch, gen);
      return;
    }
    void (async () => {
      let res: Response;
      try {
        res = await baseFetch(bundleUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: BUNDLE_MEDIA_TYPE },
          body: JSON.stringify({ paths: batch.map((b) => b.path) }),
        });
      } catch (err) {
        for (const item of batch) item.reject(err);
        return;
      }
      if (res.status === 404 || res.status === 405 || res.status === 501) {
        if (gen === generation) bundleUnsupported = true;
        settleFallback(batch, gen);
        return;
      }
      if (!res.ok) {
        const err = new Error(`Etch bundle request failed with HTTP ${res.status}.`);
        for (const item of batch) item.reject(err);
        return;
      }
      let entries: BundleEntry[];
      try {
        entries = unpackBundle(await res.arrayBuffer());
      } catch (err) {
        for (const item of batch) item.reject(err);
        return;
      }
      const byPath = new Map<string, CachedEntry>();
      for (const item of entries) {
        // Slice out of the shared bundle ArrayBuffer so cached items never pin the manifest or uncached bodies.
        const cached: CachedEntry = {
          status: item.status,
          contentType: item.contentType,
          body: item.body.slice(),
          headers: item.headers ?? {},
        };
        const stored = gen === generation ? cacheEntryIfAllowed(item.path, cached) : cached;
        byPath.set(item.path, stored);
      }
      for (const item of batch) {
        const found = byPath.get(item.path);
        if (found) item.resolve(found);
        else item.reject(new Error(`Etch bundle omitted requested path: ${item.path}`));
      }
    })();
  };

  const flushAll = (gen = generation) => {
    clearTimer();
    while (pending.length > 0) {
      const batch = pending.slice(0, maxBatchSize);
      pending = pending.slice(maxBatchSize);
      flushBatch(batch, gen);
    }
  };

  const enqueue = (path: string, url: string): Promise<CachedEntry> => {
    const existing = inFlight.get(path);
    if (existing) return existing;
    const gen = generation;
    const promise = new Promise<CachedEntry>((resolve, reject) => {
      if (bundleUnsupported) {
        fetchOneIndividual(path, url, gen).then(resolve, reject);
        return;
      }
      pending.push({ path, url, resolve, reject });
      if (pending.length >= maxBatchSize) {
        const batch = pending.slice(0, maxBatchSize);
        pending = pending.slice(maxBatchSize);
        if (pending.length === 0) clearTimer();
        flushBatch(batch, gen);
      } else if (timer === null) {
        timer = setTimeout(() => flushAll(generation), batchWindowMs);
      }
    }).finally(() => {
      if (inFlight.get(path) === promise) inFlight.delete(path);
    });
    inFlight.set(path, promise);
    return promise;
  };

  const wrapped = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    if (method !== "GET" || hasCallerSpecificOptions(input, init)) return baseFetch(input, init);
    const matched = matchEtchUrl(extractUrlString(input));
    if (!matched) return baseFetch(input, init);
    const signal = init?.signal ?? (input instanceof Request ? input.signal : undefined);
    if (signal?.aborted) throw abortError();
    const hit = getCached(matched.etchPath);
    if (hit) return toResponse(hit);
    matched.resolved.hash = "";
    const entry = await raceAbort(enqueue(matched.etchPath, matched.resolved.href), signal);
    return toResponse(entry);
  }) as BulkEtchFetch;

  Object.defineProperty(wrapped, "baseUrl", { value: trimTrailingSlash(options.baseUrl) });
  Object.defineProperty(wrapped, "canBundle", { value: (url: string) => matchEtchUrl(url) !== null });
  Object.defineProperty(wrapped, "prefetch", {
    value: async (urls: readonly string[]) => {
      await Promise.all(
        urls.map((url) =>
          wrapped(url).then(
            () => undefined,
            () => undefined,
          ),
        ),
      );
    },
  });
  Object.defineProperty(wrapped, "clear", {
    value: () => {
      const prevGen = generation;
      generation += 1;
      cache.clear();
      cacheBytes = 0;
      inFlight.clear();
      bundleUnsupported = false;
      // Flush pre-clear queued callers under the stale generation so they settle without repopulating cache/flags.
      if (pending.length > 0) flushAll(prevGen);
      else clearTimer();
    },
  });
  return wrapped;
}
