import { CoreErrorCode, IgnifxError, type StorageBackend, type StoredValue } from "@ignifx/core";

// Bridges ignifx's `app.storage` contract (`StorageBackend`) to a Strata app's REST storage endpoints
// so saves, settings and high scores live in the server database instead of only one browser's
// IndexedDB. Binary payloads travel as base64 strings inside JSON envelopes so SQLite and Postgres
// share one portable text column; byte arrays are always copied so callers cannot alias internal state.

/** Options for {@link createHttpStorageBackend}. */
export type HttpStorageBackendOptions = {
  /** Base URL for one player/game storage root (for example `/api/profiles/1/games/boing-box/storage`). */
  readonly baseUrl: string;
  /** Short backend name included in `IgnifxError` context. Defaults to `"http"`. */
  readonly name?: string;
  /** Custom `fetch` implementation for tests or auth wrappers. Defaults to `globalThis.fetch`. */
  readonly fetch?: typeof globalThis.fetch;
  /** Optional headers added to every request. */
  readonly headers?: () => Record<string, string>;
};

type WireValue = { kind: "json"; json: string } | { kind: "bytes"; bytes_base64: string };

function trimTrailingSlash(url: string): string {
  return url.endsWith("/") ? url.slice(0, -1) : url;
}

function encodeSegment(value: string): string {
  // Prefix dot-only segments (`"."`, `".."`) and leading `"~"` reversibly with `"~"` so URL
  // normalization never strips opaque ignifx keys before they reach the server.
  const escaped = value === "." || value === ".." || value.startsWith("~") ? `~${value}` : value;
  return encodeURIComponent(escaped);
}

async function readJsonBody(
  response: Response,
  backend: string,
  operation: string,
  context: Readonly<Record<string, string | number | boolean | null>>,
): Promise<unknown> {
  let text: string;
  try {
    text = await response.text();
  } catch (cause) {
    throw new IgnifxError(
      CoreErrorCode.storageBackendFailed,
      `The ${backend} storage backend could not ${operation}.`,
      {
        context,
        cause,
      },
    );
  }
  try {
    return JSON.parse(text) as unknown;
  } catch (cause) {
    throw new IgnifxError(CoreErrorCode.storageValueCorrupt, `The ${backend} storage backend returned invalid JSON.`, {
      context,
      cause,
    });
  }
}

function encodeBytes(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

function decodeBytes(encoded: string): Uint8Array {
  const binary = atob(encoded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toWireValue(value: StoredValue): WireValue {
  if (value.kind === "json") {
    return { kind: "json", json: value.json };
  }
  return { kind: "bytes", bytes_base64: encodeBytes(value.bytes) };
}

function fromWireValue(raw: unknown, backend: string, namespace: string, key: string): StoredValue {
  if (!isRecord(raw)) {
    throw new IgnifxError(
      CoreErrorCode.storageValueCorrupt,
      `The ${backend} storage backend received a malformed value.`,
      {
        context: { backend, namespace, key },
      },
    );
  }
  if (raw.kind === "json" && typeof raw.json === "string") {
    return { kind: "json", json: raw.json };
  }
  if (raw.kind === "bytes" && typeof raw.bytes_base64 === "string") {
    try {
      return { kind: "bytes", bytes: decodeBytes(raw.bytes_base64) };
    } catch (cause) {
      throw new IgnifxError(
        CoreErrorCode.storageValueCorrupt,
        `The ${backend} storage backend could not decode bytes.`,
        {
          context: { backend, namespace, key },
          cause,
        },
      );
    }
  }
  throw new IgnifxError(
    CoreErrorCode.storageValueCorrupt,
    `The ${backend} storage backend received an unknown value kind.`,
    {
      context: { backend, namespace, key },
    },
  );
}

function failureForStatus(status: number, backend: string, operation: string): IgnifxError {
  if (status === 413 || status === 507) {
    return new IgnifxError(
      CoreErrorCode.storageQuotaExceeded,
      `The ${backend} storage backend has no quota left for ${operation}.`,
      { context: { backend, operation, status } },
    );
  }
  return new IgnifxError(CoreErrorCode.storageBackendFailed, `The ${backend} storage backend could not ${operation}.`, {
    context: { backend, operation, status },
  });
}

/**
 * Creates an ignifx {@link StorageBackend} backed by a Strata app's HTTP storage endpoints:
 * `GET/DELETE {base}/{namespace}`, `GET/PUT/DELETE {base}/{namespace}/{key}`.
 * Dot-only segments (`"."`, `".."`) and segments beginning with `"~"` are prefixed with `"~"`
 * before `encodeURIComponent` so URL normalization cannot drop them; servers decode a leading
 * `"~"` back off each segment.
 */
export function createHttpStorageBackend(options: HttpStorageBackendOptions): StorageBackend {
  const base = trimTrailingSlash(options.baseUrl);
  const name = options.name ?? "http";
  const fetcher = options.fetch ?? ((input: RequestInfo | URL, init?: RequestInit) => globalThis.fetch(input, init));

  const namespaceUrl = (namespace: string) => `${base}/${encodeSegment(namespace)}`;
  const keyUrl = (namespace: string, key: string) => `${namespaceUrl(namespace)}/${encodeSegment(key)}`;
  const extraHeaders = () => options.headers?.() ?? {};

  const request = async (url: string, init: RequestInit, operation: string): Promise<Response> => {
    try {
      return await fetcher(url, {
        ...init,
        headers: { ...extraHeaders(), ...(init.headers as Record<string, string> | undefined) },
      });
    } catch (cause) {
      throw new IgnifxError(CoreErrorCode.storageBackendFailed, `The ${name} storage backend could not ${operation}.`, {
        context: { backend: name, operation },
        cause,
      });
    }
  };

  return {
    name,
    async get(namespace, key) {
      const response = await request(keyUrl(namespace, key), { method: "GET" }, "read");
      if (response.status === 404) return null;
      if (!response.ok) throw failureForStatus(response.status, name, "read");
      const raw = await readJsonBody(response, name, "read", { backend: name, namespace, key });
      return fromWireValue(raw, name, namespace, key);
    },
    async set(namespace, key, value) {
      const response = await request(
        keyUrl(namespace, key),
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(toWireValue(value)),
        },
        "write",
      );
      if (!response.ok) throw failureForStatus(response.status, name, "write");
    },
    async delete(namespace, key) {
      const response = await request(keyUrl(namespace, key), { method: "DELETE" }, "delete");
      if (response.status === 404) return;
      if (!response.ok) throw failureForStatus(response.status, name, "delete");
    },
    async keys(namespace, prefix) {
      const query = prefix === undefined ? "" : `?prefix=${encodeURIComponent(prefix)}`;
      const response = await request(`${namespaceUrl(namespace)}${query}`, { method: "GET" }, "list keys");
      if (response.status === 404) return [];
      if (!response.ok) throw failureForStatus(response.status, name, "list keys");
      const raw = await readJsonBody(response, name, "list keys", { backend: name, namespace });
      const list = isRecord(raw) && Array.isArray(raw.keys) ? raw.keys : null;
      if (list === null || !list.every((item): item is string => typeof item === "string")) {
        throw new IgnifxError(CoreErrorCode.storageValueCorrupt, `The ${name} storage backend returned invalid keys.`, {
          context: { backend: name, namespace },
        });
      }
      return [...list].sort();
    },
    async clear(namespace) {
      const response = await request(namespaceUrl(namespace), { method: "DELETE" }, "clear");
      if (response.status === 404) return;
      if (!response.ok) throw failureForStatus(response.status, name, "clear");
    },
  };
}
