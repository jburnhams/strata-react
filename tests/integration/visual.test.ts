import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// strata-react/visual as an app uses it: a throwaway app folder with the package and its peers
// linked into node_modules, a TypeScript config loaded through Vite, the strata-visual command
// run from the built bin, and real Chromium. The app is a page with no stories that fetches its
// data, so this is route mode with MSW states, the case strata-listory needs.

import { decode } from "../../src/visual/compare";

const root = fileURLToPath(new URL("../..", import.meta.url));
const bin = join(root, "bin/strata-visual.js");
let app: string;

function run(args: string[], env: Record<string, string> = {}) {
  const r = spawnSync(process.execPath, [bin, ...args], {
    cwd: app,
    encoding: "utf8",
    env: { ...process.env, CI: "", ...env },
    timeout: 120_000,
  });
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
}

function config(states: string, handlers = `[greeting("Kiln 2 is cooling")]`, extra = "") {
  writeFileSync(
    join(app, "strata-visual.config.ts"),
    `import { defineVisualConfig } from "strata-react/visual";
import { delay, http, HttpResponse } from "msw";
const greeting = (text: string) => http.get("/api/greeting", () => HttpResponse.json({ text }));
export default defineVisualConfig({
  themes: ["light", "dark"],${extra}
  app: {
    dir: "dist",
    base: "/app/",
    handlers: ${handlers},
    routes: [{ name: "home", path: "/", states: ${states} }],
  },
});
`,
  );
}

beforeAll(() => {
  app = mkdtempSync(join(tmpdir(), "strata-visual-app-"));
  mkdirSync(join(app, "node_modules"));
  symlinkSync(root, join(app, "node_modules/strata-react"), "dir");
  for (const dep of ["msw", "vite", "playwright"])
    symlinkSync(join(root, "node_modules", dep), join(app, "node_modules", dep), "dir");
  writeFileSync(
    join(app, "package.json"),
    JSON.stringify({ name: "app", type: "module", devDependencies: { playwright: "1.63.0" } }),
  );
  // The app: shows that it is loading, fetches its greeting and renders it or an error, light or
  // dark from the .dark class.
  // Its face is bundled (a fontsource file served with the build), as the runner requires; with
  // ?font=system the text falls back to the machine's sans-serif instead.
  mkdirSync(join(app, "dist"));
  copyFileSync(
    join(root, "node_modules/@fontsource-variable/public-sans/files/public-sans-latin-wght-normal.woff2"),
    join(app, "dist/public-sans.woff2"),
  );
  writeFileSync(
    join(app, "dist/index.html"),
    `<!doctype html><html><head><style>
  @font-face { font-family: "Public Sans"; src: url(/app/public-sans.woff2) format("woff2"); font-weight: 100 900; }
  body { margin: 0; font: 20px/1.4 "Public Sans"; background: #fafaf8; color: #222; }
  body.system { font-family: sans-serif; }
  body.pseudo #root::before { content: "\\2318"; font-family: sans-serif; }
  .dark body { background: #1c1b19; color: #eee; }
  h1 { margin: 16px; font-size: 24px; }
</style></head><body><div id="root"></div><script type="module">
  const query = new URLSearchParams(location.search);
  document.body.className = query.get("font") ?? "";
  if (query.has("lazy")) {
    // A picture that waits until it is near the window, two windows down the page (what Thumbnail does).
    document.body.insertAdjacentHTML("beforeend", "<div style='height: 2400px'></div><div id='pic' style='height: 80px; background: #888'></div>");
    new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) document.getElementById("pic").style.background = "#d22"; }).observe(document.getElementById("pic"));
  }
  const root = document.getElementById("root");
  root.innerHTML = "<p aria-busy='true'>Loading the kiln room</p>";
  const r = await fetch("/api/greeting");
  root.innerHTML = r.ok ? "<h1></h1>" : "<p role='alert'>The server could not answer.</p>";
  if (r.ok) root.firstChild.textContent = (await r.json()).text;
</script></body></html>`,
  );
}, 60_000);

afterAll(() => rmSync(app, { recursive: true, force: true }));

