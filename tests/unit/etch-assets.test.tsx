import { StrictMode } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  BUNDLE_MEDIA_TYPE,
  type BundleEntry,
  createBulkAssetUrls,
  createBulkEtchFetch,
  EtchAssetsProvider,
  EtchImage,
  packBundle,
  Picture,
  PictureSources,
  useBulkAssetUrl,
  useEtchAssets,
} from "../../src";

const enc = new TextEncoder();
const SVG_BYTES = enc.encode(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/></svg>',
);

function installObjectUrlMock() {
  let seq = 0;
  const live = new Set<string>();
  const revoked: string[] = [];
  const createSpy = vi.fn(() => {
    seq += 1;
    const url = `blob:http://localhost/${seq}`;
    live.add(url);
    return url;
  });
  const revokeSpy = vi.fn((url: string) => {
    live.delete(url);
    revoked.push(url);
  });
  Object.defineProperty(URL, "createObjectURL", { value: createSpy, configurable: true, writable: true });
  Object.defineProperty(URL, "revokeObjectURL", { value: revokeSpy, configurable: true, writable: true });
  return { createSpy, revokeSpy, live, revoked };
}

describe("createBulkAssetUrls", () => {
  const originalCreate = URL.createObjectURL;
  const originalRevoke = URL.revokeObjectURL;

  beforeEach(() => {
    installObjectUrlMock();
  });

  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(URL, "createObjectURL", { value: originalCreate, configurable: true, writable: true });
    Object.defineProperty(URL, "revokeObjectURL", { value: originalRevoke, configurable: true, writable: true });
  });

  it("coalesces concurrent acquires, dedupes #hash fragments, shares ref-counted leases, and evicts idle entries only", async () => {
    const mocks = installObjectUrlMock();
    const postPaths: string[][] = [];
    const baseFetch = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const { paths } = JSON.parse(String(init?.body)) as { paths: string[] };
      postPaths.push(paths);
      return new Response(
        packBundle(
          paths.map((p) => ({
            path: p,
            status: 200,
            contentType: "image/svg+xml",
            body: SVG_BYTES,
            headers: { "Cache-Control": "public, max-age=60" },
          })),
        ),
        { headers: { "Content-Type": BUNDLE_MEDIA_TYPE } },
      );
    });
    const fetcher = createBulkEtchFetch({ baseUrl: "/etch/api", fetch: baseFetch, batchWindowMs: 5 });
    const assets = createBulkAssetUrls(fetcher, { maxEntries: 1 });

    expect(assets.canLoad("/etch/api/v1/pictures/cat?format=svg")).toBe(true);
    expect(assets.canLoad("/other/api/v1/pictures/cat?format=svg")).toBe(false);
    expect(assets.canLoad("/etch/api/v1/pictures/cat/meta")).toBe(false);

    const [leaseA1, leaseA2, leaseB] = await Promise.all([
      assets.acquire("/etch/api/v1/pictures/cat?format=svg#one"),
      assets.acquire("/etch/api/v1/pictures/cat?format=svg#two"),
      assets.acquire("/etch/api/v1/pictures/dog?format=svg"),
    ]);
    expect(postPaths).toEqual([["/api/v1/pictures/cat?format=svg", "/api/v1/pictures/dog?format=svg"]]);
    expect(leaseA1!.blobUrl).toBe(leaseA2!.blobUrl);
    expect(leaseB!.blobUrl).not.toBe(leaseA1!.blobUrl);
    // Both entries are actively leased (refs > 0), so maxEntries=1 must NOT revoke either yet.
    expect(mocks.revoked).toEqual([]);

    // Releasing leaseA1 once leaves leaseA2 active; calling release again is a no-op.
    leaseA1!.release();
    leaseA1!.release();
    expect(mocks.revoked).toEqual([]);

    // Releasing leaseA2 drops A's refs to 0, so LRU immediately evicts A while B stays active.
    leaseA2!.release();
    expect(mocks.revoked).toEqual([leaseA1!.blobUrl]);

    // Prefetch warms without throwing on errors.
    await assets.prefetch(["/etch/api/v1/pictures/fox?format=svg"]);
    leaseB!.release();
    assets.dispose();
    expect(mocks.live.size).toBe(0);
  });

  it("honors no-store immediate revocation, max-age/Age expiry, and un-aged 404 retries", async () => {
    vi.useFakeTimers();
    const mocks = installObjectUrlMock();
    const counts = new Map<string, number>();
    const bump = (p: string) => {
      const n = (counts.get(p) ?? 0) + 1;
      counts.set(p, n);
      return n;
    };
    const baseFetch = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const { paths } = JSON.parse(String(init?.body)) as { paths: string[] };
      return new Response(
        packBundle(
          paths.map((p): BundleEntry => {
            const n = bump(p);
            if (p.includes("missing")) {
              return n === 1
                ? {
                    path: p,
                    status: 404,
                    contentType: "application/json",
                    body: enc.encode("{}"),
                    headers: { "Cache-Control": "no-store" },
                  }
                : {
                    path: p,
                    status: 200,
                    contentType: "image/svg+xml",
                    body: SVG_BYTES,
                    headers: { "Cache-Control": "public, max-age=60" },
                  };
            }
            if (p.includes("nostore")) {
              return {
                path: p,
                status: 200,
                contentType: "image/svg+xml",
                body: SVG_BYTES,
                headers: { "Cache-Control": "no-store" },
              };
            }
            return {
              path: p,
              status: 200,
              contentType: "image/svg+xml",
              body: SVG_BYTES,
              headers: { "Cache-Control": "public, max-age=10", Age: "9" },
            };
          }),
        ),
        { headers: { "Content-Type": BUNDLE_MEDIA_TYPE } },
      );
    });
    const fetcher = createBulkEtchFetch({ baseUrl: "/etch/api", fetch: baseFetch, batchWindowMs: 5 });
    const assets = createBulkAssetUrls(fetcher);

    const run = async <T,>(promise: Promise<T>): Promise<T> => {
      await vi.advanceTimersByTimeAsync(10);
      return promise;
    };

    const [miss1, ns1, ns2, aged1] = await run(
      Promise.all([
        assets.acquire("/etch/api/v1/pictures/missing?format=svg"),
        assets.acquire("/etch/api/v1/pictures/nostore?format=svg"),
        assets.acquire("/etch/api/v1/pictures/nostore?format=svg#dup"),
        assets.acquire("/etch/api/v1/pictures/aged?format=svg"),
      ]),
    );
    expect(miss1).toBeNull();
    expect(ns1!.blobUrl).toBe(ns2!.blobUrl);
    ns1!.release();
    expect(mocks.revoked).toEqual([]);
    ns2!.release();
    expect(mocks.revoked).toEqual([ns1!.blobUrl]);

    // Before expiry aged1 stays cached; missing retries and now succeeds.
    const [miss2, aged2] = await run(
      Promise.all([
        assets.acquire("/etch/api/v1/pictures/missing?format=svg"),
        assets.acquire("/etch/api/v1/pictures/aged?format=svg"),
      ]),
    );
    expect(miss2).not.toBeNull();
    expect(aged2!.blobUrl).toBe(aged1!.blobUrl);

    // After 1.1s, aged expires; detaching it marks aged1/aged2 to revoke once both release.
    await vi.advanceTimersByTimeAsync(1100);
    const aged3 = await run(assets.acquire("/etch/api/v1/pictures/aged?format=svg"));
    expect(aged3!.blobUrl).not.toBe(aged1!.blobUrl);
    aged1!.release();
    expect(mocks.revoked).not.toContain(aged1!.blobUrl);
    aged2!.release();
    expect(mocks.revoked).toContain(aged1!.blobUrl);

    miss2!.release();
    aged3!.release();
    assets.clear();
    expect(mocks.live.size).toBe(0);
  });

  it("handles AbortSignal, late resolution after dispose, and missing URL.createObjectURL safely", async () => {
    const mocks = installObjectUrlMock();
    let releaseFetch!: () => void;
    const gate = new Promise<void>((r) => {
      releaseFetch = r;
    });
    const baseFetch = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const { paths } = JSON.parse(String(init?.body)) as { paths: string[] };
      await gate;
      return new Response(
        packBundle(
          paths.map((p) => ({
            path: p,
            status: 200,
            contentType: "image/svg+xml",
            body: SVG_BYTES,
            headers: { "Cache-Control": "no-store" },
          })),
        ),
        { headers: { "Content-Type": BUNDLE_MEDIA_TYPE } },
      );
    });
    const fetcher = createBulkEtchFetch({ baseUrl: "/etch/api", fetch: baseFetch, batchWindowMs: 1 });
    const assets = createBulkAssetUrls(fetcher);

    const aborted = new AbortController();
    aborted.abort();
    await expect(assets.acquire("/etch/api/v1/pictures/cat?format=svg", aborted.signal)).rejects.toThrow(/abort/i);

    const ac = new AbortController();
    const pending = assets.acquire("/etch/api/v1/pictures/cat?format=svg", ac.signal);
    await new Promise((r) => setTimeout(r, 10));
    ac.abort();
    await expect(pending).rejects.toThrow(/abort/i);

    const late = assets.acquire("/etch/api/v1/pictures/dog?format=svg");
    await new Promise((r) => setTimeout(r, 10));
    assets.dispose();
    releaseFetch();
    expect(await late).toBeNull();
    expect(mocks.live.size).toBe(0);
    expect(assets.canLoad("/etch/api/v1/pictures/cat?format=svg")).toBe(false);

    // Without URL.createObjectURL, canLoad is false and acquire returns null.
    Object.defineProperty(URL, "createObjectURL", { value: undefined, configurable: true, writable: true });
    const noUrlAssets = createBulkAssetUrls(createBulkEtchFetch({ baseUrl: "/etch/api", fetch: baseFetch }));
    expect(noUrlAssets.canLoad("/etch/api/v1/pictures/cat?format=svg")).toBe(false);
    expect(await noUrlAssets.acquire("/etch/api/v1/pictures/cat?format=svg")).toBeNull();
  });
});

