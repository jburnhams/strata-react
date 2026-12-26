// Which Chromium a run launches. Jonathan, 2026-11-30: "always use local chromium and only download
// if absent or inaccessible". Playwright's own pinned build comes first, since that is what CI
// downloads and what wrote the baselines. When it is not on this machine (a cloud session whose
// network refuses Playwright's CDN, a laptop where another app's Playwright fetched a different
// build), the run uses a Chromium the machine already has instead of failing, and says which.
//
// Evidence that another build is good enough: on 2026-11-30 Chromium 158 (Playwright's 1243 build)
// matched 555 of the 556 Data stories CI's 159 wrote exactly and the last within tolerance, because
// hinting and LCD text are off and both images are blurred before comparing (see `compare.ts`).
// A shot that differs on such a run says the browser differed (the `.strata-visual.json` warning).
import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { Browser, BrowserType, LaunchOptions } from "playwright";

// Where Playwright keeps its browsers on each OS, and its relative path to the binary in each kind
// of build folder. Headless shell first: it is what `chromium.launch()` itself runs headless.
const builds: readonly [prefix: string, paths: readonly string[]][] = [
  [
    "chromium_headless_shell-",
    [
      "chrome-headless-shell-linux64/chrome-headless-shell",
      "chrome-linux/headless_shell",
      "chrome-headless-shell-mac-arm64/chrome-headless-shell",
      "chrome-headless-shell-mac-x64/chrome-headless-shell",
      "chrome-headless-shell-win64/chrome-headless-shell.exe",
    ],
  ],
  [
    "chromium-",
    [
      "chrome-linux64/chrome",
      "chrome-linux/chrome",
      "chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing",
      "chrome-mac/Chromium.app/Contents/MacOS/Chromium",
      "chrome-win64/chrome.exe",
      "chrome-win/chrome.exe",
    ],
  ],
];

const system = [
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
];

/** Chromium binaries already on this machine, best first: `STRATA_VISUAL_CHROMIUM`, then Playwright's builds (newest first) in `PLAYWRIGHT_BROWSERS_PATH`, its per-user cache and `/opt/pw-browsers`, then a system Chromium or Chrome. Only paths that exist. */
export function localChromiums(env: NodeJS.ProcessEnv = process.env, home = homedir()): string[] {
  const roots = [
    env.PLAYWRIGHT_BROWSERS_PATH,
    join(home, ".cache", "ms-playwright"),
    join(home, "Library", "Caches", "ms-playwright"),
    env.LOCALAPPDATA ? join(env.LOCALAPPDATA, "ms-playwright") : undefined,
    "/opt/pw-browsers",
  ].filter((r): r is string => Boolean(r) && r !== "0");
  const found: string[] = [];
  if (env.STRATA_VISUAL_CHROMIUM) found.push(env.STRATA_VISUAL_CHROMIUM);
  for (const [prefix, paths] of builds)
    for (const root of roots) {
      let dirs: string[] = [];
      try {
        dirs = readdirSync(root).filter((d) => d.startsWith(prefix) && /^\d+$/.test(d.slice(prefix.length)));
      } catch {
        continue; // no such folder on this machine
      }
      dirs.sort((a, b) => Number(b.slice(prefix.length)) - Number(a.slice(prefix.length)));
      for (const d of dirs) for (const p of paths) found.push(join(root, d, p));
    }
  found.push(...system);
  return [...new Set(found)].filter((p) => existsSync(p));
}

/** Whether a launch failed because Playwright's pinned build is not downloaded (as opposed to a crash). */
export const isMissingBrowser = (error: unknown) =>
  error instanceof Error && /Executable doesn't exist|browserType\.launch: .*(not found|ENOENT)/i.test(error.message);

/** Launches Playwright's pinned Chromium, or when it is not downloaded the first local one that starts (`localChromiums`). `fellBack` names the binary used instead, for a warning. */
export async function launchChromium(
  chromium: BrowserType,
  options: LaunchOptions = {},
): Promise<{ browser: Browser; fellBack?: string }> {
  try {
    return { browser: await chromium.launch(options) };
  } catch (error) {
    if (!isMissingBrowser(error)) throw error;
    for (const executablePath of localChromiums()) {
      const browser = await chromium.launch({ ...options, executablePath }).catch(() => undefined);
      if (browser) return { browser, fellBack: executablePath };
    }
    throw error;
  }
}

/**
 * Software WebGPU for headless shots. Without these a runner with no GPU either has no adapter, or has one
 * whose canvas screenshots as blank white (measured 2026-12-26: only this set drew the canvas).
 */
export const WEBGPU_ARGS = [
  "--enable-unsafe-webgpu",
  "--enable-unsafe-swiftshader",
  "--enable-features=Vulkan",
  "--use-vulkan=swiftshader",
  "--use-angle=swiftshader",
  "--disable-vulkan-surface",
];