describe("strata-visual on an app's routes", () => {
  it("prints its usage", () => {
    const r = run(["--help"]);
    expect(r.code).toBe(0);
    expect(r.out).toContain("Usage: strata-visual");
  });

  it("writes a baseline per state and theme, then matches them", () => {
    config(`{ ready: [], error: [http.get("/api/greeting", () => new HttpResponse(null, { status: 503 }))] }`);
    const first = run(["--update"]);
    expect(first.out).toContain("Wrote 4 baselines.");
    expect(first.code).toBe(0);
    const baselines = join(app, "tests/visual/baselines");
    expect(readdirSync(baselines).sort()).toEqual([
      ".strata-visual.json",
      "home--error--wide--dark.png",
      "home--error--wide--light.png",
      "home--ready--wide--dark.png",
      "home--ready--wide--light.png",
    ]);
    expect(JSON.parse(readFileSync(join(baselines, ".strata-visual.json"), "utf8"))).toMatchObject({
      chromium: expect.any(String),
    });
    // Light and dark differ, and so do the two states.
    const png = (n: string) => readFileSync(join(baselines, `${n}.png`));
    expect(png("home--ready--wide--light").equals(png("home--ready--wide--dark"))).toBe(false);
    expect(png("home--ready--wide--light").equals(png("home--error--wide--light"))).toBe(false);

    const second = run([]);
    expect(second.out).toContain("4 of 4 screenshots match their baselines.");
    expect(second.code).toBe(0);
  }, 120_000);

  it("fails on a changed screen and writes actual, expected and diff images", () => {
    config(
      `{ ready: [http.get("/api/greeting", () => HttpResponse.json({ text: "Kiln 2 is safe to open" }))], error: [http.get("/api/greeting", () => new HttpResponse(null, { status: 503 }))] }`,
    );
    const r = run([]);
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/changed {2}home--ready--wide--light\.png: (size|\d+ pixels)/);
    expect(r.out).toContain("2 of 4 screenshots match");
    const output = join(app, "tests/visual/output");
    for (const suffix of ["actual", "expected"])
      expect(existsSync(join(output, `home--ready--wide--light.${suffix}.png`))).toBe(true);
  }, 120_000);

  it("fails a shot whose page makes a request no handler answers", () => {
    config(`{ ready: [] }`, "[]");
    const r = run(["--filter", "home--ready--wide--light"]);
    expect(r.code).toBe(1);
    expect(r.out).toContain("error    home--ready--wide--light.png: no handler for GET /api/greeting");
  }, 120_000);

  it("fails a shot whose text is drawn in a system font, naming the face, or warns when told to", () => {
    const states = `{ system: { path: "/?font=system" }, pseudo: { path: "/?font=pseudo" } }`;
    config(states, undefined, `\n  baselines: "tests/visual/fonts",`);
    const strict = run(["--update"]);
    expect(strict.code).toBe(1);
    expect(strict.out).toMatch(
      /error {4}home--system--wide--light\.png: text in a system font, which differs by machine .*: "[^"]+" in <h1> "Kiln 2 is cooling"/,
    );
    // Generated content on an element with no text of its own counts too.
    expect(strict.out).toMatch(
      /error {4}home--pseudo--wide--light\.png: text in a system font.*: "[^"]+" in <div::before>/,
    );
    config(states, undefined, `\n  baselines: "tests/visual/fonts",\n  systemFonts: "warn",`);
    const lenient = run(["--update"]);
    expect(lenient.code).toBe(0);
    expect(lenient.out).toMatch(/warning {2}home--system--wide--dark\.png: text in a system font/);
    rmSync(join(app, "tests/visual/fonts"), { recursive: true, force: true });
  }, 120_000);

  it("pins the system face so text in it is not a system-font fault (issue #342)", () => {
    const dejavu = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf";
    expect(existsSync(dejavu), "this test pins DejaVu Sans, which Ubuntu runners have").toBe(true);
    config(
      `{ system: { path: "/?font=system" } }`,
      undefined,
      `\n  baselines: "tests/visual/pinned",\n  themes: ["light"],\n  systemFonts: { pin: "DejaVu Sans", files: [${JSON.stringify(dejavu)}] },`,
    );
    const pinned = run(["--update"]);
    expect(pinned.out).not.toContain("system font");
    expect(pinned.code).toBe(0);
    rmSync(join(app, "tests/visual/pinned"), { recursive: true, force: true });
  }, 120_000);

  it("scrolls a tall page through first so pictures that wait to be near the window are in the baseline (issue #273)", () => {
    const states = `{ lazy: { path: "/?lazy=1" } }`;
    const lastRow = (name: string, dir: string) => {
      const img = decode(readFileSync(join(app, dir, `${name}.png`)));
      const at = ((img.height - 20) * img.width + 40) * 4;
      return [img.data[at], img.data[at + 1], img.data[at + 2]];
    };
    config(states, undefined, `\n  baselines: "tests/visual/lazy",\n  themes: ["light"],`);
    expect(run(["--update"]).code).toBe(0);
    expect(lastRow("home--lazy--wide--light", "tests/visual/lazy")).toEqual([0xdd, 0x22, 0x22]);
    config(states, undefined, `\n  baselines: "tests/visual/lazy-off",\n  themes: ["light"],\n  scrollThrough: false,`);
    expect(run(["--update"]).code).toBe(0);
    expect(lastRow("home--lazy--wide--light", "tests/visual/lazy-off")).toEqual([0x88, 0x88, 0x88]); // still its grey box
    rmSync(join(app, "tests/visual/lazy"), { recursive: true, force: true });
    rmSync(join(app, "tests/visual/lazy-off"), { recursive: true, force: true });
  }, 120_000);

  it("exits with an error, and does not hang, on a bad route name or concurrency", () => {
    writeFileSync(
      join(app, "strata-visual.config.ts"),
      `export default { app: { dir: "dist", routes: [{ name: "Home page", path: "/" }] } };\n`,
    );
    const name = run([]);
    expect(name.code).toBe(1);
    expect(name.out).toContain('route name "Home page" must be lower-case');
    config(`{ ready: [] }`);
    const workers = run(["--concurrency", "four"]);
    expect(workers.code).toBe(1);
    expect(workers.out).toContain("concurrency must be a whole number");
  }, 60_000);

  it("reports obsolete baselines, removes them on update, and in CI fails a shot with no baseline", () => {
    config(
      `{ ready: [], loading: [http.get("/api/greeting", async () => { await delay("infinite"); return HttpResponse.json({}); })] }`,
    );
    const ci = run([], { CI: "true" });
    expect(ci.code).toBe(1);
    expect(ci.out).toContain("new      home--loading--wide--light.png");
    expect(ci.out).toContain("obsolete home--error--wide--light.png (run with --update to remove)");
    const update = run(["--update"]);
    expect(update.code).toBe(0);
    expect(update.out).toContain("removed 2 obsolete");
    expect(readdirSync(join(app, "tests/visual/baselines")).filter((f) => f.includes("error"))).toEqual([]);
  }, 120_000);
});

