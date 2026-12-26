import { twoD } from "@ignifx/2d";
import { audio } from "@ignifx/audio";
import { createApp } from "@ignifx/core";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { createEtchFetch, etchAssets, playFallbackTone, stripSvgBackground } from "../../src/game/etch";
import { server } from "../utils/server";

afterEach(() => {
  vi.unstubAllGlobals();
});

function silentWav(): Uint8Array {
  const dataBytes = 1600;
  const buf = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buf);
  const write = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i += 1) view.setUint8(offset + i, s.charCodeAt(i));
  };
  write(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  write(8, "WAVE");
  write(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 8000, true);
  view.setUint32(28, 16000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, "data");
  view.setUint32(40, dataBytes, true);
  return new Uint8Array(buf);
}

describe("etchAssets and createEtchFetch", () => {
  it("loads synthetic Etch sprite atlases, plays approved WAVs and falls back on 404 in headless ignifx", async () => {
    const requested: string[] = [];
    server.use(
      http.get("*/api/etch/v1/sounds/best.wav", ({ request }) => {
        requested.push(request.url);
        const name = new URL(request.url).searchParams.get("name");
        if (name === "cat") {
          return new HttpResponse(silentWav(), { headers: { "Content-Type": "audio/wav" } });
        }
        return new HttpResponse(null, { status: 404 });
      }),
    );

    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));

    let muted = false;
    const app = await createApp({
      headless: true,
      logLevel: "error",
      extensions: [twoD(), audio(), etchAssets({ baseUrl: "/api/etch", isMuted: () => muted })],
      fetch: createEtchFetch({ baseUrl: "/api/etch" }),
    });

    const origin = window.location.origin;
    const catHandle = app.etch.loadSprite("cat", { size: 128, tag: "happy" });
    const atlas = await catHandle.promise;
    expect(atlas.frameCount).toBe(1);
    expect(atlas.definition.image).toBe(
      `${origin}/api/etch/v1/pictures/cat?look=child-vivid&format=png&background=transparent&size=128&tag=happy`,
    );
    expect(app.etch.spriteUrl("cat")).toBe(
      "/api/etch/v1/pictures/cat?look=child-vivid&format=png&background=transparent&size=256",
    );
    expect(app.etch.spriteUrl("cat", { background: "white" })).toBe(
      "/api/etch/v1/pictures/cat?look=child-vivid&format=png&background=white&size=256",
    );
    expect(app.etch.spriteAddress("cat", { background: "white", tag: "happy" })).toBe(
      "etch-sprite/cat/child-vivid/256/bg_white/happy.atlas.json",
    );
    const whiteAtlas = await app.etch.loadSprite("cat", { size: 64, background: "white" }).promise;
    expect(whiteAtlas.definition.image).toBe(
      `${origin}/api/etch/v1/pictures/cat?look=child-vivid&format=png&background=white&size=64`,
    );
    expect(app.etch.svgUrl("cat")).toBe("/api/etch/v1/pictures/cat?look=child-vivid&format=svg&background=transparent");
    expect(app.etch.svgUrl("cat", { tag: "happy", background: "white" })).toBe(
      "/api/etch/v1/pictures/cat?look=child-vivid&format=svg&background=white&tag=happy",
    );
    expect(app.etch.soundUrl("cat", "meow", { assetId: 3, clip: "idle", tags: ["soft"] })).toBe(
      "/api/etch/v1/sounds/best.wav?name=cat&action=meow&asset_id=3&clip=idle&tag=soft",
    );

    expect(await app.etch.playSound("cat", "meow", { assetId: 3, clip: "idle", tags: ["soft"] })).toBe("etch");
    expect(requested[0]).toBe(
      `${origin}/api/etch/v1/sounds/best.wav?name=cat&action=meow&asset_id=3&clip=idle&tag=soft`,
    );

    // Missing sound caches the miss and returns fallback without crashing.
    expect(await app.etch.playSound("mouse", "squeak", { fallback: "bounce" })).toBe("fallback");
    expect(await app.etch.playSound("mouse", "squeak", { fallback: "bounce" })).toBe("fallback");
    expect(app.etch.attributions).toEqual([
      { name: "cat" },
      { name: "cat", action: "meow" },
      { name: "mouse", action: "squeak" },
    ]);

    muted = true;
    expect(await app.etch.playSound("cat", "meow")).toBe("muted");

    // Safe no-op in jsdom where AudioContext is absent.
    expect(() => playFallbackTone("merge")).not.toThrow();

    app.dispose();
  });

  it("passes non-Etch requests through untouched, including query strings containing markers", async () => {
    server.use(
      http.get("http://localhost/other.json", () => HttpResponse.json({ ok: true })),
      http.get("http://localhost/data", () => HttpResponse.json({ passed: true })),
    );
    const fetcher = createEtchFetch({ baseUrl: "/api/etch" });
    const res = await fetcher("http://localhost/other.json");
    expect(await res.json()).toEqual({ ok: true });
    const withQuery = await fetcher("http://localhost/data?next=etch-sprite/cat/child-vivid/256.atlas.json");
    expect(await withQuery.json()).toEqual({ passed: true });
  });

  it("escapes ~ in clip/tags and preserves Request options when rewriting sound URLs", async () => {
    let seenUrl = "";
    let seenAuth = "";
    const fetcher = createEtchFetch({
      baseUrl: "/api/etch",
      fetch: (input) => {
        const req = input instanceof Request ? input : new Request(input);
        seenUrl = req.url;
        seenAuth = req.headers.get("Authorization") ?? "";
        return Promise.resolve(new Response(null, { status: 204 }));
      },
    });
    const encoded = `etch-sound/cat/meow/c_${encodeURIComponent("idle~t_loud").replace(/~/g, "%7E")}~t_${encodeURIComponent("a~b").replace(/~/g, "%7E")}.wav`;
    await fetcher(new Request(`${window.location.origin}/${encoded}`, { headers: { Authorization: "Bearer tok" } }));
    const parsed = new URL(seenUrl);
    expect(parsed.searchParams.get("clip")).toBe("idle~t_loud");
    expect(parsed.searchParams.getAll("tag")).toEqual(["a~b"]);
    expect(seenAuth).toBe("Bearer tok");
  });

  it("respects app.audio.masterVolume mute state", async () => {
    server.use(
      http.get(
        "*/api/etch/v1/sounds/best.wav",
        () => new HttpResponse(silentWav(), { headers: { "Content-Type": "audio/wav" } }),
      ),
    );
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    const app = await createApp({
      headless: true,
      logLevel: "error",
      extensions: [twoD(), audio(), etchAssets({ baseUrl: "/api/etch" })],
      fetch: createEtchFetch({ baseUrl: "/api/etch" }),
    });
    app.audio.masterVolume = 0;
    expect(await app.etch.playSound("cat", "meow")).toBe("muted");
    app.dispose();
  });

  it("rewrites synthetic 3D GLB model addresses and exposes model URLs and loadModel", async () => {
    let seenUrl = "";
    let seenAuth = "";
    const fetcher = createEtchFetch({
      baseUrl: "/api/etch",
      fetch: (input) => {
        const req = input instanceof Request ? input : new Request(input);
        seenUrl = req.url;
        seenAuth = req.headers.get("Authorization") ?? "";
        return Promise.resolve(new Response(new Uint8Array([1, 2, 3, 4]), { status: 200 }));
      },
    });
    const origin = window.location.origin;
    await fetcher(
      new Request(`${origin}/etch-model/chest%20of%20drawers/v_oak/v_low.glb`, {
        headers: { Authorization: "Bearer m" },
      }),
    );
    expect(seenUrl).toBe(`${origin}/api/etch/v1/models/chest%20of%20drawers/model.glb?variant=oak&detail=low`);
    expect(seenAuth).toBe("Bearer m");

    await fetcher(`${origin}/etch-model/chair/-/-.glb`);
    expect(seenUrl).toBe(`${origin}/api/etch/v1/models/chair/model.glb`);

    await fetcher(`${origin}/etch-model/chair/v_default/v_default.glb`);
    expect(seenUrl).toBe(`${origin}/api/etch/v1/models/chair/model.glb?variant=default&detail=default`);

    // Cross-origin URLs matching pathname must never be rewritten onto Etch (avoid forwarding Authorization).
    await fetcher(
      new Request("https://other.example/etch-model/chair/-/-.glb", { headers: { Authorization: "Bearer ext" } }),
    );
    expect(seenUrl).toBe("https://other.example/etch-model/chair/-/-.glb");
    expect(seenAuth).toBe("Bearer ext");

    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    const app = await createApp({
      headless: true,
      logLevel: "error",
      extensions: [twoD(), audio(), etchAssets({ baseUrl: "/api/etch" })],
      fetch: fetcher,
    });
    expect(() => app.etch.modelAddress("..")).toThrow(/Invalid Etch model name/);
    expect(() => app.etch.modelUrl(".")).toThrow(/Invalid Etch model name/);
    expect(() => app.etch.modelStillUrl("..")).toThrow(/Invalid Etch model name/);
    expect(app.etch.modelAddress("chair")).toBe("etch-model/chair/-/-.glb");
    expect(app.etch.modelAddress("dog", { variant: "default" })).toBe("etch-model/dog/v_default/-.glb");
    expect(app.etch.modelAddress("dog", { variant: "pug", detail: "low" })).toBe("etch-model/dog/v_pug/v_low.glb");
    expect(app.etch.modelUrl("dog", { variant: "pug" })).toBe("/api/etch/v1/models/dog/model.glb?variant=pug");
    expect(app.etch.modelStillUrl("dog", { variant: "pug", look: "flat", size: 256, detail: "low" })).toBe(
      "/api/etch/v1/models/dog/still.png?look=flat&detail=low&variant=pug&size=256",
    );
    const handle = app.etch.loadModel("chair");
    const asset = await handle.promise;
    expect(asset.sourceBytes?.byteLength).toBe(4);
    expect(app.etch.attributions).toEqual([{ name: "chair" }]);
    app.dispose();
  });

  it("strips full-canvas background rects without touching foreground rects", () => {
    const flagged =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect data-bg="1" width="512" height="512" fill="#fff"/><circle cx="256" cy="256" r="50"/></svg>';
    expect(stripSvgBackground(flagged)).not.toContain("data-bg");
    expect(stripSvgBackground(flagged)).toContain("<circle");

    const fullBox =
      '<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#f1f8ff"></rect><path d="M0 0"/></svg>';
    expect(stripSvgBackground(fullBox)).not.toContain("<rect");

    const pct =
      '<svg xmlns="http://www.w3.org/2000/svg" width="100px" height="100px"><rect x="0" y="0" width="100%" height="100%" fill="#fff"/><path d="M0 0"/></svg>';
    expect(stripSvgBackground(pct)).not.toContain("<rect");

    const shiftedViewBox =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-32 -32 64 64"><rect x="-32" y="-32" width="64" height="64" fill="#fff"/><circle r="10"/></svg>';
    expect(stripSvgBackground(shiftedViewBox)).not.toContain("<rect");

    for (const kept of [
      "not-svg",
      '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><circle cx="32" cy="32" r="10"/></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect x="4" width="64" height="64" fill="#fff"/></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect x="25%" width="64" height="64" fill="#fff"/></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" rx="10%" fill="#fff"/></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" rx="8" fill="#fff"/></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" stroke="#000" fill="#fff"/></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" transform="scale(.5)" fill="#fff"/></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" style="stroke:#000;fill:#fff"/></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" style="transform:scale(.5);fill:#fff"/></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-32 -32 64 64"><rect x="0" y="0" width="64" height="64" fill="#fff"/></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="64"><rect width="16" height="64" fill="#fff"/></svg>',
    ]) {
      expect(stripSvgBackground(kept)).toBe(kept);
    }
  });

  it("rasterizes SVG sprites to transparent PNG data URLs, caches them, and falls back gracefully", async () => {
    const clearRect = vi.fn();
    const drawImage = vi.fn();
    const getContext = vi.fn(() => ({ clearRect, drawImage }));
    let dataUrlValue = "data:image/png;base64,RASTERIZED";
    const origCreateElement = document.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation(((tag: string) => {
      const el = origCreateElement(tag);
      if (tag === "canvas") {
        Object.defineProperty(el, "getContext", {
          value: getContext,
          configurable: true,
        });
        Object.defineProperty(el, "toDataURL", {
          value: () => dataUrlValue,
          configurable: true,
        });
      }
      return el;
    }) as typeof document.createElement);

    let failImage = false;
    class FakeImage {
      naturalWidth = 100;
      naturalHeight = 50;
      width = 100;
      height = 50;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        queueMicrotask(() => {
          if (failImage) this.onerror?.();
          else this.onload?.();
        });
      }
    }
    vi.stubGlobal("Image", FakeImage);

    const svgCalls: string[] = [];
    let mode: "svg" | "png" | "404" = "svg";
    const fetcher = createEtchFetch({
      baseUrl: "/api/etch",
      fetch: (input) => {
        svgCalls.push(typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url);
        if (mode === "404") return Promise.resolve(new Response(null, { status: 404 }));
        if (mode === "png") {
          return Promise.resolve(new Response(new Uint8Array([1, 2, 3]), { headers: { "Content-Type": "image/png" } }));
        }
        return Promise.resolve(
          new Response(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50"><rect data-bg="1" width="100" height="50" fill="#fff"/></svg>',
            { headers: { "Content-Type": "image/svg+xml" } },
          ),
        );
      },
    });

    const first = (await (await fetcher("etch-sprite/sheep/child-vivid/128.atlas.json")).json()) as { image: string };
    expect(first.image).toBe("data:image/png;base64,RASTERIZED");
    expect(getContext).toHaveBeenNthCalledWith(1, "2d", { willReadFrequently: true });
    expect(getContext).toHaveBeenNthCalledWith(2, "2d", { willReadFrequently: true });
    expect(svgCalls).toHaveLength(1);
    expect(svgCalls[0]).toContain("format=svg&background=transparent");
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 32, 128, 64);

    // Second request hits the in-memory raster cache.
    const second = (await (await fetcher("etch-sprite/sheep/child-vivid/128.atlas.json")).json()) as { image: string };
    expect(second.image).toBe("data:image/png;base64,RASTERIZED");
    expect(svgCalls).toHaveLength(1);

    // Distinct name/tag splits with "|" do not collide in the cache, and white retains background=white.
    await fetcher(
      `etch-sprite/${encodeURIComponent("cat")}/child-vivid/128/bg_transparent/${encodeURIComponent("x|child-vivid|128|happy")}.atlas.json`,
    );
    await fetcher(
      `etch-sprite/${encodeURIComponent("cat|child-vivid|128|x")}/child-vivid/128/bg_transparent/happy.atlas.json`,
    );
    expect(svgCalls).toHaveLength(3);
    await fetcher("etch-sprite/sheep/child-vivid/128/bg_white.atlas.json");
    expect(svgCalls[3]).toContain("background=white");

    // Aborted request passes the signal and does not populate the cache.
    const ac = new AbortController();
    ac.abort();
    const aborted = (await (
      await fetcher("etch-sprite/aborted/child-vivid/128.atlas.json", { signal: ac.signal })
    ).json()) as { image: string };
    expect(aborted.image).toContain("format=png&background=transparent&size=128");
    expect(svgCalls).toHaveLength(4);

    // Empty "data:," canvas output falls back to the server PNG URL instead of caching.
    dataUrlValue = "data:,";
    const badDataUrl = (await (await fetcher("etch-sprite/huge/child-vivid/Infinity.atlas.json")).json()) as {
      image: string;
    };
    expect(badDataUrl.image).toContain("format=png&background=transparent&size=256");
    dataUrlValue = "data:image/png;base64,RASTERIZED";

    // Image decode failure falls back cleanly to the server PNG URL.
    failImage = true;
    const badImg = (await (await fetcher("etch-sprite/bad/child-vivid/128.atlas.json")).json()) as { image: string };
    expect(badImg.image).toContain("format=png&background=transparent&size=128");

    // Non-SVG content type and 404 fall back cleanly.
    failImage = false;
    mode = "png";
    const nonSvg = (await (await fetcher("etch-sprite/png/child-vivid/128.atlas.json")).json()) as { image: string };
    expect(nonSvg.image).toContain("format=png&background=transparent&size=128");

    mode = "404";
    const missing = (await (await fetcher("etch-sprite/missing/child-vivid/128.atlas.json")).json()) as {
      image: string;
    };
    expect(missing.image).toContain("format=png&background=transparent&size=128");

    // Disabling rasterization skips SVG fetches entirely (counted directly on the disabled fetcher).
    let directFetchCount = 0;
    const direct = createEtchFetch({
      baseUrl: "/api/etch",
      rasterizeSvg: false,
      fetch: () => {
        directFetchCount += 1;
        return Promise.reject(new Error("should not fetch"));
      },
    });
    const raw = (await (await direct("etch-sprite/frog/child-vivid/256.atlas.json")).json()) as { image: string };
    expect(raw.image).toContain("format=png&background=transparent&size=256");
    expect(directFetchCount).toBe(0);

    // Concurrent requests share one in-flight fetch; stalled SVG fetches time out to PNG fallback.
    let slowCount = 0;
    const slowFetcher = createEtchFetch({
      baseUrl: "/api/etch",
      svgTimeoutMs: 25,
      fetch: () => {
        slowCount += 1;
        return new Promise<Response>(() => undefined);
      },
    });
    const [r1, r2] = await Promise.all([
      slowFetcher("etch-sprite/snail/child-vivid/128.atlas.json").then((r) => r.json() as Promise<{ image: string }>),
      slowFetcher("etch-sprite/snail/child-vivid/128.atlas.json").then((r) => r.json() as Promise<{ image: string }>),
    ]);
    expect(slowCount).toBe(1);
    expect(r1.image).toContain("format=png&background=transparent&size=128");
    expect(r2.image).toContain("format=png&background=transparent&size=128");

    // Stalled SVG body read (`res.text()`) also times out to PNG fallback and is not cached.
    let stalledBodyCount = 0;
    const stalledBodyFetcher = createEtchFetch({
      baseUrl: "/api/etch",
      svgTimeoutMs: 25,
      fetch: () => {
        stalledBodyCount += 1;
        return Promise.resolve({
          ok: true,
          headers: new Headers({ "Content-Type": "image/svg+xml" }),
          text: () => new Promise<string>(() => undefined),
        } as unknown as Response);
      },
    });
    const b1 = (await (await stalledBodyFetcher("etch-sprite/turtle/child-vivid/128.atlas.json")).json()) as {
      image: string;
    };
    const b2 = (await (await stalledBodyFetcher("etch-sprite/turtle/child-vivid/128.atlas.json")).json()) as {
      image: string;
    };
    expect(b1.image).toContain("format=png&background=transparent&size=128");
    expect(b2.image).toContain("format=png&background=transparent&size=128");
    expect(stalledBodyCount).toBe(2);
  });
});
