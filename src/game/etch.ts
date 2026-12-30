import { SpriteAtlasAsset } from "@ignifx/2d";
import { AudioClip, type AudioService } from "@ignifx/audio";
import {
  type App,
  type AssetHandle,
  createServiceKey,
  defineExtension,
  type Extension,
  type ExtensionContext,
  type FetchLike,
  ModelAsset,
} from "@ignifx/core";

// Connects ignifx games to a strata-etch library (directly or through a host app's `/api/etch`
// proxy) without hard-coding asset URLs or baking sprites into the game bundle. Because ignifx's
// `matchExtension` requires addresses to end in `.atlas.json` / `.wav` without query strings,
// `createEtchFetch` maps synthetic addresses (`etch-sprite/...atlas.json` and `etch-sound/...wav`)
// onto real Etch `/api/v1/` URLs resolved relative to the page base so reverse-proxy subpaths work.
// When an approved Etch sound does not exist yet (404 or load failure), `playSound` plays a gentle
// synthesized WebAudio fallback instead of failing silently or throwing.

import { createBulkEtchFetch, type BulkEtchFetchOptions } from "./bundle";

const SPRITE_MARKER = "etch-sprite/";
const SOUND_MARKER = "etch-sound/";
const MODEL_MARKER = "etch-model/";
const ETCH_SERVICE_KEY = createServiceKey<EtchService>("strata/etch-assets");

/** Gentle procedural fallback sound shapes used when Etch has no approved take yet. */
export type FallbackToneKind = "bounce" | "merge" | "pop" | "chime" | "drop" | "wiggle" | "celebrate";

/** Options for loading a 2D sprite from Etch. */
export type EtchSpriteOptions = {
  /** Etch look slug. Defaults to the extension's `defaultLook` (`"child-vivid"`). */
  readonly look?: string;
  /** Requested square PNG size in pixels. Defaults to `256`. */
  readonly size?: number;
  /** Requested picture background mode. Defaults to `"transparent"`. */
  readonly background?: "transparent" | "white";
  /** Optional variant tag forwarded to Etch. */
  readonly tag?: string;
};

/** Options for loading a 3D GLB model from Etch. */
export type EtchModelOptions = {
  /** Optional model variant tag (for example `"pug"`). */
  readonly variant?: string;
  /** Optional detail level (for example `"full"`). */
  readonly detail?: string;
};

/** Options for rendering a 3D model's still PNG preview from Etch. */
export type EtchModelStillOptions = {
  /** Optional model variant tag. */
  readonly variant?: string;
  /** Optional still look slug. Defaults to `"standard"`. */
  readonly look?: string;
  /** Optional square PNG size in pixels. */
  readonly size?: number;
  /** Optional detail level. Defaults to `"full"`. */
  readonly detail?: string;
};

/** Options for resolving or playing a sound from Etch. */
export type EtchSoundOptions = {
  /** Optional linked visual asset id. */
  readonly assetId?: number;
  /** Optional animation clip name. */
  readonly clip?: string;
  /** Optional variant tags. */
  readonly tags?: readonly string[];
  /** Audio mixer bus name. Defaults to `"SFX"`. */
  readonly bus?: string;
  /** Linear gain `[0, 1]`. Defaults to `0.85`. */
  readonly volume?: number;
  /** Playback rate multiplier. Defaults to `1`. */
  readonly pitch?: number;
  /** Fallback synthesized tone when Etch has no approved clip. Defaults to `"pop"`. */
  readonly fallback?: FallbackToneKind;
};

/** Attribution entry collected for credits UIs as assets are requested from Etch. */
export type EtchAttribution = {
  readonly name: string;
  readonly action?: string;
  readonly source?: string;
  readonly licence?: string;
};

/** Options for {@link createEtchFetch}. */
export type EtchFetchOptions = {
  /** Base URL of the Etch `/api` surface or host proxy (for example `/api/etch`). */
  readonly baseUrl: string;
  /** Underlying fetch function. Defaults to `globalThis.fetch`. */
  readonly fetch?: FetchLike;
  /** Fetch Etch SVGs and rasterize transparent PNG data URLs on a 2D canvas when available. Defaults to `true`. */
  readonly rasterizeSvg?: boolean;
  /** Maximum milliseconds to wait for an SVG fetch or image decode before falling back to PNG. Defaults to `8000`. */
  readonly svgTimeoutMs?: number;
  /**
   * Coalesce concurrent read-only Etch asset GETs via `createBulkEtchFetch`. Callers that need direct
   * `.prefetch()` or `.clear()` control should create `createBulkEtchFetch` themselves and pass it as `fetch`.
   */
  readonly bulk?: boolean | Omit<BulkEtchFetchOptions, "baseUrl" | "fetch">;
};