describe("strata-react/visual from the built package", () => {
  it("exports the runner, the shot builders and the comparison", async () => {
    const mod = await import(pathToFileURL(join(root, "dist/visual.js")).href);
    for (const name of [
      "runVisual",
      "defineVisualConfig",
      "storybookShots",
      "routeShots",
      "compare",
      "serveStatic",
      "viewports",
    ]) {
      expect(mod[name], name).toBeDefined();
    }
  });

  it("serves a build with history fallback for pages only, under its base", async () => {
    const { serveStatic } = await import(pathToFileURL(join(root, "dist/visual.js")).href);
    const server = await serveStatic(join(app, "dist"), { spa: true, base: "/app/" });
    try {
      const page = await fetch(new URL("review/42", server.url), {
        headers: { accept: "text/html" },
      });
      expect(page.status).toBe(200);
      expect(await page.text()).toContain('<div id="root">');
      expect(
        (
          await fetch(new URL("api/missing", server.url), {
            headers: { accept: "application/json" },
          })
        ).status,
      ).toBe(404);
      expect((await fetch(new URL("/elsewhere", server.url), { headers: { accept: "text/html" } })).status).toBe(404);
      expect((await fetch(`${server.url}..%2f..%2fpackage.json`)).status).toBe(404);
    } finally {
      await server.close();
    }
  });

  // Issue #242: an app built with a relative `base: './'` finds its assets on a nested route because its
  // own server gives every page a <base href>; the runner's file server does the same, and a build whose
  // assets are missing fails the shot instead of writing an empty baseline.
  describe("a build with a relative base on a nested route", () => {
    const relative = () => {
      mkdirSync(join(app, "dist-relative"), { recursive: true });
      writeFileSync(
        join(app, "dist-relative/index.html"),
        `<!doctype html><html><head><title>x</title></head><body><div id="root"></div><script type="module" src="./main.js"></script></body></html>`,
      );
      writeFileSync(
        join(app, "dist-relative/main.js"),
        `document.getElementById("root").innerHTML = "<h1>The book</h1>";`,
      );
      writeFileSync(
        join(app, "strata-visual.config.ts"),
        `import { defineVisualConfig } from "strata-react/visual";
export default defineVisualConfig({ themes: ["light"], systemFonts: "allow", app: { dir: "dist-relative", routes: [{ name: "book", path: "/books/1", states: { ready: [] } }] } });
`,
      );
    };

    it("takes the shots named in `alone` after the rest", () => {
      relative();
      writeFileSync(
        join(app, "strata-visual.config.ts"),
        `import { defineVisualConfig } from "strata-react/visual";
export default defineVisualConfig({ themes: ["light"], systemFonts: "allow", alone: ["first"], app: { dir: "dist-relative", routes: [{ name: "first", path: "/books/1", states: { ready: [] } }, { name: "second", path: "/books/2", states: { ready: [] } }] } });
`,
      );
      rmSync(join(app, "tests/visual/baselines"), { recursive: true, force: true });
      const { out, code } = run(["--update"]);
      expect(code, out).toBe(0);
      // Listed first, written last: each baseline's time says when its shot was taken.
      const taken = (name: string) =>
        statSync(join(app, `tests/visual/baselines/${name}--ready--wide--light.png`)).mtimeMs;
      expect(taken("first")).toBeGreaterThan(taken("second"));
    }, 120_000);

    it("loads its script and writes a real baseline", () => {
      relative();
      rmSync(join(app, "tests/visual/baselines"), { recursive: true, force: true });
      const r = run(["--update"]);
      expect(r.out).toContain("Wrote 1 baseline");
      expect(r.code).toBe(0);
    }, 120_000);

    it("fails a shot whose script never arrived", () => {
      relative();
      rmSync(join(app, "dist-relative/main.js"));
      writeFileSync(
        join(app, "dist-relative/index.html"),
        `<!doctype html><html><head><title>x</title></head><body><div id="root"><p>shell</p></div><script type="module" src="./gone.js"></script></body></html>`,
      );
      const r = run(["--update"]);
      expect(r.code).toBe(1);
      expect(r.out).toMatch(/script \/gone\.js failed with 404/);
    }, 120_000);
  });
});
