// Ref-counted blob-URL cache layered over `BulkEtchFetch` so plain `<img>` elements and `<Picture>`
// grids can coalesce dozens of Etch image loads into `POST {baseUrl}/v1/bundle` requests without
// leaking object URLs or serving stale/revoked assets.

import {
  abortError,
  type BulkEtchFetch,
  cachedResponseExpiresAt,
  computeCacheTtlMs,
  pageBaseUri,
  raceAbort,
  responseHeadersRecord,
} from "./etch-bundle";

const DEFAULT_MAX_BLOB_ENTRIES = 256;

/** Active handle to a blob URL managed by `BulkAssetUrls`. Call `release()` once the element unmounts or changes src. */
export type AssetUrlLease = {
  readonly blobUrl: string;
  readonly release: () => void;
};

export type BulkAssetUrlsOptions = {
  /** Maximum reusable cached blob URLs kept when no callers hold a lease. Defaults to `256`. */
  readonly maxEntries?: number;
};

export type BulkAssetUrls = {
  /** Whether `url` resolves to a bundleable read-only Etch asset under the backing fetcher's `baseUrl`. */
  readonly canLoad: (url: string) => boolean;
  /** Fetch `url` via the bulk fetcher and return a ref-counted blob-URL lease, or `null` on non-OK / unsupported env. */
  readonly acquire: (url: string, signal?: AbortSignal) => Promise<AssetUrlLease | null>;
  /** Warm the underlying bulk fetcher cache for `urls`; individual failures settle silently. */
  readonly prefetch: (urls: readonly string[]) => Promise<void>;
  /** Detach cached entries, revoke unused blob URLs, mark in-use ones for revocation on release, and clear the fetcher. */
  readonly clear: () => void;
  /** Clear all state and mark the loader disposed so late in-flight resolutions revoke immediately. */
  readonly dispose: () => void;
};

type BlobCacheEntry = {
  readonly key: string;
  readonly blobUrl: string;
  readonly expiresAt?: number;
  refs: number;
  inCache: boolean;
  revokeOnRelease: boolean;
  revoked: boolean;
  activeLoad: SharedLoad | null;
};

type SharedLoad = {
  readonly promise: Promise<BlobCacheEntry | null>;
  waiters: number;
  settled: boolean;
  entry: BlobCacheEntry | null;
};

function normalizeKey(url: string): string {
  const resolved = new URL(url, pageBaseUri());
  resolved.hash = "";
  return resolved.href;
}

function isExpired(entry: BlobCacheEntry): boolean {
  return entry.expiresAt !== undefined && Date.now() >= entry.expiresAt;
}

function canCreateObjectUrl(): boolean {
  return typeof URL === "function" && typeof URL.createObjectURL === "function";
}

function revokeEntry(entry: BlobCacheEntry): void {
  if (entry.revoked) return;
  entry.revoked = true;
  if (typeof URL === "function" && typeof URL.revokeObjectURL === "function") {
    URL.revokeObjectURL(entry.blobUrl);
  }
}

