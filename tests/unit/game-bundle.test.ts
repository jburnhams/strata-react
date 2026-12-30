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

  it("rejects invalid statuses and malformed frames", () => {
    expect(() =>
      packBundle([{ path: "/api/v1/a", status: 99, contentType: "text/plain", body: new Uint8Array() }]),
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
  it("coalesces concurrent GETs, deduplicates #inst hashes, caches 200/404 with independent bodies", async () => {
    const calls: { url: string; method: string; body?: string }[] = [];
    const baseFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const method = (init?.method ?? "GET").toUpperCase();
      calls.push({ url, method, body: typeof init?.body === "string" ? init.body : undefined });
      if (method === "POST" && url.endsWith("/v1/bundle")) {
        const { paths } = JSON.parse(String(init?.body)) as { paths: string[] };
        const buf = packBundle(
          paths.map((p) =>
            p.includes("missing")
              ? { path: p, status: 404, contentType: "application/json", body: enc.encode("{}") }
              : { path: p, status: 200, contentType: "model/gltf-binary", body: new Uint8Array([1, 2, 3, 4]) },
          ),
        );
        return new Response(buf, { status: 200, headers: { "Content-Type": BUNDLE_MEDIA_TYPE } });
      }
      return new Response("direct", { status: 200 });
    });

    const bulk = createBulkEtchFetch({ baseUrl: "/api/etch", fetch: baseFetch, batchWindowMs: 5 });
    const [a, b, c, nonBundle, postRes] = await Promise.all([
      bulk("/api/etch/v1/models/fox/model.glb#inst=1"),
      bulk("/api/etch/v1/models/fox/model.glb#inst=2"),
      bulk("/api/etch/v1/models/missing/model.glb"),
      bulk("/api/etch/v1/models/fox/meta"),
      bulk("/api/etch/v1/other", { method: "POST" }),
    ]);

    expect(calls.filter((x) => x.method === "POST" && x.url.endsWith("/v1/bundle"))).toHaveLength(1);
    const bundleCall = calls.find((x) => x.url.endsWith("/v1/bundle"))!;
    expect(JSON.parse(bundleCall.body!)).toEqual({
      paths: ["/api/v1/models/fox/model.glb", "/api/v1/models/missing/model.glb"],
    });
    expect(nonBundle.status).toBe(200);
    expect(postRes.status).toBe(200);
    expect(c.status).toBe(404);

    // Mutating one caller's ArrayBuffer must not corrupt cached copies or other callers.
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

  it("falls back to bounded individual GETs when /v1/bundle returns 404/405/501 and does not cache 5xx", async () => {
    let active = 0;
    let peak = 0;
    let bundleCalls = 0;
    let failFive = true;
    const baseFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if ((init?.method ?? "GET").toUpperCase() === "POST") {
        bundleCalls += 1;
        return new Response(null, { status: 404 });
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
    // 503 was not cached, so retrying fetches fresh 200.
    expect((await bulk("/api/etch/v1/sounds/5.wav")).status).toBe(200);
    // Clearing resets bundleUnsupported so /v1/bundle is tried again.
    bulk.clear();
    await bulk.prefetch(["/api/etch/v1/sounds/6.wav"]);
    expect(bundleCalls).toBe(2);
  });

  it("does not cache 5xx bundle failures, rejects omitted paths, and integrates with createEtchFetch({ bulk: true })", async () => {
    let mode: "500" | "omit" | "ok" = "500";
    const baseFetch = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const { paths } = JSON.parse(String(init?.body)) as { paths: string[] };
      if (mode === "500") return new Response("fail", { status: 500 });
      if (mode === "omit") return new Response(packBundle([]), { headers: { "Content-Type": BUNDLE_MEDIA_TYPE } });
      return new Response(
        packBundle(paths.map((p) => ({ path: p, status: 200, contentType: "audio/wav", body: new Uint8Array([5]) }))),
        { headers: { "Content-Type": BUNDLE_MEDIA_TYPE } },
      );
    });
    const bulk = createBulkEtchFetch({ baseUrl: "/api/etch", fetch: baseFetch, batchWindowMs: 1, maxBatchSize: 2 });
    await expect(bulk("/api/etch/v1/sounds/1.wav")).rejects.toThrow(/500/);
    mode = "omit";
    await expect(bulk("/api/etch/v1/sounds/1.wav")).rejects.toThrow(/omitted/);
    mode = "ok";
    const [r1, r2] = await Promise.all([bulk("/api/etch/v1/sounds/1.wav"), bulk("/api/etch/v1/sounds/2.wav")]);
    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);

    const etchFetch = createEtchFetch({ baseUrl: "/api/etch", fetch: baseFetch, bulk: { batchWindowMs: 1 } });
    const soundRes = await etchFetch("etch-sound/fox/cheer/default.wav");
    expect(soundRes.status).toBe(200);
  });
});
