import { describe, expect, it, vi } from "vite-plus/test";
import {
  BUNDLE_MAGIC,
  BUNDLE_MEDIA_TYPE,
  BUNDLE_VERSION,
  createBulkEtchFetch,
  createEtchFetch,
  isBundleableEtchPath,
  packBundle,
  unpackBundle,
} from "../../src/game";

const enc = new TextEncoder();
const dec = new TextDecoder();

function makeFrame(headerBytes: Uint8Array, payload = new Uint8Array(0)): ArrayBuffer {
  const out = new Uint8Array(8 + headerBytes.byteLength + payload.byteLength);
  const view = new DataView(out.buffer);
  for (let i = 0; i < 4; i += 1) out[i] = BUNDLE_MAGIC.charCodeAt(i);
  view.setUint32(4, headerBytes.byteLength, false);
  out.set(headerBytes, 8);
  out.set(payload, 8 + headerBytes.byteLength);
  return out.buffer;
}

describe("bundle codec", () => {
  it("round-trips binary entries with mixed statuses and headers", () => {
    const packed = packBundle([
      {
        path: "/api/v1/models/fox/model.glb?variant=shopper",
        status: 200,
        contentType: "model/gltf-binary",
        body: new Uint8Array([0x67, 0x6c, 0x54, 0x46]),
        headers: { "X-Etch-Sha256": "abc" },
      },
      {
        path: "/api/v1/models/missing/model.glb",
        status: 404,
        contentType: "application/json",
        body: enc.encode('{"detail":"missing"}'),
      },
    ]);
    const unpacked = unpackBundle(packed);
    expect(unpacked).toHaveLength(2);
    expect(unpacked[0]!.headers).toEqual({ "X-Etch-Sha256": "abc" });
    expect([...unpacked[0]!.body]).toEqual([0x67, 0x6c, 0x54, 0x46]);
    expect(unpacked[1]!.status).toBe(404);
    expect(dec.decode(unpacked[1]!.body)).toBe('{"detail":"missing"}');
  });

  it("rejects invalid statuses (including 1xx) and malformed frames", () => {
    expect(() =>
      packBundle([{ path: "/api/v1/a", status: 101, contentType: "text/plain", body: new Uint8Array() }]),
    ).toThrow(/Invalid HTTP status/);
    expect(() => unpackBundle(new ArrayBuffer(4))).toThrow(/truncated/);
    expect(() => unpackBundle(enc.encode("NOPE0000").buffer)).toThrow(/magic/);
    const badLen = new Uint8Array(10);
    for (let i = 0; i < 4; i += 1) badLen[i] = BUNDLE_MAGIC.charCodeAt(i);
    new DataView(badLen.buffer).setUint32(4, 50, false);
    expect(() => unpackBundle(badLen.buffer)).toThrow(/header length/);
    expect(() => unpackBundle(makeFrame(enc.encode("{bad")))).toThrow(/JSON/);
    expect(() => unpackBundle(makeFrame(enc.encode("[]")))).toThrow(/object/);
    expect(() => unpackBundle(makeFrame(enc.encode(JSON.stringify({ version: 2, items: [] }))))).toThrow(/version/);
    expect(() => unpackBundle(makeFrame(enc.encode(JSON.stringify({ version: BUNDLE_VERSION, items: {} }))))).toThrow(
      /list/,
    );
    expect(() => unpackBundle(makeFrame(enc.encode(JSON.stringify({ version: BUNDLE_VERSION, items: [1] }))))).toThrow(
      /object/,
    );
    const badItem = (patch: Record<string, unknown>) =>
      makeFrame(
        enc.encode(
          JSON.stringify({
            version: BUNDLE_VERSION,
            items: [{ path: "/a", status: 200, content_type: "x", offset: 0, length: 0, headers: {}, ...patch }],
          }),
        ),
        new Uint8Array([1, 2]),
      );
    expect(() => unpackBundle(badItem({ path: "" }))).toThrow(/path/);
    expect(() => unpackBundle(badItem({ status: 100 }))).toThrow(/status/);
    expect(() => unpackBundle(badItem({ status: 999 }))).toThrow(/status/);
    expect(() => unpackBundle(badItem({ content_type: 1 }))).toThrow(/content_type/);
    expect(() => unpackBundle(badItem({ offset: -1 }))).toThrow(/offset/);
    expect(() => unpackBundle(badItem({ length: 1.5 }))).toThrow(/length/);
    expect(() => unpackBundle(badItem({ offset: 1, length: 3 }))).toThrow(/exceeds payload/);
    expect(() => unpackBundle(badItem({ headers: [] }))).toThrow(/headers/);
    expect(() => unpackBundle(badItem({ headers: { a: 1 } }))).toThrow(/headers/);
  });

  it("matches the read-only Etch binary asset allowlist", () => {
    expect(isBundleableEtchPath("/api/v1/models/fox/model.glb?variant=shopper")).toBe(true);
    expect(isBundleableEtchPath("/api/v1/models/fox/still.png")).toBe(true);
    expect(isBundleableEtchPath("/api/v1/instances/42/model.glb")).toBe(true);
    expect(isBundleableEtchPath("/api/v1/concepts/7/still.png")).toBe(true);
    expect(isBundleableEtchPath("/api/v1/sounds/best.wav?name=fox&action=cheer")).toBe(true);
    expect(isBundleableEtchPath("/api/v1/sounds/9.wav")).toBe(true);
    expect(isBundleableEtchPath("/api/v1/pictures/cat?format=svg")).toBe(true);
    expect(isBundleableEtchPath("/api/v1/picture?name=cat")).toBe(true);
    expect(isBundleableEtchPath("/api/v1/canopy.png?leaf=oak")).toBe(true);
    expect(isBundleableEtchPath("/api/v1/pictures/cat/meta")).toBe(false);
    expect(isBundleableEtchPath("/api/v1/models/fox/meta")).toBe(false);
    expect(isBundleableEtchPath("/api/v1/models/../secret")).toBe(false);
    expect(isBundleableEtchPath("/api/v1/models/fox\n/model.glb")).toBe(false);
    expect(isBundleableEtchPath("/api/models/1/model.glb")).toBe(false);
  });
});

