import { describe, expect, it } from "vite-plus/test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isMissingBrowser, localChromiums } from "../../src/visual/browser";

// Which Chromium strata-visual falls back to when Playwright's pinned build is not downloaded.

function touch(path: string) {
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, "");
}

describe("localChromiums", () => {
  it("lists the override, then Playwright's builds newest first (headless shell first), and only what exists", () => {
    const root = mkdtempSync(join(tmpdir(), "pw-"));
    const home = mkdtempSync(join(tmpdir(), "home-"));
    try {
      const shell = (n: number) =>
        join(root, `chromium_headless_shell-${n}`, "chrome-headless-shell-linux64", "chrome-headless-shell");
      const full = join(home, ".cache", "ms-playwright", "chromium-1243", "chrome-linux64", "chrome");
      const own = join(root, "my-chrome");
      touch(shell(1243));
      touch(shell(1255));
      touch(full);
      touch(own);
      mkdirSync(join(root, "chromium_headless_shell-old")); // not a build number: ignored
      const found = localChromiums({ PLAYWRIGHT_BROWSERS_PATH: root, STRATA_VISUAL_CHROMIUM: own }, home);
      // The machine's own /opt/pw-browsers or system Chromium may sit between them; the order is what counts.
      const mine = found.filter((p) => p.startsWith(root) || p.startsWith(home));
      expect(mine).toEqual([own, shell(1255), shell(1243), full]);
      expect(found[0]).toBe(own);
      expect(found.every((p) => !p.includes("missing"))).toBe(true);
    } finally {
      rmSync(root, { recursive: true, force: true });
      rmSync(home, { recursive: true, force: true });
    }
  });

  it("skips folders that are not there and a browsers path of 0", () => {
    const home = mkdtempSync(join(tmpdir(), "home-"));
    try {
      const found = localChromiums(
        { PLAYWRIGHT_BROWSERS_PATH: "0", STRATA_VISUAL_CHROMIUM: join(home, "missing") },
        home,
      );
      expect(found.some((p) => p.startsWith(home))).toBe(false);
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });
});

describe("isMissingBrowser", () => {
  it("tells a missing download from any other launch failure", () => {
    expect(
      isMissingBrowser(new Error("browserType.launch: Executable doesn't exist at /x/chrome-headless-shell")),
    ).toBe(true);
    expect(isMissingBrowser(new Error("browserType.launch: Target page, context or browser has been closed"))).toBe(
      false,
    );
    expect(isMissingBrowser("Executable doesn't exist")).toBe(false);
  });
});
