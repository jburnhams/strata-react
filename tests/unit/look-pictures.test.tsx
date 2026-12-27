import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { LookPicture, LookPictures, type LookPicturesProps } from "../../src/looks";
import { installFakeIntersectionObserver, renderWithStrata } from "../../src/testing";
import { server } from "../utils/server";
import { installFakeGpu, type FakeGpu } from "../utils/gpu";

// As look-viewer.test.tsx: strata-python's real look files and a real scene, over a GPU that is stood in for.

const fixture = (file: string) => readFileSync(`stories/fixtures/looks/${file}`);
/** Some looks' files in one, as strata-python's `looks.bundle()` has them all. */
const bundle = (...looks: string[]) => {
  const file = (name: string) => JSON.parse(fixture(`${name}.json`).toString()) as { shader: string[] };
  const names = looks.flatMap((name) => [`${name}.json`, ...file(name).shader]);
  return Object.fromEntries(names.map((name) => [name, fixture(name).toString()]));
};
let gpu: FakeGpu;
let screenful: ReturnType<typeof installFakeIntersectionObserver>;
let asked: string[];
beforeEach(() => {
  gpu = installFakeGpu();
  screenful = installFakeIntersectionObserver();
  asked = [];
  server.use(
    http.get("/looks/:file", ({ params }) => {
      asked.push(String(params.file));
      try {
        return HttpResponse.text(fixture(String(params.file)).toString());
      } catch {
        return new HttpResponse(null, { status: 404 });
      }
    }),
    http.get("/scene.json", () => (asked.push("scene.json"), HttpResponse.text(fixture("burger.json").toString()))),
    http.get("/scene.bin", () => HttpResponse.arrayBuffer(new Uint8Array(fixture("burger.bin")).buffer)),
  );
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 120, 120));
});
afterEach(() => {
  gpu.uninstall();
  screenful.uninstall();
  vi.restoreAllMocks();
});

const pictures = (names: string[], more: Partial<LookPicturesProps> = {}) => (
  <LookPictures looks="/looks/" scene="/scene.json" data="/scene.bin" {...more}>
    {names.map((n) => (
      <LookPicture key={n} look={n} label={n} still={`/${n}.png`} />
    ))}
  </LookPictures>
);
const still = (name: string) => document.querySelector(`img[src='/${name}.png']`);
const near = (name: string, yes = true) => screenful.intersect(screen.getByRole("img", { name }), yes);
const times = (pass: string) => gpu.drew.filter((d) => d === pass).length;

