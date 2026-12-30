import { describe, expect, it } from "vite-plus/test";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { compile } from "@tailwindcss/node";
import { Scanner } from "@tailwindcss/oxide";

// The built package, as an app sees it: its exports resolve, and its stylesheet compiles with
// Tailwind into the component classes on the app's theme, with the stock namespaces gone.

const root = fileURLToPath(new URL("../..", import.meta.url));
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

describe("package exports", () => {
  it("points every export at a file that exists", () => {
    for (const [key, target] of Object.entries<Record<string, string> | string>(pkg.exports)) {
      const files = typeof target === "string" ? [target] : Object.values(target);
      for (const f of files) expect(existsSync(join(root, f)), `${key} → ${f}`).toBe(true);
    }
  });

  it("exports the components and helpers from the ESM build", async () => {
    const mod = await import(pathToFileURL(join(root, "dist/index.js")).href);
    for (const name of [
      "Button",
      "IconButton",
      "AsyncButton",
      "DataView",
      "DataTable",
      "VirtualList",
      "InfiniteList",
      "LineChart",
      "Meter",
      "CompositionBar",
      "LinkCard",
      "LinkCardList",
      "AppShell",
      "Tabs",
      "Done",
      "TileStrip",
      "TileStripTrack",
      "TileStripChoice",
      "useTileStrip",
      "moveTile",
      "ThemeProvider",
      "useColorScheme",
      "ColorSchemeChoice",
      "colorSchemeScript",
      "useLoad",
      "useInfiniteLoad",
      "toLoad",
      "staleOf",
      "StaleNotice",
      "fetchJson",
      "cn",
      "format",
      "createBulkEtchFetch",
      "createBulkAssetUrls",
      "EtchAssetsProvider",
      "EtchImage",
      "useBulkAssetUrl",
      "useEtchAssets",
      "packBundle",
      "unpackBundle",
      "isBundleableEtchPath",
    ]) {
      expect(mod[name], name).toBeDefined();
    }
    expect(readFileSync(join(root, "dist/index.js"), "utf8")).not.toContain("@ignifx/");
    const testing = await import(pathToFileURL(join(root, "dist/testing.js")).href);
    for (const name of [
      "renderWithStrata",
      "renderRoutes",
      "createTestQueryClient",
      "installLayoutShims",
      "installFakeIntersectionObserver",
    ]) {
      expect(testing[name], name).toBeTypeOf("function");
    }
    const gamePhysics = await import(pathToFileURL(join(root, "dist/game-physics.js")).href);
    for (const name of ["parseGlbJson", "parseGltfPhysics", "attachGltfPhysics", "createKinematicSlideDriver"]) {
      expect(gamePhysics[name], name).toBeTypeOf("function");
    }
    const taxonomy = await import(pathToFileURL(join(root, "dist/taxonomy.js")).href);
    expect(taxonomy.createTaxonomyApi).toBeTypeOf("function");
  });

  it("keeps React, the router and TanStack Query out of the bundle", () => {
    const js = readdirSync(join(root, "dist"))
      .filter((f) => f.endsWith(".js"))
      .map((f) => readFileSync(join(root, "dist", f), "utf8"))
      .join("\n");
    for (const dep of [
      "react",
      "react-router",
      "@tanstack/react-query",
      "@tanstack/react-table",
      "react-aria-components",
    ]) {
      expect(js).toMatch(new RegExp(`from "${dep.replace("/", "\\/")}"`));
    }
    expect(js).not.toContain("__SECRET_INTERNALS");
  });

  it("leaves the development check to the app's bundler, so the warnings survive in the published build", () => {
    // `import.meta.env.DEV` is replaced by this package's own library build (always false), which
    // silently removed every development warning for apps. `process.env.NODE_ENV` is left alone.
    const js = readdirSync(join(root, "dist"))
      .filter((f) => f.endsWith(".js"))
      .map((f) => readFileSync(join(root, "dist", f), "utf8"))
      .join("\n");
    expect(js).not.toContain("import.meta.env");
    expect(js).toContain("process.env.NODE_ENV");
    expect(js).toContain("does not pass `title` through");
  });
});

