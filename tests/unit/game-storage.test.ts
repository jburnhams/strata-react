import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vite-plus/test";
import { isIgnifxError } from "@ignifx/core";
import { createHttpStorageBackend } from "../../src/game/storage";
import { server } from "../utils/server";

const BASE = "http://localhost/api/profiles/1/games/boing-box/storage";

function createMemoryServer() {
  const store = new Map<string, { kind: "json"; json: string } | { kind: "bytes"; bytes_base64: string }>();
  const keyOf = (ns: string, key: string) => `${ns}\0${key}`;
  server.use(
    http.get(`${BASE}/:ns/:key`, ({ params }) => {
      const entry = store.get(keyOf(String(params.ns), String(params.key)));
      return entry ? HttpResponse.json(entry) : new HttpResponse(null, { status: 404 });
    }),
    http.put(`${BASE}/:ns/:key`, async ({ params, request }) => {
      const body = (await request.json()) as { kind: "json"; json: string } | { kind: "bytes"; bytes_base64: string };
      store.set(keyOf(String(params.ns), String(params.key)), body);
      return new HttpResponse(null, { status: 204 });
    }),
    http.delete(`${BASE}/:ns/:key`, ({ params }) => {
      store.delete(keyOf(String(params.ns), String(params.key)));
      return new HttpResponse(null, { status: 204 });
    }),
    http.get(`${BASE}/:ns`, ({ params, request }) => {
      const ns = `${String(params.ns)}\0`;
      const prefix = new URL(request.url).searchParams.get("prefix") ?? "";
      const keys = [...store.keys()]
        .filter((k) => k.startsWith(ns))
        .map((k) => k.slice(ns.length))
        .filter((k) => k.startsWith(prefix));
      return HttpResponse.json({ keys });
    }),
    http.delete(`${BASE}/:ns`, ({ params }) => {
      const ns = `${String(params.ns)}\0`;
      for (const k of [...store.keys()]) {
        if (k.startsWith(ns)) store.delete(k);
      }
      return new HttpResponse(null, { status: 204 });
    }),
  );
}

describe("createHttpStorageBackend", () => {
  it("round-trips JSON and binary values, lists sorted keys, deletes and clears", async () => {
    createMemoryServer();
    const backend = createHttpStorageBackend({ baseUrl: `${BASE}/`, headers: () => ({ "X-Test": "1" }) });
    expect(backend.name).toBe("http");
    expect(await backend.get("saves", "missing")).toBeNull();

    await backend.set("saves", "slot-b", { kind: "json", json: '{"score":12}' });
    const bytes = new Uint8Array([0, 1, 255, 42]);
    await backend.set("saves", "slot-a", { kind: "bytes", bytes });
    bytes[0] = 99;

    expect(await backend.get("saves", "slot-b")).toEqual({ kind: "json", json: '{"score":12}' });
    expect(await backend.get("saves", "slot-a")).toEqual({ kind: "bytes", bytes: new Uint8Array([0, 1, 255, 42]) });
    expect(await backend.keys("saves")).toEqual(["slot-a", "slot-b"]);
    expect(await backend.keys("saves", "slot-b")).toEqual(["slot-b"]);

    await backend.delete("saves", "slot-b");
    expect(await backend.get("saves", "slot-b")).toBeNull();
    await backend.delete("saves", "nonexistent");

    await backend.clear("saves");
    expect(await backend.keys("saves")).toEqual([]);
  });

  it("maps HTTP and decoding failures to ignifx storage error codes", async () => {
    const backend = createHttpStorageBackend({ baseUrl: BASE });

    server.use(http.put(`${BASE}/saves/big`, () => new HttpResponse(null, { status: 413 })));
    await expect(backend.set("saves", "big", { kind: "json", json: "{}" })).rejects.toSatisfy(
      (err: unknown) => isIgnifxError(err) && err.code === "IGX-1424",
    );

    server.use(http.get(`${BASE}/saves/bad-json`, () => new HttpResponse("not-json", { status: 200 })));
    await expect(backend.get("saves", "bad-json")).rejects.toSatisfy(
      (err: unknown) => isIgnifxError(err) && err.code === "IGX-1426",
    );

    server.use(http.get(`${BASE}/saves/bad-shape`, () => HttpResponse.json({ kind: "other" })));
    await expect(backend.get("saves", "bad-shape")).rejects.toSatisfy(
      (err: unknown) => isIgnifxError(err) && err.code === "IGX-1426",
    );

    server.use(http.get(`${BASE}/saves/bad-bytes`, () => HttpResponse.json({ kind: "bytes", bytes_base64: "%%%" })));
    await expect(backend.get("saves", "bad-bytes")).rejects.toSatisfy(
      (err: unknown) => isIgnifxError(err) && err.code === "IGX-1426",
    );

    server.use(http.get(`${BASE}/saves/down`, () => new HttpResponse(null, { status: 500 })));
    await expect(backend.get("saves", "down")).rejects.toSatisfy(
      (err: unknown) => isIgnifxError(err) && err.code === "IGX-1425",
    );

    server.use(http.get(`${BASE}/missing-ns`, () => new HttpResponse(null, { status: 404 })));
    expect(await backend.keys("missing-ns")).toEqual([]);
    server.use(http.get(`${BASE}/bad-keys`, () => HttpResponse.json({ keys: [123] })));
    await expect(backend.keys("bad-keys")).rejects.toSatisfy(
      (err: unknown) => isIgnifxError(err) && err.code === "IGX-1426",
    );

    server.use(http.delete(`${BASE}/missing-ns`, () => new HttpResponse(null, { status: 404 })));
    await expect(backend.clear("missing-ns")).resolves.toBeUndefined();

    const networkFail = createHttpStorageBackend({
      baseUrl: BASE,
      fetch: () => Promise.reject(new TypeError("offline")),
    });
    await expect(networkFail.get("saves", "x")).rejects.toSatisfy(
      (err: unknown) => isIgnifxError(err) && err.code === "IGX-1425",
    );

    const bodyReadFail = createHttpStorageBackend({
      baseUrl: BASE,
      fetch: () =>
        Promise.resolve({
          ok: true,
          status: 200,
          text: () => Promise.reject(new TypeError("connection dropped")),
        } as unknown as Response),
    });
    await expect(bodyReadFail.get("saves", "x")).rejects.toSatisfy(
      (err: unknown) => isIgnifxError(err) && err.code === "IGX-1425",
    );
    await expect(bodyReadFail.keys("saves")).rejects.toSatisfy(
      (err: unknown) => isIgnifxError(err) && err.code === "IGX-1425",
    );
  });

  it("reversibly escapes dot-only and ~-prefixed segments so URL normalization cannot drop them", async () => {
    const seen: string[] = [];
    const backend = createHttpStorageBackend({
      baseUrl: BASE,
      fetch: (input) => {
        const url = new Request(input).url;
        seen.push(url);
        return Promise.resolve(new Response(null, { status: 204 }));
      },
    });
    await backend.set("saves", ".", { kind: "json", json: "1" });
    await backend.set("saves", "..", { kind: "json", json: "2" });
    await backend.set("saves", "~tilde", { kind: "json", json: "3" });
    await backend.delete("saves", "..");
    expect(seen).toEqual([`${BASE}/saves/~.`, `${BASE}/saves/~..`, `${BASE}/saves/~~tilde`, `${BASE}/saves/~..`]);
  });
});