/** Build a ref-counted blob-URL asset loader backed by `fetcher`. */
export function createBulkAssetUrls(fetcher: BulkEtchFetch, options?: BulkAssetUrlsOptions): BulkAssetUrls {
  const maxEntries = Math.max(0, options?.maxEntries ?? DEFAULT_MAX_BLOB_ENTRIES);
  const cache = new Map<string, BlobCacheEntry>();
  const inFlight = new Map<string, SharedLoad>();
  let generation = 0;
  let disposed = false;

  const detachFromCache = (entry: BlobCacheEntry) => {
    if (!entry.inCache) return;
    entry.inCache = false;
    if (cache.get(entry.key) === entry) cache.delete(entry.key);
  };

  const isIdle = (entry: BlobCacheEntry) =>
    entry.refs === 0 && (entry.activeLoad === null || entry.activeLoad.waiters === 0);

  const evictIdle = () => {
    if (cache.size <= maxEntries) return;
    for (const entry of [...cache.values()]) {
      if (cache.size <= maxEntries) break;
      if (isIdle(entry)) {
        detachFromCache(entry);
        revokeEntry(entry);
      }
    }
  };

  const settleIfIdle = (entry: BlobCacheEntry) => {
    if (entry.activeLoad !== null && entry.activeLoad.settled && entry.activeLoad.waiters === 0) {
      entry.activeLoad = null;
    }
    if (!isIdle(entry)) return;
    if (entry.revokeOnRelease || isExpired(entry) || disposed) {
      detachFromCache(entry);
      entry.revokeOnRelease = true;
      revokeEntry(entry);
    } else if (entry.inCache) {
      evictIdle();
    } else {
      revokeEntry(entry);
    }
  };

  const makeLease = (entry: BlobCacheEntry): AssetUrlLease => {
    entry.refs += 1;
    let released = false;
    return {
      blobUrl: entry.blobUrl,
      release: () => {
        if (released) return;
        released = true;
        entry.refs -= 1;
        settleIfIdle(entry);
      },
    };
  };

  const getCached = (key: string): BlobCacheEntry | null => {
    const hit = cache.get(key);
    if (!hit) return null;
    if (isExpired(hit)) {
      detachFromCache(hit);
      if (isIdle(hit)) revokeEntry(hit);
      else hit.revokeOnRelease = true;
      return null;
    }
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  };

  const startLoad = (key: string): SharedLoad => {
    const existing = inFlight.get(key);
    if (existing) return existing;
    const gen = generation;
    const shared: SharedLoad = {
      promise: Promise.resolve(null),
      waiters: 0,
      settled: false,
      entry: null,
    };
    const promise = (async (): Promise<BlobCacheEntry | null> => {
      const res = await fetcher(key);
      if (!res.ok || !canCreateObjectUrl()) return null;
      const blob = await res.blob();
      if (disposed || !canCreateObjectUrl()) return null;
      const policy = computeCacheTtlMs(responseHeadersRecord(res.headers), res.status);
      const now = Date.now();
      const sharedExpiresAt = cachedResponseExpiresAt(res);
      const expiresAt = policy.cacheable
        ? (sharedExpiresAt ?? (policy.ttlMs !== undefined ? now + policy.ttlMs : undefined))
        : undefined;
      const blobUrl = URL.createObjectURL(blob);
      const stale = gen !== generation || disposed;
      const fresh = expiresAt === undefined || expiresAt > now;
      const cacheable = policy.cacheable && fresh && !stale && maxEntries > 0;
      const entry: BlobCacheEntry = {
        key,
        blobUrl,
        expiresAt,
        refs: 0,
        inCache: cacheable,
        revokeOnRelease: !cacheable,
        revoked: false,
        activeLoad: shared,
      };
      if (cacheable) {
        cache.set(key, entry);
        evictIdle();
      }
      return entry;
    })();
    (shared as { promise: Promise<BlobCacheEntry | null> }).promise = promise;
    inFlight.set(key, shared);
    promise.then(
      (entry) => {
        shared.settled = true;
        shared.entry = entry;
        if (inFlight.get(key) === shared) inFlight.delete(key);
        if (entry) settleIfIdle(entry);
      },
      () => {
        shared.settled = true;
        if (inFlight.get(key) === shared) inFlight.delete(key);
      },
    );
    return shared;
  };

  const clear = () => {
    generation += 1;
    for (const entry of [...cache.values()]) {
      detachFromCache(entry);
      if (isIdle(entry)) revokeEntry(entry);
      else entry.revokeOnRelease = true;
    }
    inFlight.clear();
    fetcher.clear();
  };

  return {
    canLoad: (url: string) => !disposed && canCreateObjectUrl() && fetcher.canBundle(url),
    acquire: async (url: string, signal?: AbortSignal): Promise<AssetUrlLease | null> => {
      if (disposed || !canCreateObjectUrl()) return null;
      if (signal?.aborted) throw abortError();
      const key = normalizeKey(url);
      const hit = getCached(key);
      if (hit) return makeLease(hit);
      const shared = startLoad(key);
      shared.waiters += 1;
      let entry: BlobCacheEntry | null;
      try {
        entry = await raceAbort(shared.promise, signal);
      } catch (err) {
        shared.waiters -= 1;
        if (shared.settled && shared.entry) settleIfIdle(shared.entry);
        throw err;
      }
      if (!entry || disposed || entry.revoked) {
        shared.waiters -= 1;
        if (entry) settleIfIdle(entry);
        return null;
      }
      const lease = makeLease(entry);
      shared.waiters -= 1;
      if (shared.settled) settleIfIdle(entry);
      return lease;
    },
    prefetch: (urls: readonly string[]) => fetcher.prefetch(urls),
    clear,
    dispose: () => {
      if (disposed) return;
      disposed = true;
      clear();
    },
  };
}