describe("EtchAssetsProvider, EtchImage, and Picture integration", () => {
  const originalCreate = URL.createObjectURL;
  const originalRevoke = URL.revokeObjectURL;

  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(URL, "createObjectURL", { value: originalCreate, configurable: true, writable: true });
    Object.defineProperty(URL, "revokeObjectURL", { value: originalRevoke, configurable: true, writable: true });
  });

  it("batches EtchImage and Picture loads into a single bundle POST and handles fallbacks", async () => {
    const mocks = installObjectUrlMock();
    const postPaths: string[][] = [];
    const baseFetch = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const { paths } = JSON.parse(String(init?.body)) as { paths: string[] };
      postPaths.push(paths);
      return new Response(
        packBundle(
          paths.map((p): BundleEntry => {
            if (p.includes("missing") || p.includes("dog")) {
              return {
                path: p,
                status: 404,
                contentType: "application/json",
                body: enc.encode("{}"),
                headers: { "Cache-Control": "no-store" },
              };
            }
            return {
              path: p,
              status: 200,
              contentType: "image/svg+xml",
              body: SVG_BYTES,
              headers: { "Cache-Control": "public, max-age=60" },
            };
          }),
        ),
        { headers: { "Content-Type": BUNDLE_MEDIA_TYPE } },
      );
    });

    const source = (name: string) => `/etch/api/v1/pictures/${encodeURIComponent(name)}?format=svg`;
    const Probe = () => {
      const assets = useEtchAssets();
      const plain = useBulkAssetUrl("/static/logo.png");
      return <div data-testid="probe">{`${assets !== null}:${plain.src}:${plain.loading}`}</div>;
    };

    const view = render(
      <EtchAssetsProvider baseUrl="/etch/api" fetch={baseFetch} batchWindowMs={5}>
        <Probe />
        <EtchImage src="/etch/api/v1/pictures/cow?format=svg" alt="Cow" width={64} height={64} />
        <EtchImage
          src="/etch/api/v1/pictures/missing-a?format=svg"
          fallbackSrc="/fallback.svg"
          alt="Missing A"
          width={64}
          height={64}
        />
        <EtchImage
          src="/etch/api/v1/pictures/missing-b?format=svg"
          fallback={<span>custom fallback</span>}
          alt="Missing B"
        />
        <EtchImage src="/etch/api/v1/pictures/missing-c?format=svg" alt="Missing C" />
        <EtchImage src="/plain/photo.png" alt="Plain" />
        <EtchImage src={null} alt="Empty" />
        <PictureSources source={source}>
          <Picture name="noto:cat" label="Cat" />
          <Picture name="noto:dog" label="Dog" />
        </PictureSources>
      </EtchAssetsProvider>,
    );

    expect(screen.getByTestId("probe").textContent).toBe("true:/static/logo.png:false");
    expect(screen.getByRole("img", { name: "Cow" })).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("img", { name: "Plain" })).toHaveAttribute("src", "/plain/photo.png");

    await waitFor(() => {
      expect(screen.getByRole("img", { name: "Cow" }).getAttribute("src")).toMatch(/^blob:/);
      expect(screen.getByRole("img", { name: "Cat" }).getAttribute("src")).toMatch(/^blob:/);
      expect(screen.getByRole("img", { name: "Dog" }).getAttribute("src")).toContain("pictures/noto/dog.svg");
      expect(screen.getByRole("img", { name: "Missing A" })).toHaveAttribute("src", "/fallback.svg");
      expect(screen.getByText("custom fallback")).toBeInTheDocument();
      expect(screen.getByRole("img", { name: "Missing C" })).toHaveTextContent("Missing C");
    });

    expect(postPaths).toHaveLength(1);
    expect(postPaths[0]).toHaveLength(6);

    // Triggering img onError falls back cleanly for both EtchImage and Picture.
    fireEvent.error(screen.getByRole("img", { name: "Cow" }));
    expect(screen.getByRole("img", { name: "Cow" })).toHaveTextContent("Cow");
    fireEvent.error(screen.getByRole("img", { name: "Cat" }));
    expect(screen.getByRole("img", { name: "Cat" })).toHaveAttribute(
      "src",
      expect.stringContaining("pictures/noto/cat.svg"),
    );

    // Unmounting disposes the internally created provider loader and revokes all blob URLs.
    await act(async () => {
      view.unmount();
    });
    expect(mocks.live.size).toBe(0);
  });

  it("does not dispose a caller-supplied loader on unmount", () => {
    installObjectUrlMock();
    const fetcher = createBulkEtchFetch({
      baseUrl: "/etch/api",
      fetch: vi.fn(async () => new Response(packBundle([]), { headers: { "Content-Type": BUNDLE_MEDIA_TYPE } })),
    });
    const loader = createBulkAssetUrls(fetcher);
    const disposeSpy = vi.spyOn(loader, "dispose");
    const view = render(
      <EtchAssetsProvider assets={loader}>
        <EtchImage src="/static/a.png" alt="A" />
      </EtchAssetsProvider>,
    );
    view.unmount();
    expect(disposeSpy).not.toHaveBeenCalled();
  });

  it("keeps the owned loader usable after StrictMode effect replay", async () => {
    const mocks = installObjectUrlMock();
    const baseFetch = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const { paths } = JSON.parse(String(init?.body)) as { paths: string[] };
      return new Response(
        packBundle(
          paths.map((p) => ({
            path: p,
            status: 200,
            contentType: "image/svg+xml",
            body: SVG_BYTES,
            headers: { "Cache-Control": "public, max-age=60" },
          })),
        ),
        { headers: { "Content-Type": BUNDLE_MEDIA_TYPE } },
      );
    });
    const view = render(
      <StrictMode>
        <EtchAssetsProvider baseUrl="/etch/api" fetch={baseFetch} batchWindowMs={1}>
          <EtchImage src="/etch/api/v1/pictures/owl?format=svg" alt="Owl" />
        </EtchAssetsProvider>
      </StrictMode>,
    );
    await waitFor(() => {
      expect(screen.getByRole("img", { name: "Owl" }).getAttribute("src")).toMatch(/^blob:/);
    });
    expect(baseFetch).toHaveBeenCalledTimes(1);
    await act(async () => {
      view.unmount();
    });
    expect(mocks.live.size).toBe(0);
  });

  it("invalidates revoked blob state on A -> null -> A and A -> B -> A transitions", async () => {
    const mocks = installObjectUrlMock();
    let seq = 0;
    const baseFetch = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const { paths } = JSON.parse(String(init?.body)) as { paths: string[] };
      seq += 1;
      const body = enc.encode(`<svg xmlns="http://www.w3.org/2000/svg"><text>${seq}</text></svg>`);
      return new Response(
        packBundle(
          paths.map((p) => ({
            path: p,
            status: 200,
            contentType: "image/svg+xml",
            body,
            headers: { "Cache-Control": "no-store" },
          })),
        ),
        { headers: { "Content-Type": BUNDLE_MEDIA_TYPE } },
      );
    });
    const fetcher = createBulkEtchFetch({ baseUrl: "/etch/api", fetch: baseFetch, batchWindowMs: 1 });
    const loader = createBulkAssetUrls(fetcher);
    const urlA = "/etch/api/v1/pictures/alpha?format=svg";
    const urlB = "/etch/api/v1/pictures/beta?format=svg";

    const view = render(<EtchImage assets={loader} src={urlA} alt="Asset" />);
    let firstBlob = "";
    await waitFor(() => {
      firstBlob = screen.getByRole("img", { name: "Asset" }).getAttribute("src") ?? "";
      expect(firstBlob).toMatch(/^blob:/);
    });

    // A -> null revokes firstBlob; returning to A must show loading instead of the revoked URL.
    view.rerender(<EtchImage assets={loader} src={null} alt="Asset" />);
    expect(mocks.revoked).toContain(firstBlob);
    view.rerender(<EtchImage assets={loader} src={urlA} alt="Asset" />);
    expect(screen.getByRole("img", { name: "Asset" })).toHaveAttribute("aria-busy", "true");
    let secondBlob = "";
    await waitFor(() => {
      secondBlob = screen.getByRole("img", { name: "Asset" }).getAttribute("src") ?? "";
      expect(secondBlob).toMatch(/^blob:/);
      expect(secondBlob).not.toBe(firstBlob);
    });

    // A -> B -> A must also report loading until the fresh lease for A arrives.
    view.rerender(<EtchImage assets={loader} src={urlB} alt="Asset" />);
    view.rerender(<EtchImage assets={loader} src={urlA} alt="Asset" />);
    expect(screen.getByRole("img", { name: "Asset" })).toHaveAttribute("aria-busy", "true");
    await waitFor(() => {
      const thirdBlob = screen.getByRole("img", { name: "Asset" }).getAttribute("src") ?? "";
      expect(thirdBlob).toMatch(/^blob:/);
      expect(thirdBlob).not.toBe(secondBlob);
    });

    view.unmount();
    loader.dispose();
    expect(mocks.live.size).toBe(0);
  });

  it("preserves original byte-cache expiry when minting a blob URL after prefetch", async () => {
    vi.useFakeTimers();
    installObjectUrlMock();
    let calls = 0;
    const baseFetch = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      calls += 1;
      const { paths } = JSON.parse(String(init?.body)) as { paths: string[] };
      return new Response(
        packBundle(
          paths.map((p) => ({
            path: p,
            status: 200,
            contentType: "image/svg+xml",
            body: SVG_BYTES,
            headers: { "Cache-Control": "public, max-age=10" },
          })),
        ),
        { headers: { "Content-Type": BUNDLE_MEDIA_TYPE } },
      );
    });
    const fetcher = createBulkEtchFetch({ baseUrl: "/etch/api", fetch: baseFetch, batchWindowMs: 1 });
    const assets = createBulkAssetUrls(fetcher);
    const url = "/etch/api/v1/pictures/ttl?format=svg";
    const run = async <T,>(promise: Promise<T>): Promise<T> => {
      await vi.advanceTimersByTimeAsync(5);
      return promise;
    };

    await run(assets.prefetch([url]));
    expect(calls).toBe(1);

    await vi.advanceTimersByTimeAsync(9000);
    const lease1 = await run(assets.acquire(url));
    expect(calls).toBe(1);
    lease1!.release();

    // At t = 11s the original max-age=10 has expired; blob cache must refetch rather than reuse.
    await vi.advanceTimersByTimeAsync(2000);
    const lease2 = await run(assets.acquire(url));
    expect(calls).toBe(2);
    expect(lease2!.blobUrl).not.toBe(lease1!.blobUrl);
    lease2!.release();
    assets.dispose();
  });
});