// What an app must install follows from what each entry imports. Walk every entry's module graph
// through the built chunks and collect the packages it reaches: the main entry may use only
// dependencies and required peers, so the optional peers (msw, Testing Library, Playwright, Vite)
// stay optional for an app that never imports strata-react/testing or strata-react/visual.
describe("peer contract", () => {
  const dist = join(root, "dist");
  const optional = new Set(
    Object.keys(pkg.peerDependenciesMeta ?? {}).filter((p) => pkg.peerDependenciesMeta[p].optional),
  );
  const required = new Set(Object.keys(pkg.peerDependencies).filter((p) => !optional.has(p)));
  const deps = new Set(Object.keys(pkg.dependencies));
  // A specifier has no spaces, so a string that only ends in "from" ("Play from", FilmStrip's verb) is not read as one.
  const specifier = /(?:\bfrom|\bimport)\s*\(?\s*"([^"\s]+)"/g;
  const packageOf = (id: string) => (id.startsWith("@") ? id.split("/").slice(0, 2).join("/") : id.split("/")[0]);

  function packagesReached(entry: string) {
    const seen = new Set<string>();
    const packages = new Set<string>();
    const visit = (file: string) => {
      if (seen.has(file)) return;
      seen.add(file);
      for (const [, id] of readFileSync(join(dist, file), "utf8").matchAll(specifier)) {
        if (id.startsWith("./")) visit(id.slice(2));
        else if (!id.startsWith("node:")) packages.add(packageOf(id));
      }
    };
    visit(entry);
    return packages;
  }

  const entries = Object.entries<Record<string, string> | string>(pkg.exports)
    .map(([key, target]) => [key, typeof target === "string" ? target : target.import] as const)
    .filter(([, file]) => file?.endsWith(".js"))
    .map(([key, file]) => [key, file.replace("./dist/", "")] as const);

  it("lets the main entry reach only dependencies and required peers", () => {
    const reached = packagesReached("index.js");
    for (const p of reached) expect(deps.has(p) || required.has(p), `strata-react imports ${p}`).toBe(true);
    // The router and the query client are imported by the barrel itself, which is why they are
    // required peers and not optional ones (react-dom and tailwindcss are the app's, not imported).
    for (const p of ["react", "react-router", "@tanstack/react-query"]) expect(reached.has(p), p).toBe(true);
  });

  it("declares every package any entry imports", () => {
    for (const [key, file] of entries) {
      for (const p of packagesReached(file)) {
        expect(deps.has(p) || required.has(p) || optional.has(p), `${key} imports ${p}`).toBe(true);
      }
    }
  });

  it("keeps the search entry free of every package, React and Node included", () => {
    const search = readFileSync(join(dist, "search.js"), "utf8");
    expect(packagesReached("search.js").size).toBe(0);
    expect(search).not.toContain('"node:');
  });

  it("compiles the search sources with no DOM and no Node types, so they run in a worker and in Node", () => {
    const tsc = join(root, "node_modules/typescript7/bin/tsc");
    const flags = "--noEmit --strict --target ES2024 --lib ES2024 --module ESNext --moduleResolution Bundler";
    execFileSync(process.execPath, [tsc, ...flags.split(" "), "--ignoreConfig", "--types", "", "src/search/index.ts"], {
      cwd: root,
      stdio: "pipe",
    });
  });

  it("lets Node load the scene player and game entry, as an app's tests do", () => {
    for (const entry of ["dist/interactive.js", "dist/game.js", "dist/game-physics.js"]) {
      execFileSync(
        process.execPath,
        ["-e", `await import(${JSON.stringify(join(root, entry))})`, "--input-type=module"],
        {
          cwd: root,
          stdio: "pipe",
        },
      );
    }
  });

  it("keeps each optional peer behind the entry that needs it", () => {
    const reached = (key: string) => packagesReached(entries.find(([k]) => k === key)![1]);
    expect([...reached("./map")].filter((p) => optional.has(p))).toEqual(["leaflet"]);
    expect([...reached("./hls")].filter((p) => optional.has(p))).toEqual(["hls.js"]);
    expect([...reached("./looks")].filter((p) => optional.has(p))).toEqual([]);
    expect([...reached("./interactive")].filter((p) => optional.has(p)).sort()).toEqual([
      "@babylonjs/havok",
      "@babylonjs/lite",
    ]);
    expect([...reached("./play")].filter((p) => optional.has(p))).toEqual(["@dimforge/rapier2d-deterministic-compat"]);
    expect([...reached("./game")].filter((p) => optional.has(p)).sort()).toEqual([
      "@ignifx/2d",
      "@ignifx/audio",
      "@ignifx/core",
    ]);
    expect([...reached("./game-physics")].filter((p) => optional.has(p)).sort()).toEqual(["@ignifx/physics"]);
    expect([...reached("./testing")].filter((p) => optional.has(p))).toEqual(["@testing-library/react"]);
    expect([...reached("./visual")].filter((p) => optional.has(p)).sort()).toEqual(["msw", "playwright"]);
    expect([...reached("./api-types")].filter((p) => optional.has(p))).toEqual(["openapi-typescript"]);
  });
});