describe("LookPictures", () => {
  it("draws each look in the browser over its still, reading the scene once", async () => {
    renderWithStrata(pictures(["lamplit", "woodcut"]));
    expect(still("lamplit")).not.toBeNull();
    near("lamplit");
    near("woodcut");
    await waitFor(() => expect([still("lamplit"), still("woodcut")]).toEqual([null, null]));
    expect(times("show")).toBe(2);
    expect(asked.filter((f) => f === "scene.json")).toHaveLength(1);
    expect([...gpu.frame().slice(40, 42)]).toEqual([120, 120]);
  });

  it("asks for and draws nothing that is far from the screen", async () => {
    renderWithStrata(pictures(["lamplit", "woodcut"]));
    near("woodcut");
    await waitFor(() => expect(still("woodcut")).toBeNull());
    expect(asked).not.toContain("lamplit.json");
    expect(still("lamplit")).not.toBeNull();
  });

  it("fetches each file and makes each base look once, however many looks share it", async () => {
    const names = ["colour-halftone", "standard", "lamplit"];
    renderWithStrata(pictures(names));
    names.forEach((n) => near(n));
    await waitFor(() => expect(names.map(still)).toEqual([null, null, null]));
    expect(new Set(asked).size).toBe(asked.length);
    expect(gpu.code).toHaveLength(4); // the three looks and the program that shows them; the first is laid over the second
  });

  it("reads every look from one file when it is given one, and says when a look is not in it", async () => {
    server.use(
      http.get("/looks.json", () => (asked.push("looks.json"), HttpResponse.json(bundle("lamplit", "woodcut")))),
    );
    renderWithStrata(pictures(["watercolour", "lamplit", "woodcut"], { looks: "/looks.json?v=1" }));
    ["watercolour", "lamplit", "woodcut"].forEach((n) => near(n));
    await waitFor(() => expect([still("lamplit"), still("woodcut")]).toEqual([null, null]));
    expect(still("watercolour")).not.toBeNull();
    expect(asked.filter((f) => f !== "scene.json")).toEqual(["looks.json"]);
  });

  it("asks for the one file of looks again after it could not be had", async () => {
    let down = true;
    server.use(
      http.get("/later.json", () => {
        asked.push("later.json");
        if (down) return new HttpResponse(null, { status: 503 });
        return HttpResponse.json(bundle("woodcut"));
      }),
    );
    const { rerender } = renderWithStrata(pictures(["woodcut"], { looks: "/later.json" }));
    near("woodcut");
    await waitFor(() => expect(asked).toContain("later.json"));
    down = false;
    const view = { target: [0, 0, 0], distance: 5, yaw: 9, pitch: 0 } as const;
    await waitFor(() => {
      rerender(pictures(["woodcut"], { looks: "/later.json", view: { ...view } }));
      expect(still("woodcut")).toBeNull();
    });
  });

  it("makes the next looks ready before the one in front is drawn", async () => {
    let go = () => {};
    const held = new Promise<void>((resolve) => (go = resolve));
    server.use(
      http.get("/looks/lamplit.json", async () => {
        await held;
        return HttpResponse.text(fixture("lamplit.json").toString());
      }),
    );
    renderWithStrata(pictures(["lamplit", "woodcut"]));
    near("lamplit");
    near("woodcut");
    await waitFor(() => expect(asked).toContain("woodcut.json"));
    expect(times("show")).toBe(0);
    go();
    await waitFor(() => expect([still("lamplit"), still("woodcut")]).toEqual([null, null]));
  });

  it("draws the ones on screen again when the view turns", async () => {
    const { rerender } = renderWithStrata(pictures(["lamplit", "woodcut"]));
    near("lamplit");
    await waitFor(() => expect(times("show")).toBe(1));
    const before = [...gpu.frame().slice(0, 16)];
    rerender(pictures(["lamplit", "woodcut"], { view: { target: [0, 0, 0], distance: 5, yaw: 20, pitch: 0 } }));
    await waitFor(() => expect(times("show")).toBe(2));
    expect([...gpu.frame().slice(0, 16)]).not.toEqual(before);
    expect(asked.filter((f) => f === "lamplit.json")).toHaveLength(1);
  });

  it("reaches every picture while the view never stops turning", async () => {
    const names = ["lamplit", "woodcut", "watercolour"];
    const at = (yaw: number) => pictures(names, { view: { target: [0, 0, 0], distance: 5, yaw, pitch: 0 } });
    const { rerender } = renderWithStrata(at(0));
    names.forEach((n) => near(n));
    let yaw = 0;
    const turning = setInterval(() => rerender(at(++yaw)), 4);
    await waitFor(() => expect(names.map(still)).toEqual([null, null, null]));
    clearInterval(turning);
  });

  it("keeps the still of a look that cannot be had, and draws the next", async () => {
    renderWithStrata(pictures(["sparkles", "woodcut"]));
    near("sparkles");
    near("woodcut");
    await waitFor(() => expect(still("woodcut")).toBeNull());
    expect(still("sparkles")).not.toBeNull();
  });

  it("keeps the stills where there is no WebGPU, and says so where there is no still", async () => {
    gpu.uninstall();
    gpu = installFakeGpu({ adapter: false });
    renderWithStrata(
      <LookPictures looks="/looks/" scene="/scene.json" data="/scene.bin">
        <LookPicture look="lamplit" label="With" still="/lamplit.png" />
        <LookPicture look="woodcut" label="Without" />
      </LookPictures>,
    );
    expect(await screen.findByText("No picture")).toBeInTheDocument();
    expect(still("lamplit")).not.toBeNull();
  });

  it("begins again when the GPU is taken away, and frees everything when it leaves", async () => {
    const { unmount } = renderWithStrata(pictures(["lamplit"]));
    near("lamplit");
    await waitFor(() => expect(times("show")).toBe(1));
    gpu.lose();
    await waitFor(() => expect(times("show")).toBe(2));
    unmount();
    expect(gpu.alive()).toBe(0);
  });

  it("says where a picture belongs when it is put elsewhere", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => renderWithStrata(<LookPicture look="lamplit" label="Alone" />)).toThrow("inside LookPictures");
  });
});
