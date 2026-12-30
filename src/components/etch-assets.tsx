import * as React from "react";
import { type AssetUrlLease, type BulkAssetUrls, createBulkAssetUrls } from "../lib/etch-assets";
import { createBulkEtchFetch, type FetchLike } from "../lib/etch-bundle";
import { cn } from "../lib/utils";

const EtchAssetsContext = React.createContext<BulkAssetUrls | null>(null);

export type EtchAssetsProviderProps = (
  | {
      /** Caller-owned loader (not disposed by the provider on unmount). */
      readonly assets: BulkAssetUrls;
      readonly baseUrl?: never;
    }
  | {
      /** Base URL of Etch's `/api` surface (for example `/etch/api` over Caddy or `/api/etch` via proxy). */
      readonly baseUrl: string;
      /** Optional underlying fetch implementation (useful for tests and stories). */
      readonly fetch?: FetchLike;
      readonly batchWindowMs?: number;
      readonly maxBatchSize?: number;
      readonly fallbackConcurrency?: number;
      readonly maxCacheEntries?: number;
      readonly maxCacheBytes?: number;
      readonly maxBlobUrls?: number;
      readonly assets?: never;
    }
) & {
  readonly children: React.ReactNode;
};

/** Provide a shared bulk Etch blob-URL loader so descendant `<EtchImage>` and `<Picture>` elements batch requests. */
export function EtchAssetsProvider(props: EtchAssetsProviderProps) {
  const { children } = props;
  const external = "assets" in props ? props.assets : undefined;
  const baseUrl = "baseUrl" in props ? props.baseUrl : undefined;
  const fetchImpl = "fetch" in props ? props.fetch : undefined;
  const batchWindowMs = "batchWindowMs" in props ? props.batchWindowMs : undefined;
  const maxBatchSize = "maxBatchSize" in props ? props.maxBatchSize : undefined;
  const fallbackConcurrency = "fallbackConcurrency" in props ? props.fallbackConcurrency : undefined;
  const maxCacheEntries = "maxCacheEntries" in props ? props.maxCacheEntries : undefined;
  const maxCacheBytes = "maxCacheBytes" in props ? props.maxCacheBytes : undefined;
  const maxBlobUrls = "maxBlobUrls" in props ? props.maxBlobUrls : undefined;

  const owned = React.useMemo(() => {
    if (external !== undefined || baseUrl === undefined) return null;
    const fetcher = createBulkEtchFetch({
      baseUrl,
      fetch: fetchImpl,
      batchWindowMs,
      maxBatchSize,
      fallbackConcurrency,
      maxCacheEntries,
      maxCacheBytes,
    });
    return createBulkAssetUrls(fetcher, { maxEntries: maxBlobUrls });
  }, [
    external,
    baseUrl,
    fetchImpl,
    batchWindowMs,
    maxBatchSize,
    fallbackConcurrency,
    maxCacheEntries,
    maxCacheBytes,
    maxBlobUrls,
  ]);

  const pendingDispose = React.useRef(new Map<BulkAssetUrls, object>());

  React.useEffect(() => {
    if (!owned) return undefined;
    // Cancel any StrictMode replay teardown for this loader; dispose on real unmount or prop replacement.
    pendingDispose.current.delete(owned);
    return () => {
      const token = {};
      pendingDispose.current.set(owned, token);
      queueMicrotask(() => {
        if (pendingDispose.current.get(owned) === token) {
          pendingDispose.current.delete(owned);
          owned.dispose();
        }
      });
    };
  }, [owned]);

  const value = external ?? owned;
  return <EtchAssetsContext.Provider value={value}>{children}</EtchAssetsContext.Provider>;
}

/** Return the active `BulkAssetUrls` loader from context, or `null` when outside an `<EtchAssetsProvider>`. */
export function useEtchAssets(): BulkAssetUrls | null {
  return React.useContext(EtchAssetsContext);
}

export type BulkAssetUrlState = {
  readonly src: string | null;
  readonly loading: boolean;
  readonly error: boolean;
};

const EMPTY_ASSET_STATE: {
  readonly forUrl: string | null;
  readonly forAssets: BulkAssetUrls | null;
  readonly src: string | null;
  readonly error: boolean;
} = { forUrl: null, forAssets: null, src: null, error: false };

/**
 * Resolve a bundleable Etch asset URL into a ref-counted `blob:` URL through the active loader.
 * Non-Etch URLs (or calls with no provider/override) pass straight through without fetching.
 */
