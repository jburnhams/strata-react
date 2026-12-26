import { twoD } from "@ignifx/2d";
import { audio } from "@ignifx/audio";
import { createApp } from "@ignifx/core";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { createEtchFetch, etchAssets, playFallbackTone } from "../../src/game/etch";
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
      `${origin}/api/etch/v1/pictures/cat?look=child-vivid&format=png&size=128&tag=happy`,
    );
    expect(app.etch.spriteUrl("cat")).toBe("/api/etch/v1/pictures/cat?look=child-vivid&format=png&size=256");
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
});
