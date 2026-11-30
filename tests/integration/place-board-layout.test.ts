// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { compile } from "@tailwindcss/node";
import { Scanner } from "@tailwindcss/oxide";
import { chromium, type Browser } from "playwright";
import { launchChromium } from "../../src/visual/browser";

// How long a real browser takes to lay out a PlaceBoard, which jsdom cannot tell (it has no layout). A board
// with pieces in its basket once took over a second per layout in Chromium (Flashtap's owner, 2026-11-28: "click
// to put in basket waits a good couple of seconds"), because each piece is a size container (`@container`, for its
// picture's `cqi` cap) and `aspect-square`, inside grids that stretched it: each stretch laid it out again and re-ran
// its container query, nested grid by grid. The built component, rendered to HTML, on strata.css compiled as an app
// compiles it, in the Chromium the visual tests use; a layout is forced by changing the board's width.
// Without the fix, in five grids, the page did not finish its first layout in 30 s; with it a layout takes about 1 ms.

const root = fileURLToPath(new URL("../..", import.meta.url));
let browser: Browser;

beforeAll(async () => {
  browser = (await launchChromium(chromium)).browser;
});
afterAll(() => browser?.close());

async function css(page: string) {
  const app = mkdtempSync(join(tmpdir(), "strata-place-"));
  mkdirSync(join(app, "node_modules"));
  symlinkSync(root, join(app, "node_modules/strata-react"), "dir");
  symlinkSync(join(root, "node_modules/tailwindcss"), join(app, "node_modules/tailwindcss"), "dir");
  writeFileSync(join(app, "page.html"), page);
  try {
    const compiler = await compile(
      `@import "tailwindcss";\n@import "strata-react/strata.css";\n@source "./page.html";\n`,
      {
        base: app,
        onDependency: () => undefined,
      },
    );
    return compiler.build(new Scanner({ sources: compiler.sources }).scan());
  } finally {
    rmSync(app, { recursive: true, force: true });
  }
}

describe("PlaceBoard in a browser", () => {
  it("lays out a basket with pieces in it in milliseconds, not seconds", async () => {
    const { PlaceBoard } = await import(pathToFileURL(join(root, "dist/index.js")).href);
    const pieces = ["🐔", "🐮", "🐷", "🐑", "🐴", "🦆", "🐐"].map((picture, i) => ({ id: `p${i}`, picture }));
    // Three in the basket, as after three taps: the case that took over a second a layout.
    const board = renderToStaticMarkup(
      React.createElement(PlaceBoard, {
        label: "Put 5 chickens in the basket",
        pieces,
        pieceKey: (p: { id: string }) => p.id,
        pieceLabel: () => "chicken",
        renderPiece: (p: { picture: string }) => p.picture,
        places: [{ id: "basket" }],
        placeKey: (s: { id: string }) => s.id,
        placeLabel: () => "the basket",
        placement: { p0: "basket", p1: "basket", p2: "basket" },
        onMove: () => undefined,
        pileLabel: "Chickens",
        marks: { held: "Picked up", right: "Right", wrong: "Not yet" },
        stretch: true,
        beckon: true,
        check: { label: "Check", onCheck: () => undefined },
      }),
    );
    const page = await browser.newPage({ viewport: { width: 810, height: 1080 } });
    try {
      // Inside grids, as an app's shell and screen put it (Flashtap's play screen sits in five): each one that
      // stretches it lays it out again, so the cost multiplied with every grid around the board.
      const shell = (inner: string, n: number): string =>
        n === 0 ? inner : `<div class="grid gap-6">${shell(inner, n - 1)}</div>`;
      await page.setContent(
        `<!doctype html><style>${await css(`<div class="grid gap-6"></div>${board}`)}</style><main id="m">${shell(board, 5)}</main>`,
      );
      const times = await page.evaluate(() => {
        const m = document.getElementById("m")!;
        const out: number[] = [];
        for (let i = 0; i < 6; i++) {
          m.style.paddingLeft = `${i % 2}px`;
          const t = performance.now();
          void m.offsetHeight;
          out.push(performance.now() - t);
        }
        return out;
      });
      // About 1 ms; the margin is wide so a slow runner never fails it.
      expect(Math.max(...times.slice(1))).toBeLessThan(100);
    } finally {
      await page.close();
    }
  }, 60_000);
});