describe("createBulkEtchFetch", () => {
  it("coalesces concurrent GETs, dedupes #inst hashes, preserves headers and null-body statuses, and bypasses caller-specific options", async () => {
    const calls: { url: string; method: string; body?: string }[] = [];
    const baseFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const method = (init?.method ?? "GET").toUpperCase();
      calls.push({ url, method, body: typeof init?.body === "string" ? init.body : undefined });
      if (method === "POST" && url.endsWith("/v1/bundle")) {
        const { paths } = JSON.parse(String(init?.body)) as { paths: string[] };
        const buf = packBundle(
          paths.map((p) => {
            if (p.includes("missing")) {
              return { path: p, status: 404, contentType: "application/json", body: enc.encode("{}") };
            }
            if (p.includes("notmod")) {
              return { path: p, status: 304, contentType: "", body: new Uint8Array(0) };
            }
            return {
              path: p,
              status: 200,
              contentType: "model/gltf-binary",
              body: new Uint8Array([1, 2, 3, 4]),
              headers: { "X-Etch-Sha256": "deadbeef" },
            };
          }),
        );
        return new Response(buf, { status: 200, headers: { "Content-Type": BUNDLE_MEDIA_TYPE } });
      }
      return new Response("direct", { status: 200 });
    });

    const bulk = createBulkEtchFetch({ baseUrl: "/api/etch", fetch: baseFetch, batchWindowMs: 5 });
    const [a, b, c, notMod, nonBundle, postRes, authRes, noCacheRes] = await Promise.all([
      bulk("/api/etch/v1/models/fox/model.glb#inst=1"),
      bulk("/api/etch/v1/models/fox/model.glb#inst=2"),
      bulk("/api/etch/v1/models/missing/model.glb"),
      bulk("/api/etch/v1/models/notmod/model.glb"),
      bulk("/api/etch/v1/models/fox/meta"),
      bulk("/api/etch/v1/other", { method: "POST" }),
      bulk("/api/etch/v1/models/fox/model.glb", { headers: { Authorization: "Bearer secret" } }),
      bulk("/api/etch/v1/models/fox/model.glb", { cache: "no-store" }),
    ]);

    expect(calls.filter((x) => x.method === "POST" && x.url.endsWith("/v1/bundle"))).toHaveLength(1);
    const bundleCall = calls.find((x) => x.url.endsWith("/v1/bundle"))!;
    expect(JSON.parse(bundleCall.body!)).toEqual({
      paths: ["/api/v1/models/fox/model.glb", "/api/v1/models/missing/model.glb", "/api/v1/models/notmod/model.glb"],
    });
    expect(a.headers.get("X-Etch-Sha256")).toBe("deadbeef");
    expect(notMod.status).toBe(304);
    expect(await notMod.arrayBuffer()).toHaveProperty("byteLength", 0);
    expect(nonBundle.status).toBe(200);
    expect(postRes.status).toBe(200);
    expect(await authRes.text()).toBe("direct");
    expect(await noCacheRes.text()).toBe("direct");
    expect(c.status).toBe(404);

    const bytesA = new Uint8Array(await a.arrayBuffer());
    bytesA[0] = 99;
    expect([...new Uint8Array(await b.arrayBuffer())]).toEqual([1, 2, 3, 4]);
    const hit = await bulk("/api/etch/v1/models/fox/model.glb#inst=3");
    expect([...new Uint8Array(await hit.arrayBuffer())]).toEqual([1, 2, 3, 4]);
    expect(calls.filter((x) => x.url.endsWith("/v1/bundle"))).toHaveLength(1);
  });

  it("handles AbortSignal per caller without cancelling shared batch", async () => {
    const baseFetch = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const { paths } = JSON.parse(String(init?.body)) as { paths: string[] };
      await new Promise((r) => setTimeout(r, 15));
      return new Response(
        packBundle(paths.map((p) => ({ path: p, status: 200, contentType: "audio/wav", body: new Uint8Array([9]) }))),
        { headers: { "Content-Type": BUNDLE_MEDIA_TYPE } },
      );
    });
    const bulk = createBulkEtchFetch({ baseUrl: "/api/etch", fetch: baseFetch, batchWindowMs: 2 });
    const ac = new AbortController();
    const abortedPromise = bulk("/api/etch/v1/sounds/1.wav", { signal: ac.signal });
    const keptPromise = bulk("/api/etch/v1/sounds/2.wav");
    ac.abort();
    await expect(abortedPromise).rejects.toThrow(/abort/i);
    expect((await keptPromise).status).toBe(200);
    await expect(bulk("/api/etch/v1/sounds/3.wav", { signal: ac.signal })).rejects.toThrow(/abort/i);
  });

  it.each([404, 405, 501])("falls back to bounded individual GETs when /v1/bundle returns %i", async (status) => {
    let active = 0;
    let peak = 0;
    let bundleCalls = 0;
    let failFive = true;
    const baseFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if ((init?.method ?? "GET").toUpperCase() === "POST") {
        bundleCalls += 1;
        return new Response(null, { status });
      }
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 10));
      active -= 1;
      if (url.endsWith("5.wav") && failFive) {
        failFive = false;
        return new Response("boom", { status: 503 });
      }
      return new Response(new Uint8Array([7]), { status: 200, headers: { "Content-Type": "audio/wav" } });
    });

    const bulk = createBulkEtchFetch({
      baseUrl: "/api/etch",
      fetch: baseFetch,
      batchWindowMs: 2,
      fallbackConcurrency: 2,
    });
    const results = await Promise.all([1, 2, 3, 4, 5].map((i) => bulk(`/api/etch/v1/sounds/${i}.wav`)));
    expect(bundleCalls).toBe(1);
    expect(peak).toBeLessThanOrEqual(2);
    expect(results[4]!.status).toBe(503);
    expect((await bulk("/api/etch/v1/sounds/5.wav")).status).toBe(200);
    bulk.clear();
    await bulk.prefetch(["/api/etch/v1/sounds/6.wav"]);
    expect(bundleCalls).toBe(2);
  });

  it("isolates clear() from pending and in-flight requests and enforces LRU cache bounds", async () => {
    const postBodies: string[][] = [];
    let releaseFirst!: () => void;
    const firstGate = new Promise<void>((r) => {
      releaseFirst = r;
    });
    let callIdx = 0;
    const baseFetch = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const { paths } = JSON.parse(String(init?.body)) as { paths: string[] };
      postBodies.push(paths);
      callIdx += 1;
      if (callIdx === 1) {
        await firstGate;
        return new Response(null, { status: 404 });
      }
      return new Response(
        packBundle(
          paths.map((p) => ({ path: p, status: 200, contentType: "audio/wav", body: new Uint8Array([callIdx]) })),
        ),
        { headers: { "Content-Type": BUNDLE_MEDIA_TYPE } },
      );
    });
    const bulk = createBulkEtchFetch({ baseUrl: "/api/etch", fetch: baseFetch, batchWindowMs: 50, maxCacheEntries: 2 });
    const oldReq = bulk("/api/etch/v1/sounds/1.wav");
    bulk.clear(); // flushes oldReq under stale generation before timer fires
    const freshReq = bulk("/api/etch/v1/sounds/1.wav");
    await new Promise((r) => setTimeout(r, 60));
    releaseFirst();
    await oldReq.catch(() => undefined);
    expect((await freshReq).status).toBe(200);
    // Neither POST contained duplicates, and stale 404 did not flip bundleUnsupported.
    expect(postBodies[0]).toEqual(["/api/v1/sounds/1.wav"]);
    expect(postBodies[1]).toEqual(["/api/v1/sounds/1.wav"]);

    // LRU cap of 2 evicts oldest item once a 3rd arrives.
    await bulk("/api/etch/v1/sounds/2.wav");
    await bulk("/api/etch/v1/sounds/3.wav");
    const callsBefore = postBodies.length;
    await bulk("/api/etch/v1/sounds/1.wav");
    expect(postBodies.length).toBe(callsBefore + 1);
  });

  it("splits bursts beyond maxBatchSize, rejects errors/corrupt frames, and works with createEtchFetch({ bulk: true })", async () => {
    let mode: "500" | "network" | "corrupt" | "omit" | "ok" = "500";
    const batchSizes: number[] = [];
    const baseFetch = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const { paths } = JSON.parse(String(init?.body)) as { paths: string[] };
      batchSizes.push(paths.length);
      if (mode === "network") throw new TypeError("offline");
      if (mode === "500") return new Response("fail", { status: 500 });
      if (mode === "corrupt") return new Response(new Uint8Array([1, 2, 3]), { status: 200 });
      if (mode === "omit") return new Response(packBundle([]), { headers: { "Content-Type": BUNDLE_MEDIA_TYPE } });
      return new Response(
        packBundle(paths.map((p) => ({ path: p, status: 200, contentType: "audio/wav", body: new Uint8Array([5]) }))),
        { headers: { "Content-Type": BUNDLE_MEDIA_TYPE } },
      );
    });
    const bulk = createBulkEtchFetch({ baseUrl: "/api/etch", fetch: baseFetch, batchWindowMs: 5, maxBatchSize: 2 });
    await expect(bulk("/api/etch/v1/sounds/1.wav")).rejects.toThrow(/500/);
    mode = "network";
    await expect(bulk("/api/etch/v1/sounds/1.wav")).rejects.toThrow(/offline/);
    mode = "corrupt";
    await expect(bulk("/api/etch/v1/sounds/1.wav")).rejects.toThrow(/truncated/);
    mode = "omit";
    await expect(bulk("/api/etch/v1/sounds/1.wav")).rejects.toThrow(/omitted/);
    mode = "ok";
    batchSizes.length = 0;
    const [r1, r2, r3] = await Promise.all([
      bulk("/api/etch/v1/sounds/1.wav"),
      bulk("/api/etch/v1/sounds/2.wav"),
      bulk("/api/etch/v1/sounds/3.wav"),
    ]);
    expect([r1.status, r2.status, r3.status]).toEqual([200, 200, 200]);
    expect(batchSizes).toEqual([2, 1]);

    const etchFetch = createEtchFetch({ baseUrl: "/api/etch", fetch: baseFetch, bulk: true });
    expect((await etchFetch("etch-sound/fox/cheer/default.wav")).status).toBe(200);
    expect((await etchFetch("etch-model/fox/model.glb")).status).toBe(200);
  });

  it("honors Cache-Control directives, avoids caching un-aged 404s, dedupes in-flight misses, and bundles encoded hex queries", async () => {
    vi.useFakeTimers();
    try {
      const postPaths: string[][] = [];
      const counts = new Map<string, number>();
      let fallbackMode = false;
      const nextCount = (key: string) => {
        const n = (counts.get(key) ?? 0) + 1;
        counts.set(key, n);
        return n;
      };
      const baseFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        if ((init?.method ?? "GET").toUpperCase() === "POST") {
          if (fallbackMode) return new Response(null, { status: 404 });
          const { paths } = JSON.parse(String(init?.body)) as { paths: string[] };
          postPaths.push(paths);
          return new Response(
            packBundle(
              paths.map(
                (
                  p,
                ): {
                  path: string;
                  status: number;
                  contentType: string;
                  body: Uint8Array;
                  headers?: Record<string, string>;
                } => {
                  const n = nextCount(p);
                  if (p.includes("nostore404")) {
                    return n === 1
                      ? {
                          path: p,
                          status: 404,
                          contentType: "application/json",
                          body: enc.encode("{}"),
                          headers: { "cache-control": "no-store" },
                        }
                      : { path: p, status: 200, contentType: "audio/wav", body: new Uint8Array([n]) };
                  }
                  if (p.includes("bare404")) {
                    return n === 1
                      ? { path: p, status: 404, contentType: "application/json", body: enc.encode("{}") }
                      : { path: p, status: 200, contentType: "audio/wav", body: new Uint8Array([n]) };
                  }
                  if (p.includes("aged404")) {
                    return {
                      path: p,
                      status: 404,
                      contentType: "application/json",
                      body: enc.encode("{}"),
                      headers: { "Cache-Control": "public, max-age=1" },
                    };
                  }
                  if (p.includes("nostore200")) {
                    return {
                      path: p,
                      status: 200,
                      contentType: "audio/wav",
                      body: new Uint8Array([n]),
                      headers: { "Cache-Control": "no-store" },
                    };
                  }
                  if (p.includes("nocache200")) {
                    return {
                      path: p,
                      status: 200,
                      contentType: "audio/wav",
                      body: new Uint8Array([n]),
                      headers: { "Cache-Control": "no-cache" },
                    };
                  }
                  if (p.includes("zero200")) {
                    return {
                      path: p,
                      status: 200,
                      contentType: "audio/wav",
                      body: new Uint8Array([n]),
                      headers: { "Cache-Control": "max-age=0" },
                    };
                  }
                  if (p.includes("ttl200")) {
                    return {
                      path: p,
                      status: 200,
                      contentType: "audio/wav",
                      body: new Uint8Array([n]),
                      headers: { "Cache-Control": 'public, max-age="1"' },
                    };
                  }
                  if (p.includes("quoted404")) {
                    return n === 1
                      ? {
                          path: p,
                          status: 404,
                          contentType: "application/json",
                          body: enc.encode("{}"),
                          headers: { "Cache-Control": 'example="a,max-age=60,b"' },
                        }
                      : { path: p, status: 200, contentType: "audio/wav", body: new Uint8Array([n]) };
                  }
                  if (p.includes("quoted200")) {
                    return {
                      path: p,
                      status: 200,
                      contentType: "audio/wav",
                      body: new Uint8Array([n]),
                      headers: { "Cache-Control": 'max-age=60, example="alpha\\",no-store,beta"' },
                    };
                  }
                  if (p.includes("agefresh200")) {
                    return {
                      path: p,
                      status: 200,
                      contentType: "audio/wav",
                      body: new Uint8Array([n]),
                      headers: { "Cache-Control": "public, max-age=10", Age: "9" },
                    };
                  }
                  if (p.includes("agestale200")) {
                    return {
                      path: p,
                      status: 200,
                      contentType: "audio/wav",
                      body: new Uint8Array([n]),
                      headers: { "Cache-Control": "public, max-age=5", age: "5" },
                    };
                  }
                  if (p.includes("trailing200")) {
                    return {
                      path: p,
                      status: 200,
                      contentType: "audio/wav",
                      body: new Uint8Array([n]),
                      headers: { "Cache-Control": 'example="a,b", no-store' },
                    };
                  }
                  if (p.includes("huge404")) {
                    const huge = "9".repeat(310);
                    return n === 1
                      ? {
                          path: p,
                          status: 404,
                          contentType: "application/json",
                          body: enc.encode("{}"),
                          headers: { "Cache-Control": `public, max-age=${huge}`, Age: huge },
                        }
                      : { path: p, status: 200, contentType: "audio/wav", body: new Uint8Array([n]) };
                  }
                  return { path: p, status: 200, contentType: "model/gltf-binary", body: new Uint8Array([n]) };
                },
              ),
            ),
            { headers: { "Content-Type": BUNDLE_MEDIA_TYPE } },
          );
        }
        const n = nextCount(url);
        if (url.endsWith("/100.wav")) {
          return new Response(new Uint8Array([n]), {
            status: 200,
            headers: { "Content-Type": "audio/wav", "Cache-Control": "public, max-age=10", Age: "9" },
          });
        }
        return new Response(new Uint8Array([n]), {
          status: n === 1 ? 404 : 200,
          headers: { "Content-Type": "audio/wav", "Cache-Control": "no-store" },
        });
      });

      const bulk = createBulkEtchFetch({ baseUrl: "/api/etch", fetch: baseFetch, batchWindowMs: 5 });

      const run = async <T>(promise: Promise<T>): Promise<T> => {
        await vi.advanceTimersByTimeAsync(10);
        return promise;
      };

      // Concurrent requests for the same no-store 404 still deduplicate into a single POST entry.
      const [
        missA,
        missB,
        bareMiss,
        agedMiss,
        ns200,
        nc200,
        z200,
        ttl200,
        quoted404,
        quoted200,
        ageFresh200,
        ageStale200,
        trailing200,
        huge404,
        hexRes,
      ] = await run(
        Promise.all([
          bulk("/api/etch/v1/models/nostore404/model.glb"),
          bulk("/api/etch/v1/models/nostore404/model.glb#inst=2"),
          bulk("/api/etch/v1/models/bare404/model.glb"),
          bulk("/api/etch/v1/models/aged404/model.glb"),
          bulk("/api/etch/v1/models/nostore200/model.glb"),
          bulk("/api/etch/v1/models/nocache200/model.glb"),
          bulk("/api/etch/v1/models/zero200/model.glb"),
          bulk("/api/etch/v1/models/ttl200/model.glb"),
          bulk("/api/etch/v1/models/quoted404/model.glb"),
          bulk("/api/etch/v1/models/quoted200/model.glb"),
          bulk("/api/etch/v1/models/agefresh200/model.glb"),
          bulk("/api/etch/v1/models/agestale200/model.glb"),
          bulk("/api/etch/v1/models/trailing200/model.glb"),
          bulk("/api/etch/v1/models/huge404/model.glb"),
          bulk("/api/etch/v1/models/cake/model.glb?colour.sponge=%23e8c48d"),
        ]),
      );
      expect(missA.status).toBe(404);
      expect(missB.status).toBe(404);
      expect(bareMiss.status).toBe(404);
      expect(agedMiss.status).toBe(404);
      expect(ns200.status).toBe(200);
      expect(nc200.status).toBe(200);
      expect(z200.status).toBe(200);
      expect(ttl200.status).toBe(200);
      expect(quoted404.status).toBe(404);
      expect(quoted200.status).toBe(200);
      expect(ageFresh200.status).toBe(200);
      expect(ageStale200.status).toBe(200);
      expect(trailing200.status).toBe(200);
      expect(huge404.status).toBe(404);
      expect(hexRes.status).toBe(200);
      expect(postPaths[0]).toContain("/api/v1/models/cake/model.glb?colour.sponge=%23e8c48d");
      expect(postPaths[0]!.filter((p) => p.includes("nostore404"))).toHaveLength(1);

      // Follow-up calls refetch uncached 404s/quoted404/huge404, trailing200, and already-expired entries while ttl200, quoted200, agefresh200, and aged404 hit cache.
      const [
        retryNs404,
        retryBare404,
        hitAged404,
        retryNs200,
        retryNc200,
        retryZ200,
        hitTtl200,
        retryQuoted404,
        hitQuoted200,
        hitAgeFresh200,
        retryAgeStale200,
        retryTrailing200,
        retryHuge404,
      ] = await run(
        Promise.all([
          bulk("/api/etch/v1/models/nostore404/model.glb"),
          bulk("/api/etch/v1/models/bare404/model.glb"),
          bulk("/api/etch/v1/models/aged404/model.glb"),
          bulk("/api/etch/v1/models/nostore200/model.glb"),
          bulk("/api/etch/v1/models/nocache200/model.glb"),
          bulk("/api/etch/v1/models/zero200/model.glb"),
          bulk("/api/etch/v1/models/ttl200/model.glb"),
          bulk("/api/etch/v1/models/quoted404/model.glb"),
          bulk("/api/etch/v1/models/quoted200/model.glb"),
          bulk("/api/etch/v1/models/agefresh200/model.glb"),
          bulk("/api/etch/v1/models/agestale200/model.glb"),
          bulk("/api/etch/v1/models/trailing200/model.glb"),
          bulk("/api/etch/v1/models/huge404/model.glb"),
        ]),
      );
      expect(retryNs404.status).toBe(200);
      expect(retryBare404.status).toBe(200);
      expect(hitAged404.status).toBe(404);
      expect(retryQuoted404.status).toBe(200);
      expect(retryHuge404.status).toBe(200);
      expect([...new Uint8Array(await retryNs200.arrayBuffer())]).toEqual([2]);
      expect([...new Uint8Array(await retryNc200.arrayBuffer())]).toEqual([2]);
      expect([...new Uint8Array(await retryZ200.arrayBuffer())]).toEqual([2]);
      expect([...new Uint8Array(await hitTtl200.arrayBuffer())]).toEqual([1]);
      expect([...new Uint8Array(await hitQuoted200.arrayBuffer())]).toEqual([1]);
      expect([...new Uint8Array(await hitAgeFresh200.arrayBuffer())]).toEqual([1]);
      expect([...new Uint8Array(await retryAgeStale200.arrayBuffer())]).toEqual([2]);
      expect([...new Uint8Array(await retryTrailing200.arrayBuffer())]).toEqual([2]);
      expect(postPaths[1]).not.toContain("/api/v1/models/ttl200/model.glb");
      expect(postPaths[1]).not.toContain("/api/v1/models/aged404/model.glb");
      expect(postPaths[1]).not.toContain("/api/v1/models/quoted200/model.glb");
      expect(postPaths[1]).not.toContain("/api/v1/models/agefresh200/model.glb");

      // After 1.1s, ttl200, aged404, and agefresh200 (max-age=10 - Age=9 = 1s) are evicted and refetched, while quoted200 stays cached.
      await vi.advanceTimersByTimeAsync(1100);
      const [expiredTtl, expiredAged, expiredAgeFresh, stillQuoted200] = await run(
        Promise.all([
          bulk("/api/etch/v1/models/ttl200/model.glb"),
          bulk("/api/etch/v1/models/aged404/model.glb"),
          bulk("/api/etch/v1/models/agefresh200/model.glb"),
          bulk("/api/etch/v1/models/quoted200/model.glb"),
        ]),
      );
      expect([...new Uint8Array(await expiredTtl.arrayBuffer())]).toEqual([2]);
      expect(expiredAged.status).toBe(404);
      expect([...new Uint8Array(await expiredAgeFresh.arrayBuffer())]).toEqual([2]);
      expect([...new Uint8Array(await stillQuoted200.arrayBuffer())]).toEqual([1]);
      expect(postPaths[2]).toEqual([
        "/api/v1/models/ttl200/model.glb",
        "/api/v1/models/aged404/model.glb",
        "/api/v1/models/agefresh200/model.glb",
      ]);

      // Fallback individual GET path skips caching no-store 404s AND caches/expires positive max-age (minus Age).
      bulk.clear();
      fallbackMode = true;
      const fb1 = await run(bulk("/api/etch/v1/sounds/99.wav"));
      const fb2 = await run(bulk("/api/etch/v1/sounds/99.wav"));
      expect(fb1.status).toBe(404);
      expect(fb2.status).toBe(200);

      const fbCached1 = await run(bulk("/api/etch/v1/sounds/100.wav"));
      const fbCached2 = await run(bulk("/api/etch/v1/sounds/100.wav"));
      expect([...new Uint8Array(await fbCached1.arrayBuffer())]).toEqual([1]);
      expect([...new Uint8Array(await fbCached2.arrayBuffer())]).toEqual([1]);
      await vi.advanceTimersByTimeAsync(1100);
      const fbCached3 = await run(bulk("/api/etch/v1/sounds/100.wav"));
      expect([...new Uint8Array(await fbCached3.arrayBuffer())]).toEqual([2]);
    } finally {
      vi.useRealTimers();
    }
  });
});