export function useBulkAssetUrl(
  url: string | null | undefined,
  assetsOverride?: BulkAssetUrls | null,
): BulkAssetUrlState {
  const ctx = useEtchAssets();
  const assets = assetsOverride === undefined ? ctx : assetsOverride;
  const shouldBundle = Boolean(url && assets && assets.canLoad(url));

  const [state, setState] = React.useState(EMPTY_ASSET_STATE);

  React.useEffect(() => {
    if (!shouldBundle || !url || !assets) return undefined;
    const ac = new AbortController();
    let active = true;
    let lease: AssetUrlLease | null = null;
    assets.acquire(url, ac.signal).then(
      (acquired) => {
        if (!active) {
          acquired?.release();
          return;
        }
        lease = acquired;
        setState({ forUrl: url, forAssets: assets, src: acquired?.blobUrl ?? null, error: acquired === null });
      },
      () => {
        if (!active || ac.signal.aborted) return;
        setState({ forUrl: url, forAssets: assets, src: null, error: true });
      },
    );
    return () => {
      active = false;
      ac.abort();
      lease?.release();
      setState((prev) => (prev.forUrl === url && prev.forAssets === assets ? EMPTY_ASSET_STATE : prev));
    };
  }, [shouldBundle, url, assets]);

  if (!url) return { src: null, loading: false, error: false };
  if (!shouldBundle) return { src: url, loading: false, error: false };
  if (state.forUrl !== url || state.forAssets !== assets) return { src: null, loading: true, error: false };
  return { src: state.src, loading: false, error: state.error };
}

export type EtchImageProps = Omit<React.ImgHTMLAttributes<HTMLImageElement>, "src"> & {
  /** Etch asset URL (loaded via bulk bundle when under an `<EtchAssetsProvider>`) or any regular image URL. */
  readonly src?: string | null;
  /** Optional fallback image URL used if `src` is missing, returns non-OK, or fails to decode. */
  readonly fallbackSrc?: string;
  /** Optional custom fallback node rendered when `src` fails and `fallbackSrc` is unset. */
  readonly fallback?: React.ReactNode;
  /** Optional loading placeholder node rendered while the bundled blob URL is pending. */
  readonly loadingPlaceholder?: React.ReactNode;
  /** Optional loader override instead of reading `<EtchAssetsProvider>` context. */
  readonly assets?: BulkAssetUrls | null;
};

/** Image element that transparently coalesces Etch asset URLs into bundled `POST /v1/bundle` calls via blob URLs. */
export function EtchImage({
  src,
  fallbackSrc,
  fallback,
  loadingPlaceholder,
  assets,
  alt = "",
  width,
  height,
  className,
  style,
  onError,
  ...rest
}: EtchImageProps) {
  const resolved = useBulkAssetUrl(src, assets);
  const [failedSrc, setFailedSrc] = React.useState<string | null>(null);
  const dimensionStyle: React.CSSProperties | undefined =
    width !== undefined || height !== undefined ? { width, height, ...style } : style;

  if (resolved.loading) {
    if (loadingPlaceholder !== undefined) return <>{loadingPlaceholder}</>;
    return (
      <span
        role="img"
        aria-label={alt || undefined}
        aria-hidden={alt === "" ? true : undefined}
        aria-busy="true"
        style={dimensionStyle}
        className={cn(
          "inline-block animate-pulse rounded-control border border-border bg-muted align-middle",
          className,
        )}
      />
    );
  }

  const failed = resolved.error || !resolved.src || failedSrc === resolved.src;
  if (failed) {
    if (fallbackSrc) {
      return (
        <img {...rest} src={fallbackSrc} alt={alt} width={width} height={height} style={style} className={className} />
      );
    }
    if (fallback !== undefined) return <>{fallback}</>;
    return (
      <span
        role="img"
        aria-label={alt || undefined}
        aria-hidden={alt === "" ? true : undefined}
        style={dimensionStyle}
        className={cn(
          "inline-flex items-center justify-center rounded-control border border-border bg-muted px-2 text-center type-caption text-muted-foreground align-middle",
          className,
        )}
      >
        {alt}
      </span>
    );
  }

  return (
    <img
      {...rest}
      src={resolved.src}
      alt={alt}
      width={width}
      height={height}
      style={style}
      className={className}
      onError={(event) => {
        setFailedSrc(resolved.src);
        onError?.(event);
      }}
    />
  );
}