describe("strata.css in an app", () => {
  // `sheet` is the stylesheet the app imports; `own` is the app's own CSS (a screen that still uses stock classes).
  async function compileApp(sheet = "strata.css", own = "", ownTheme = sheet !== "strata.css") {
    const app = mkdtempSync(join(tmpdir(), "strata-app-"));
    mkdirSync(join(app, "node_modules"));
    symlinkSync(root, join(app, "node_modules/strata-react"), "dir");
    for (const dep of ["tailwindcss"])
      symlinkSync(join(root, "node_modules", dep), join(app, "node_modules", dep), "dir");
    // An app's own palette (what a product built before the default look brings), used with the bare contract.
    writeFileSync(
      join(app, "theme.css"),
      ownTheme ? readFileSync(join(root, "tests/integration/fixtures/own-theme.generated.css"), "utf8") : "",
    );
    writeFileSync(
      join(app, "page.tsx"),
      `<div className="bg-indigo-500 text-sm rounded-xl shadow-lg grid gap-4 bg-primary" />`,
    );
    const input = `@import "tailwindcss";\n@import "strata-react/${sheet}";\n@import "./theme.css";\n@source "./page.tsx";\n${own}`;
    try {
      const compiler = await compile(input, { base: app, onDependency: () => undefined });
      const scanner = new Scanner({ sources: compiler.sources });
      return compiler.build(scanner.scan());
    } finally {
      rmSync(app, { recursive: true, force: true });
    }
  }

  it("generates the classes the built components use", async () => {
    const css = await compileApp();
    for (const cls of [
      ".type-label",
      ".rounded-control",
      ".bg-primary",
      ".border-input",
      ".bg-danger-subtle",
      ".transition-state",
      ".press",
      ".h-\\(--control-h\\)",
    ]) {
      expect(css, cls).toContain(cls);
    }
  });

  it("makes the default look part of strata.css: its faces, roles and radii (2026-11-25)", async () => {
    const css = await compileApp("strata.css");
    expect(css).toMatch(/--font-sans:\s*"Instrument Sans Variable"/);
    expect(css).toMatch(/--font-mono:\s*"JetBrains Mono Variable"/);
    expect(css).toContain("Instrument Sans Variable");
    expect(css).not.toContain("Geist Variable");
    for (const role of [
      "--radius-control: 6px;",
      "--radius-surface: 10px;",
      "--radius-overlay: 14px;",
      "--title-stretch: 85%;",
    ]) {
      expect(css, role).toContain(role);
    }
    expect(css).toMatch(/\.bg-primary\s*{[^}]*var\(--primary\)/);
    expect(css).toMatch(/\.bg-danger-subtle\s*{[^}]*var\(--danger-subtle\)/);
  });

  it("lets an app override any part of the default look in a later block, or leave it with strata.bare.css", async () => {
    const own = await compileApp(
      "strata.css",
      `@theme { --radius-control: 2px; --font-sans: "Source Sans 3 Variable", sans-serif; }\n:root { --primary: red; }\n`,
    );
    expect(own).toContain("--radius-control: 2px;");
    expect(own).not.toContain("--radius-control: 6px;");
    expect(own).toMatch(/--font-sans:\s*"Source Sans 3 Variable",\s*sans-serif/);
    expect(own).toContain("--primary: red");
    // The bare contract is today's no-look behaviour: the old radii, Geist, and no roles until the app brings its own.
    const bare = await compileApp("strata.bare.css");
    expect(bare).toContain("--radius-control: 4px;");
    expect(bare).toContain("--radius-surface: 6px;");
    expect(bare).toMatch(/--font-sans:\s*"Geist Variable",\s*ui-sans-serif,\s*system-ui,\s*sans-serif/);
    expect(bare).not.toContain("Instrument Sans");
    const bareOwn = await compileApp(
      "strata.bare.css",
      `@theme { --font-sans: "Source Sans 3 Variable", sans-serif; }\n`,
    );
    expect(bareOwn).toMatch(/--font-sans:\s*"Source Sans 3 Variable",\s*sans-serif/);
    expect(bareOwn).not.toMatch(/--font-sans:\s*"Geist Variable"/);
  });

  it("brings the reading serif only when reading.css is imported", async () => {
    expect(
      await compileApp("strata.css", `@import "strata-react/reading.css";\n@source inline("font-reading");\n`),
    ).toContain("Source Serif 4 Variable");
    expect(await compileApp("strata.css")).not.toContain("Source Serif 4");
  });

  it("makes the type steps and a button's padding and icon roles with today's values as the defaults (issue #210)", async () => {
    const css = await compileApp();
    expect(css).toContain("font-size: var(--type-body-size, 1rem)");
    expect(css).toContain("line-height: var(--type-body-leading, 1.5rem)");
    expect(css).toContain("font-weight: var(--type-heading-weight, 600)");
    expect(css).toContain("font-size: var(--type-caption-size, 0.75rem)");
    for (const role of ["--control-px: 1rem", "--control-px-sm: 0.75rem", "--control-icon: 1rem"])
      expect(css, role).toContain(role);
    expect(css).toContain(".px-\\(--control-px\\)");
    expect(css).toContain(".px-\\(--control-px-sm\\)");
  });

  // Issue #225: an app that already uses stock classes adopts Strata one screen at a time.
  it("keeps the stock classes beside Strata's roles in migration mode, and clears them in normal mode", async () => {
    const own = `.card { @apply bg-stone-100 text-sm rounded-xl shadow-lg; }\n`;
    const migrating = await compileApp("strata.migrate.css", own);
    for (const cls of [".bg-indigo-500", ".text-sm", ".rounded-xl", ".shadow-lg", ".card"])
      expect(migrating, cls).toContain(cls);
    for (const cls of [
      ".type-label",
      ".rounded-control",
      ".bg-primary",
      ".border-input",
      ".transition-state",
      ".press",
    ])
      expect(migrating, cls).toContain(cls);
    // The stock font sizes really are there, not only the class names.
    expect(migrating).toMatch(/\.text-sm\s*{[^}]*font-size:/);
    await expect(compileApp("strata.css", own)).rejects.toThrow(/Cannot apply unknown utility class/);
  });

  it("makes strata.migrate.css from strata.bare.css and nothing else", () => {
    const strict = readFileSync(join(root, "dist/strata.bare.css"), "utf8");
    const migrate = readFileSync(join(root, "dist/strata.migrate.css"), "utf8");
    expect(strict).toContain("--color-*: initial;");
    expect(migrate).not.toContain("--color-*: initial;");
    expect(migrate).toContain("MIGRATION MODE");
    // Everything else is shared: the roles, the type steps, the plugin and the built components' source.
    for (const shared of [
      "--radius-control: 4px;",
      '@plugin "tailwindcss-react-aria-components";',
      '@source "./*.js";',
      "@utility type-label",
    ]) {
      expect(migrate, shared).toContain(shared);
      expect(strict, shared).toContain(shared);
    }
  });

  it("lists the stock classes still in use with strata-stock-classes", () => {
    const app = mkdtempSync(join(tmpdir(), "strata-stock-"));
    try {
      mkdirSync(join(app, "src"));
      writeFileSync(join(app, "src/screen.tsx"), `<p className="text-sm bg-stone-100 bg-primary" />`);
      const out = execFileSync(process.execPath, [join(root, "bin/strata-stock-classes.js"), join(app, "src")], {
        encoding: "utf8",
      });
      expect(out).toContain("screen.tsx:1  text-sm  (text size)");
      expect(out).toContain("screen.tsx:1  bg-stone-100  (colour)");
      expect(out).not.toContain("bg-primary  (");
      expect(() =>
        execFileSync(process.execPath, [join(root, "bin/strata-stock-classes.js"), "--fail", join(app, "src")], {
          stdio: "pipe",
        }),
      ).toThrow();
    } finally {
      rmSync(app, { recursive: true, force: true });
    }
  });

  it("removes Tailwind's stock palette, sizes, radii and shadows", async () => {
    const css = await compileApp();
    for (const cls of [".bg-indigo-500", ".text-sm", ".rounded-xl", ".shadow-lg"]) expect(css, cls).not.toContain(cls);
    expect(css).toContain(".gap-4");
  });
});
