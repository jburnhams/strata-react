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
    expect(atlas.definition.image).toBe(`${origin}/api/etch/v1/pictures/cat.png?look=child-vivid&size=128&tag=happy`);
    expect(app.etch.spriteUrl("cat")).toBe("/api/etch/v1/pictures/cat.png?look=child-vivid&size=256");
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

  it("passes non-Etch requests through untouched", async () => {
    server.use(http.get("http://localhost/other.json", () => HttpResponse.json({ ok: true })));
    const fetcher = createEtchFetch({ baseUrl: "/api/etch" });
    const res = await fetcher("http://localhost/other.json");
    expect(await res.json()).toEqual({ ok: true });
  });
});