/** Options for {@link etchAssets}. */
export type EtchAssetsOptions = {
  /** Base URL of the Etch `/api` surface or host proxy (for example `/api/etch`). */
  readonly baseUrl: string;
  /** Default visual look for 2D sprites. Defaults to `"child-vivid"`. */
  readonly defaultLook?: string;
  /** Default square sprite resolution in pixels. Defaults to `256`. */
  readonly defaultSize?: number;
  /** Skip fallback WebAudio tones when muted. */
  readonly isMuted?: () => boolean;
};

function trimTrailingSlash(url: string): string {
  return url.endsWith("/") ? url.slice(0, -1) : url;
}

function resolveAbsoluteBase(baseUrl: string): string {
  const origin =
    typeof globalThis.document === "object" && globalThis.document.baseURI
      ? globalThis.document.baseURI
      : "http://localhost/";
  const clean = trimTrailingSlash(baseUrl);
  return trimTrailingSlash(new URL(clean.endsWith("/") ? clean : `${clean}/`, origin).toString());
}

function extractUrlString(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

function parseAttrMap(attrs: string): Map<string, string> {
  const map = new Map<string, string>();
  const re = /([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  for (const match of attrs.matchAll(re)) {
    map.set(match[1]!.toLowerCase(), match[2] ?? match[3] ?? "");
  }
  return map;
}

function parseLength(value: string | undefined): number | null {
  if (!value) return null;
  const trimmed = value.trim().replace(/px$/i, "");
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

function isAxisAlignedAt(rectAttrs: Map<string, string>, name: string, expected: number): boolean {
  if (!rectAttrs.has(name)) return Math.abs(expected) < 0.01;
  const parsed = parseLength(rectAttrs.get(name));
  return parsed !== null && Math.abs(parsed - expected) < 0.01;
}

function isZeroOrAbsent(rectAttrs: Map<string, string>, name: string): boolean {
  if (!rectAttrs.has(name)) return true;
  const parsed = parseLength(rectAttrs.get(name));
  return parsed !== null && parsed === 0;
}

const SVG_CACHE_MAX_ENTRIES = 64;
const DEFAULT_SVG_TIMEOUT_MS = 8_000;

function hasInlineStrokeOrTransform(style: string): boolean {
  for (const decl of style.split(";")) {
    const colon = decl.indexOf(":");
    if (colon < 0) continue;
    const key = decl.slice(0, colon).trim().toLowerCase();
    const val = decl
      .slice(colon + 1)
      .trim()
      .toLowerCase();
    if ((key === "transform" || key === "stroke") && val && val !== "none") return true;
  }
  return false;
}

function isFullCanvasBackgroundRect(
  rectAttrs: Map<string, string>,
  originX: number,
  originY: number,
  canvasW: number | null,
  canvasH: number | null,
): boolean {
  if (rectAttrs.get("data-bg") === "1") return true;
  const transform = (rectAttrs.get("transform") ?? "").trim();
  if (transform) return false;
  if (hasInlineStrokeOrTransform(rectAttrs.get("style") ?? "")) return false;
  if (!isZeroOrAbsent(rectAttrs, "rx") || !isZeroOrAbsent(rectAttrs, "ry")) return false;
  const stroke = (rectAttrs.get("stroke") ?? "").trim().toLowerCase();
  if (stroke && stroke !== "none") return false;
  if (!isAxisAlignedAt(rectAttrs, "x", originX) || !isAxisAlignedAt(rectAttrs, "y", originY)) return false;
  const rawW = (rectAttrs.get("width") ?? "").trim();
  const rawH = (rectAttrs.get("height") ?? "").trim();
  const wNum = parseLength(rawW);
  const hNum = parseLength(rawH);
  const widthMatches =
    rawW === "100%" || (canvasW !== null && canvasW > 0 && wNum !== null && Math.abs(wNum - canvasW) < 0.01);
  const heightMatches =
    rawH === "100%" || (canvasH !== null && canvasH > 0 && hNum !== null && Math.abs(hNum - canvasH) < 0.01);
  return widthMatches && heightMatches;
}

/**
 * Strips a leading full-canvas background `<rect>` (marked `data-bg="1"` or covering the full
 * SVG viewport without rounding, stroke, or transform) so sprites and UI images render transparently.
 */
export function stripSvgBackground(svg: string): string {
  const rootMatch = /^(?:\s*(?:<\?xml[^>]*\?>|<!--[\s\S]*?-->))*\s*<svg\b([^>]*)>/i.exec(svg);
  if (!rootMatch) return svg;
  const rootAttrs = parseAttrMap(rootMatch[1]!);
  const vb = rootAttrs
    .get("viewbox")
    ?.trim()
    .split(/[\s,]+/)
    .map(Number);
  const hasViewBox = vb !== undefined && vb.length === 4 && vb.every(Number.isFinite);
  const originX = hasViewBox ? vb[0]! : 0;
  const originY = hasViewBox ? vb[1]! : 0;
  const canvasW = hasViewBox ? vb[2]! : parseLength(rootAttrs.get("width"));
  const canvasH = hasViewBox ? vb[3]! : parseLength(rootAttrs.get("height"));
  const head = svg.slice(0, rootMatch[0].length);
  const tail = svg.slice(rootMatch[0].length);
  const leadRectMatch = /^((?:\s|<!--[\s\S]*?-->)*)<rect\b([^>]*?)(?:\/>|>\s*<\/rect>)/i.exec(tail);
  if (!leadRectMatch) return svg;
  if (!isFullCanvasBackgroundRect(parseAttrMap(leadRectMatch[2]!), originX, originY, canvasW, canvasH)) return svg;
  return head + leadRectMatch[1]! + tail.slice(leadRectMatch[0].length);
}

function buildSpriteUrl(
  baseUrl: string,
  name: string,
  look: string,
  size: number,
  tag?: string,
  background: "transparent" | "white" = "transparent",
): string {
  const params = new URLSearchParams({ look, format: "png", background, size: String(size) });
  if (tag) params.set("tag", tag);
  return `${trimTrailingSlash(baseUrl)}/v1/pictures/${encodeURIComponent(name)}?${params.toString()}`;
}

function buildSvgUrl(
  baseUrl: string,
  name: string,
  look: string,
  tag?: string,
  background: "transparent" | "white" = "transparent",
): string {
  const params = new URLSearchParams({ look, format: "svg", background });
  if (tag) params.set("tag", tag);
  return `${trimTrailingSlash(baseUrl)}/v1/pictures/${encodeURIComponent(name)}?${params.toString()}`;
}

function raceWithSignal<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T | null> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.resolve(null);
  return new Promise<T | null>((resolve) => {
    const onAbort = () => resolve(null);
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      () => {
        signal.removeEventListener("abort", onAbort);
        resolve(null);
      },
    );
  });
}

async function rasterizeSvgToPngDataUrl(
  svg: string,
  size: number,
  stripBackground: boolean,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<string | null> {
  if (signal?.aborted || typeof globalThis.document !== "object" || typeof globalThis.Image !== "function") return null;
  const canvas = globalThis.document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  const sourceSvg = stripBackground ? stripSvgBackground(svg) : svg;
  const img = new globalThis.Image();
  const dataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sourceSvg)}`;
  const loaded = await new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      signal?.removeEventListener("abort", onAbort);
      resolve(ok);
    };
    const onAbort = () => finish(false);
    const timer = setTimeout(() => finish(false), timeoutMs);
    signal?.addEventListener("abort", onAbort, { once: true });
    img.onload = () => finish(true);
    img.onerror = () => finish(false);
    img.src = dataUri;
  });
  if (!loaded || signal?.aborted) return null;
  ctx.clearRect(0, 0, size, size);
  const srcW = img.naturalWidth || img.width || size;
  const srcH = img.naturalHeight || img.height || size;
  const scale = Math.min(size / srcW, size / srcH);
  const drawW = srcW * scale;
  const drawH = srcH * scale;
  ctx.drawImage(img, (size - drawW) / 2, (size - drawH) / 2, drawW, drawH);
  const dataUrl = canvas.toDataURL("image/png");
  return dataUrl.startsWith("data:image/png") ? dataUrl : null;
}

function buildSoundUrl(baseUrl: string, name: string, action: string, opts?: EtchSoundOptions): string {
  const params = new URLSearchParams({ name, action });
  if (opts?.assetId !== undefined) params.set("asset_id", String(opts.assetId));
  if (opts?.clip) params.set("clip", opts.clip);
  for (const tag of opts?.tags ?? []) params.append("tag", tag);
  return `${trimTrailingSlash(baseUrl)}/v1/sounds/best.wav?${params.toString()}`;
}

function assertModelName(name: string): void {
  if (name === "." || name === "..") {
    throw new Error(`Invalid Etch model name: ${JSON.stringify(name)}`);
  }
}

function buildModelUrl(baseUrl: string, name: string, opts?: EtchModelOptions): string {
  assertModelName(name);
  const params = new URLSearchParams();
  if (opts?.variant) params.set("variant", opts.variant);
  if (opts?.detail) params.set("detail", opts.detail);
  const qs = params.toString();
  return `${trimTrailingSlash(baseUrl)}/v1/models/${encodeURIComponent(name)}/model.glb${qs ? `?${qs}` : ""}`;
}

function buildModelStillUrl(baseUrl: string, name: string, opts?: EtchModelStillOptions): string {
  assertModelName(name);
  const params = new URLSearchParams({ look: opts?.look ?? "standard", detail: opts?.detail ?? "full" });
  if (opts?.variant) params.set("variant", opts.variant);
  if (opts?.size !== undefined) params.set("size", String(opts.size));
  return `${trimTrailingSlash(baseUrl)}/v1/models/${encodeURIComponent(name)}/still.png?${params.toString()}`;
}

function encodeVariantValue(value: string): string {
  // `encodeURIComponent` leaves `~` unescaped, so encode it explicitly as `%7E` (collision-free
  // because literal `%` is already encoded as `%25`).
  return encodeURIComponent(value).replace(/~/g, "%7E");
}

function encodeVariantKey(opts?: EtchSoundOptions): string {
  const parts: string[] = [];
  if (opts?.assetId !== undefined) parts.push(`a_${opts.assetId}`);
  if (opts?.clip) parts.push(`c_${encodeVariantValue(opts.clip)}`);
  for (const tag of opts?.tags ?? []) parts.push(`t_${encodeVariantValue(tag)}`);
  return parts.length > 0 ? parts.join("~") : "default";
}

function decodeVariantKey(encoded: string): EtchSoundOptions {
  if (!encoded || encoded === "default") return {};
  let assetId: number | undefined;
  let clip: string | undefined;
  const tags: string[] = [];
  for (const part of encoded.split("~")) {
    if (part.startsWith("a_")) {
      const parsed = Number(part.slice(2));
      if (Number.isFinite(parsed)) assetId = parsed;
    } else if (part.startsWith("c_")) {
      clip = decodeURIComponent(part.slice(2));
    } else if (part.startsWith("t_")) {
      tags.push(decodeURIComponent(part.slice(2)));
    }
  }
  return { assetId, clip, tags };
}

function matchSyntheticTail(raw: string, marker: string, suffix: string): string | null {
  // Match only synthetic prefix or resolved URL pathname — never query strings or hashes.
  const withoutQuery = raw.startsWith(marker) ? raw.split(/[?#]/, 1)[0]! : null;
  if (withoutQuery !== null && withoutQuery.endsWith(suffix)) {
    return withoutQuery.slice(marker.length, -suffix.length);
  }
  try {
    const baseOrigin =
      typeof globalThis.document === "object" && globalThis.document.baseURI
        ? globalThis.document.baseURI
        : "http://localhost/";
    const resolvedBase = new URL(baseOrigin);
    const resolved = new URL(raw, resolvedBase);
    // Never rewrite cross-origin requests into the configured Etch service (avoids forwarding credentials).
    if (resolved.origin !== resolvedBase.origin) return null;
    const pathname = resolved.pathname;
    const prefix = `/${marker}`;
    const at = pathname.indexOf(prefix);
    if (at >= 0 && pathname.endsWith(suffix)) {
      return pathname.slice(at + prefix.length, -suffix.length);
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Wraps `fetch` so synthetic `etch-sprite/...atlas.json` and `etch-sound/...wav` addresses
 * requested by ignifx resolve cleanly against an Etch API or reverse-proxy URL.
 */
export function createEtchFetch(options: EtchFetchOptions): FetchLike {
  const rawFetch = options.fetch ?? ((input: RequestInfo | URL, init?: RequestInit) => globalThis.fetch(input, init));
  const underlying = options.bulk
    ? createBulkEtchFetch({
        baseUrl: options.baseUrl,
        fetch: rawFetch,
        ...(typeof options.bulk === "object" ? options.bulk : {}),
      })
    : rawFetch;
  const absoluteBase = resolveAbsoluteBase(options.baseUrl);
  const rasterizeSvg = options.rasterizeSvg ?? true;
  const svgTimeoutMs =
    options.svgTimeoutMs !== undefined && Number.isFinite(options.svgTimeoutMs) && options.svgTimeoutMs > 0
      ? options.svgTimeoutMs
      : DEFAULT_SVG_TIMEOUT_MS;
  const svgCache = new Map<string, Promise<string | null>>();

  const getOrLoadSvg = (
    cacheKey: string,
    svgUrl: string,
    size: number,
    stripBackground: boolean,
  ): Promise<string | null> => {
    const existing = svgCache.get(cacheKey);
    if (existing) {
      svgCache.delete(cacheKey);
      svgCache.set(cacheKey, existing);
      return existing;
    }
    const controller = new AbortController();
    const pending = (async () => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const timedFetch = new Promise<Response | null>((resolve) => {
          timer = setTimeout(() => {
            controller.abort();
            resolve(null);
          }, svgTimeoutMs);
          underlying(svgUrl, { signal: controller.signal }).then(resolve, () => resolve(null));
        });
        const res = await timedFetch;
        if (!res || controller.signal.aborted || !res.ok || !(res.headers.get("Content-Type") ?? "").includes("svg")) {
          return null;
        }
        const svgText = await raceWithSignal(res.text(), controller.signal);
        if (!svgText) return null;
        return await rasterizeSvgToPngDataUrl(svgText, size, stripBackground, svgTimeoutMs, controller.signal);
      } catch {
        return null;
      } finally {
        if (timer !== undefined) clearTimeout(timer);
      }
    })();
    svgCache.set(cacheKey, pending);
    while (svgCache.size > SVG_CACHE_MAX_ENTRIES) {
      const oldest = svgCache.keys().next().value;
      if (oldest !== undefined) svgCache.delete(oldest);
    }
    void pending.then((value) => {
      if (value === null && svgCache.get(cacheKey) === pending) {
        svgCache.delete(cacheKey);
      }
    });
    return pending;
  };

  return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const raw = extractUrlString(input);
    const spriteTail = matchSyntheticTail(raw, SPRITE_MARKER, ".atlas.json");
    if (spriteTail !== null) {
      const parts = spriteTail.split("/");
      const rawName = parts[0] ?? "";
      const rawLook = parts[1] ?? "child-vivid";
      const rawSize = parts[2] ?? "256";
      const part3 = parts[3] ?? "";
      const hasBgSegment = part3 === "bg_transparent" || part3 === "bg_white";
      const background: "transparent" | "white" = part3 === "bg_white" ? "white" : "transparent";
      const rawTag = hasBgSegment ? (parts[4] ?? "") : part3;
      const name = decodeURIComponent(rawName);
      const look = decodeURIComponent(rawLook);
      const parsedSize = Number(rawSize);
      const size = Number.isFinite(parsedSize) ? Math.max(16, parsedSize) : 256;
      const tag = rawTag ? decodeURIComponent(rawTag) : undefined;
      const signal = init?.signal ?? (input instanceof Request ? input.signal : undefined);
      let image = buildSpriteUrl(absoluteBase, name, look, size, tag, background);
      if (
        rasterizeSvg &&
        !signal?.aborted &&
        typeof globalThis.document === "object" &&
        typeof globalThis.Image === "function" &&
        globalThis.document.createElement("canvas").getContext("2d", { willReadFrequently: true })
      ) {
        const cacheKey = JSON.stringify([absoluteBase, name, look, size, background, tag ?? null]);
        const svgUrl = buildSvgUrl(absoluteBase, name, look, tag, background);
        const dataUrl = await raceWithSignal(
          getOrLoadSvg(cacheKey, svgUrl, size, background === "transparent"),
          signal,
        );
        if (dataUrl && !signal?.aborted) {
          image = dataUrl;
        }
      }
      const atlas = {
        format: "ignifx.spriteatlas",
        formatVersion: 1,
        image,
        sampling: "linear",
        premultipliedAlpha: false,
        frames: [{ name: "default", x: 0, y: 0, w: size, h: size, pivot: [0.5, 0.5] }],
      };
      return new Response(JSON.stringify(atlas), { headers: { "Content-Type": "application/json" } });
    }

    const soundTail = matchSyntheticTail(raw, SOUND_MARKER, ".wav");
    if (soundTail !== null) {
      const [rawName = "", rawAction = "", rawVariant = "default"] = soundTail.split("/");
      const name = decodeURIComponent(rawName);
      const action = decodeURIComponent(rawAction);
      const variant = decodeVariantKey(rawVariant);
      const targetUrl = buildSoundUrl(absoluteBase, name, action, variant);
      if (input instanceof Request) {
        const rewritten = init ? new Request(new Request(targetUrl, input), init) : new Request(targetUrl, input);
        return underlying(rewritten);
      }
      return underlying(targetUrl, init);
    }

    const modelTail = matchSyntheticTail(raw, MODEL_MARKER, ".glb");
    if (modelTail !== null) {
      const [rawName = "", rawVariant = "-", rawDetail = "-"] = modelTail.split("/");
      const name = decodeURIComponent(rawName);
      const variant = rawVariant.startsWith("v_") ? decodeURIComponent(rawVariant.slice(2)) : undefined;
      const detail = rawDetail.startsWith("v_") ? decodeURIComponent(rawDetail.slice(2)) : undefined;
      const targetUrl = buildModelUrl(absoluteBase, name, { variant, detail });
      if (input instanceof Request) {
        const rewritten = init ? new Request(new Request(targetUrl, input), init) : new Request(targetUrl, input);
        return underlying(rewritten);
      }
      return underlying(targetUrl, init);
    }

    return underlying(input, init);
  };
}

let sharedAudioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof globalThis.window === "undefined") return null;
  const Ctor =
    globalThis.AudioContext ??
    (globalThis.window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioContext) sharedAudioContext = new Ctor();
  return sharedAudioContext;
}

const TONE_PATTERNS: Record<FallbackToneKind, { freqs: number[]; duration: number; wave: OscillatorType }> = {
  bounce: { freqs: [260, 390], duration: 0.12, wave: "sine" },
  merge: { freqs: [392, 523.25, 659.25], duration: 0.22, wave: "triangle" },
  pop: { freqs: [440, 620], duration: 0.09, wave: "sine" },
  chime: { freqs: [523.25, 783.99], duration: 0.24, wave: "triangle" },
  drop: { freqs: [300, 190], duration: 0.08, wave: "sine" },
  wiggle: { freqs: [340, 420, 360], duration: 0.14, wave: "sine" },
  celebrate: { freqs: [523.25, 659.25, 783.99, 1046.5], duration: 0.36, wave: "triangle" },
};

/**
 * Plays a gentle synthesized WebAudio tone as a graceful fallback when an Etch sound is not yet
 * approved. Safely does nothing under Node/jsdom or when no `AudioContext` is available.
 */
export function playFallbackTone(kind: FallbackToneKind, options?: { volume?: number; pitch?: number }): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === "suspended") void ctx.resume().catch(() => undefined);
  const pattern = TONE_PATTERNS[kind];
  const volume = Math.min(1, Math.max(0, options?.volume ?? 0.5)) * 0.2;
  const pitch = options?.pitch ?? 1;
  const now = ctx.currentTime;
  const step = pattern.duration / pattern.freqs.length;

  pattern.freqs.forEach((freq, index) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = pattern.wave;
    osc.frequency.setValueAtTime(freq * pitch, now + index * step);
    gain.gain.setValueAtTime(0.0001, now + index * step);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), now + index * step + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (index + 1) * step + 0.04);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + index * step);
    osc.stop(now + (index + 1) * step + 0.05);
  });
}

function getAudioService(app: App): AudioService | null {
  const candidate = (app as Partial<{ audio: AudioService }>).audio;
  return candidate && typeof candidate.playOneShot === "function" ? candidate : null;
}

/** Runtime service installed as `app.etch` by {@link etchAssets}. */
export interface EtchService {
  /** Synthetic `.atlas.json` address for an Etch picture. */
  spriteAddress(name: string, options?: EtchSpriteOptions): string;
  /** Synthetic `.glb` address for an Etch 3D model. */
  modelAddress(name: string, options?: EtchModelOptions): string;
  /** Direct picture URL (for DOM previews alongside the canvas). */
  spriteUrl(name: string, options?: EtchSpriteOptions): string;
  /** Direct 3D GLB model URL. */
  modelUrl(name: string, options?: EtchModelOptions): string;
  /** Direct 3D model still PNG preview URL. */
  modelStillUrl(name: string, options?: EtchModelStillOptions): string;
  /** Direct SVG picture URL (for crisp DOM UI images and client-side rasterization). */
  svgUrl(name: string, options?: Pick<EtchSpriteOptions, "look" | "tag" | "background">): string;
  /** Direct best-match WAV URL. */
  soundUrl(name: string, action: string, options?: EtchSoundOptions): string;
  /** Loads an Etch picture as a single-frame {@link SpriteAtlasAsset}. */
  loadSprite(name: string, options?: EtchSpriteOptions): AssetHandle<SpriteAtlasAsset>;
  /** Loads an approved Etch 3D model as a {@link ModelAsset}. */
  loadModel(name: string, options?: EtchModelOptions): AssetHandle<ModelAsset>;
  /** Loads and plays an approved Etch sound, falling back to a synthesized tone when missing. */
  playSound(name: string, action: string, options?: EtchSoundOptions): Promise<"etch" | "fallback" | "muted">;
  /** Collected asset attributions for credits UIs. */
  readonly attributions: readonly EtchAttribution[];
}

declare module "@ignifx/core" {
  interface App {
    /** Etch asset helper installed by {@link etchAssets}. */
    readonly etch: EtchService;
  }
}

/**
 * ignifx extension that exposes `app.etch` for loading 2D sprites and playing per-action sounds
 * from a strata-etch library (with graceful WebAudio tone fallback).
 */
export const etchAssets: (options: EtchAssetsOptions) => Extension = defineExtension<EtchAssetsOptions>((options) => {
  if (!options) {
    throw new Error("etchAssets requires options with baseUrl.");
  }
  const baseUrl = trimTrailingSlash(options.baseUrl);
  const defaultLook = options.defaultLook ?? "child-vivid";
  const defaultSize = options.defaultSize ?? 256;
  const isMuted = options.isMuted ?? (() => false);

  return {
    name: "strata/etch-assets",
    version: "1.0.0",
    engine: ">=0.1.0 <1.0.0",
    requires: ["@ignifx/core"],
    register(ctx: ExtensionContext): void {
      const app = ctx.app;
      const recorded: EtchAttribution[] = [];
      const seenAttr = new Set<string>();
      const handles: AssetHandle<unknown>[] = [];
      const soundHandles = new Map<string, AssetHandle<AudioClip>>();
      const missingUntil = new Map<string, number>();
      const MISSING_RETRY_MS = 30_000;
      let disposed = false;

      const isCurrentlyMuted = () => {
        if (isMuted()) return true;
        const audio = getAudioService(app) as Partial<{ masterVolume: number }> | null;
        return typeof audio?.masterVolume === "number" && audio.masterVolume === 0;
      };

      const record = (entry: EtchAttribution) => {
        const key = `${entry.name}::${entry.action ?? ""}`;
        if (seenAttr.has(key)) return;
        seenAttr.add(key);
        recorded.push(entry);
      };

      const spriteAddress = (name: string, opts?: EtchSpriteOptions) => {
        const look = opts?.look ?? defaultLook;
        const size = opts?.size ?? defaultSize;
        const bgSegment = opts?.background === "white" ? "bg_white" : "bg_transparent";
        const tagPart = opts?.tag ? `/${encodeURIComponent(opts.tag)}` : "";
        return `${SPRITE_MARKER}${encodeURIComponent(name)}/${encodeURIComponent(look)}/${size}/${bgSegment}${tagPart}.atlas.json`;
      };

      const soundAddress = (name: string, action: string, opts?: EtchSoundOptions) =>
        `${SOUND_MARKER}${encodeURIComponent(name)}/${encodeURIComponent(action)}/${encodeVariantKey(opts)}.wav`;

      const modelAddress = (name: string, opts?: EtchModelOptions) => {
        assertModelName(name);
        const variantPart = opts?.variant !== undefined ? `v_${encodeURIComponent(opts.variant)}` : "-";
        const detailPart = opts?.detail !== undefined ? `v_${encodeURIComponent(opts.detail)}` : "-";
        return `${MODEL_MARKER}${encodeURIComponent(name)}/${variantPart}/${detailPart}.glb`;
      };

      const service: EtchService = {
        spriteAddress,
        modelAddress,
        spriteUrl: (name, opts) =>
          buildSpriteUrl(
            baseUrl,
            name,
            opts?.look ?? defaultLook,
            opts?.size ?? defaultSize,
            opts?.tag,
            opts?.background ?? "transparent",
          ),
        modelUrl: (name, opts) => buildModelUrl(baseUrl, name, opts),
        modelStillUrl: (name, opts) => buildModelStillUrl(baseUrl, name, opts),
        svgUrl: (name, opts) =>
          buildSvgUrl(baseUrl, name, opts?.look ?? defaultLook, opts?.tag, opts?.background ?? "transparent"),
        soundUrl: (name, action, opts) => buildSoundUrl(baseUrl, name, action, opts),
        loadSprite(name, opts) {
          record({ name });
          const handle = app.assets.load<SpriteAtlasAsset>(spriteAddress(name, opts), {
            type: SpriteAtlasAsset.assetType,
          });
          handles.push(handle);
          return handle;
        },
        loadModel(name, opts) {
          record({ name });
          const handle = app.assets.load<ModelAsset>(modelAddress(name, opts), {
            type: ModelAsset.assetType,
          });
          handles.push(handle);
          return handle;
        },
        async playSound(name, action, opts) {
          if (disposed || isCurrentlyMuted()) return "muted";
          const fallback = opts?.fallback ?? "pop";
          const volume = opts?.volume ?? 0.85;
          const pitch = opts?.pitch ?? 1;
          record({ name, action });
          const address = soundAddress(name, action, opts);
          const audioService = getAudioService(app);
          const retryAt = missingUntil.get(address);
          if (!audioService || (retryAt !== undefined && Date.now() < retryAt)) {
            if (!app.isHeadless && !disposed && !isCurrentlyMuted()) playFallbackTone(fallback, { volume, pitch });
            return disposed || isCurrentlyMuted() ? "muted" : "fallback";
          }
          if (retryAt !== undefined) missingUntil.delete(address);
          let handle = soundHandles.get(address);
          if (!handle) {
            handle = app.assets.load<AudioClip>(address, { type: AudioClip.assetType });
            soundHandles.set(address, handle);
            handles.push(handle);
          }
          try {
            const clip = await handle.promise;
            if (disposed || isCurrentlyMuted()) return "muted";
            audioService.playOneShot(clip, { bus: opts?.bus ?? "SFX", volume, pitch });
            return "etch";
          } catch {
            if (disposed) return "muted";
            missingUntil.set(address, Date.now() + MISSING_RETRY_MS);
            if (soundHandles.get(address) === handle) {
              soundHandles.delete(address);
              handle.release();
            }
            if (isCurrentlyMuted()) return "muted";
            if (!app.isHeadless) playFallbackTone(fallback, { volume, pitch });
            return "fallback";
          }
        },
        get attributions() {
          return recorded;
        },
      };

      ctx.registerService(ETCH_SERVICE_KEY, service);
      ctx.defineAppProperty("etch", () => service);
      ctx.onDispose(() => {
        disposed = true;
        for (const handle of handles) {
          handle.release();
        }
        handles.length = 0;
        soundHandles.clear();
        missingUntil.clear();
      });
    },
  };
});
