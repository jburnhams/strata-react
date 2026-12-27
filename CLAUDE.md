# Working in strata-react

strata-react is Jonathan's **opinionated React + Tailwind framework for building product
frontends**: components, UX patterns, styles and the tooling to check them, in one package.
It is the implementation of the component-library design in
[`jburnhams/ux-research`](https://github.com/jburnhams/ux-research) (`ui-library/`, there
called by the placeholder name Plinth), and every rule below comes from that research. When a
rule here and the research disagree, the research's reasons win; fix this file.

First use: the live demos and examples in ux-research. Then other products.

## The stance

- **Opinionated about structure, behaviour, stack and (since 2026-11-25) a default look.** Jonathan:
  the theme is the default and an app opts out or overrides. `strata-react/strata.css` is the contract
  plus the look (`src/styles/theme.css`: petrol and marigold from `palette.mjs`, three radii, one
  tinted shadow, light and dark, Instrument Sans and JetBrains Mono); `strata-react/strata.bare.css`
  is the contract alone, with no colours and Geist as the only default, for an app with its own look (Tubes).
  An app that keeps `strata.css` overrides any value in a later `:root`, `.dark` or `@theme` block. A
  product with a subject still generates its own palette (`ux-design/skill/scripts/palette.mjs` in
  ux-research), because a default shared by every app is how products become the same product
  (ux-research `ux-slop-taxonomy.md` §1); the default is for apps that have not got one yet. Never
  change a value in `strata.bare.css` to restyle, so an opted-out app does not move; the look goes in `theme.css`.
- **Tailwind's stock namespaces are removed** (`--color-*`, `--text-*`, `--radius-*`,
  `--shadow-*`, `--font-*`), so `bg-indigo-500`, `text-sm`, `rounded-xl` and `shadow-lg` do not
  compile in a Strata app. Only the roles the theme names exist.
- **States are in the types.** Loading, empty, error, pending and done are props a component
  cannot be written without (`DataView` needs `skeleton` and `empty`, `AsyncButton` needs a
  `done` label, `IconButton` needs `label`, `Status` needs its word).
- **Operate first.** Tuned for app screens (dashboards, tables, forms). No hero, feature grid,
  pricing or testimonial blocks.
- **Character by frequency** (ux-research `ux-character.md`): nothing on actions done 100+ times
  a day, `press` on buttons, ordinary 150–350ms on overlays, one `Done` moment at the end of a
  rare flow; most character lives in words and in how the data is drawn.

## Dependencies: consult Jonathan first

**Adding, replacing or removing a dependency (runtime, peer or dev) needs Jonathan's decision
before it happens. This is critically important.** Spike on a scratch branch if you need to try
one, never leave it installed, and put the options to him (what it replaces, size, fit with the
token-only styling, alternatives). Updating a dependency is not one of these (below). The stack table below
is his decision; do not change it on your own. Same rule in ux-research's `CLAUDE.md`.

## Dependencies: stay current

**Updating needs no permission: stay current, major versions included.** A third-party release must be 48 hours old before we take it, in case it was hijacked; our own packages are exempt. `[tool.uv]` `exclude-newer`, `.npmrc` `min-release-age` and the Dependabot `cooldown` enforce this where the repo has them. Override it only with the owner's permission, per package, with a comment saying why (`exclude-newer-package` in `pyproject.toml`; `min-release-age-exclude[]` in `.npmrc`; and `cooldown.exclude` in `.github/dependabot.yml`, or Dependabot keeps holding it). Dependabot security updates skip the cooldown, and one can fail on a fix younger than 48 hours: that needs the same override.

## The stack (fixed; do not swap pieces without changing this file and the changelog)

| Concern | Choice | How it is used |
|---|---|---|
| Runtime for tooling | Node 26 (LTS) | `.nvmrc`, `engines`, every workflow; TypeScript targets ES2024. Apps need it too (`engines` is published): it is the floor, and apps upgrade rather than Strata carrying an older Node |
| UI | React 19, TypeScript 7 strict | Function components; `React.useId` for ids. `npm run typecheck` runs TypeScript 7's `tsc` (devDependency `typescript7`); `typescript` is `@typescript/typescript6`, the TypeScript 6 API that TypeDoc, Storybook's docgen, MSW and the `.d.ts` build still need (TS 7 ships no JS API) |
| Toolchain | Vite+ (`vite-plus`, `vp`) | Jonathan, 2026-11-26: one toolchain for build, test, lint and format, so every app is run the same way. `vp pack` (tsdown) builds the library, `vp test` is Vitest, `vp lint` is Oxlint, `vp fmt` is Oxfmt, `vp check` is both with warnings denied; Vite 8 (Rolldown) is the bundler for Storybook and the example app. Config is one `vite.config.ts` (`pack`, `lint`, `fmt` blocks). Test files import from `vite-plus/test`. `vite` and `vitest` are npm `overrides` pointing at Vite+'s builds, as `vp migrate` writes them; `vite-plus` is overridden to itself so Storybook's optional `vite-plus ^0.x` peer does not hold it back |
| Build | `vp pack` (tsdown) | Library build in the `pack` block of `vite.config.ts` (ESM only, bundled `.d.ts`, all deps external, one flat `dist/`); Storybook has its own `.storybook/vite.config.ts` |
| Styles | Tailwind v4 | `src/styles/strata.bare.css` (the contract) and `theme.css` (the look) are Tailwind source, joined into `strata.css` by `scripts/copy-css.mjs`; an app compiles them with its own overrides; `type-*` utilities for type steps; `cn()` (clsx + tailwind-merge taught about `type-*`) |
| Variants | class-variance-authority | shadcn's variant names (`default`, `outline`, `ghost`…) so agents' knowledge transfers; `outline` is the default Button |
| Primitives | React Aria Components | Jonathan's choice (2026-11-12): behaviour and accessibility of every interactive control come from `react-aria-components` (press, focus, keyboard models, overlays, menus, number and colour fields, drag and drop), styled with our tokens through its `data-*` state attributes, written as the `tailwindcss-react-aria-components` variants (`selected:`, `focus-visible:`, `hover:`, `disabled:`, `pressed:`, `open:`; loaded by `strata.css`, so an app does nothing). A state is written once where it is used, never copied into a CVA variant map: CVA holds the real variants (`variant`, `size`). Not Radix; `@radix-ui/react-slot` and `asChild` are gone. Native elements stay where the platform does it better (`Input`, `Textarea`, `NativeSelect`); `DataTable` is React Aria's Table with TanStack Table for the data model. When a component needs behaviour, follow "React Aria first" below |
| State variants | tailwindcss-react-aria-components | Jonathan (2026-11-12). The Tailwind plugin that turns React Aria's `data-*` attributes into variants; `strata.css` has `@plugin` for it and it is a dependency, so no app install step. Use `selected:` not `data-[selected]:` |
| Default faces | Fontsource (`@fontsource-variable/instrument-sans`, `jetbrains-mono`, `geist`, `source-serif-4`) | Jonathan, 2026-11-25: Instrument Sans (text, and titles and figures at 85% width) and JetBrains Mono come with the default look in `strata.css`, because a system face differs on every machine and made screenshots depend on the machine; a product's own face in a later `@theme` wins. Geist stays only in `strata.bare.css` (the opt-out keeps the face it had). Source Serif 4 is the opt-in reading serif (`strata-react/reading.css`, `font-reading`), for Read surfaces, never Operate titles |
| Icons | lucide-react | Components accept any `IconComponent` |
| Server data | TanStack Query | Every remote read is `useLoad(...)` → `Load<T>` → `DataView`; a cursor-paged read is `useInfiniteLoad(...)` → `InfiniteLoad<T>` → `InfiniteList`, with the cursor after the last item held, never an offset; a long-running server job is `useJob(...)` → `JobStatus`. `createQueryClient` sets one retry, 30 s stale time, no refetch on focus. `fetchJson` throws `HttpError` with the response body and the server's reason |
| Tables | React Aria `Table` + TanStack Table | Jonathan, 2026-11-12: React Aria draws the table and owns focus, keyboard navigation, selection semantics and screen-reader roles (a `grid` of `row`s and `gridcell`s); TanStack Table owns the data model (sorting now; pagination, filtering, grouping, aggregation, column visibility and sizing when they are needed). Behind `DataTable`'s small column API (`key`, `header`, `cell`, `numeric`, `sort`) |
| Long lists, tables, tile grids | React Aria `GridList`, `Table` + `Virtualizer` (`ListLayout`, `TableLayout`, `GridLayout`) | `VirtualList`, `InfiniteList`, `DataTable` and `SelectableGrid` (Jonathan, 2026-11-12; TanStack Virtual is gone): rows are a labelled grid's rows, virtualised from 100 items (an `InfiniteList` from its first row, so its scroll box is never remounted); the next-page row is one more row. In a jsdom test a virtualised table with detail rows or a grid of tiles needs `Element.prototype.scrollHeight` set, as the Virtualizer measures rows by it |
| Routing | React Router | `AppShell`/`SideNav` use `NavLink`; tabs (`Tabs param=`), table sort (`sortParam`), filters and open panels live in the URL |
| Unit tests | Vitest + Testing Library + jsdom | `tests/unit/`; query by role and name, as a person would |
| Network in tests and stories | MSW | `stories/mocks/handlers.ts` serves both. **Never** `vi.mock` a module or stub `fetch`; put the server into the state with `server.use(...)` (tests) or `beforeEach: ({ msw }) => msw.use(...)` (stories) |
| Canvas | @napi-rs/canvas | Only for unit-testing code that draws to a `<canvas>` (jsdom has none). Charts here are SVG |
| Component docs | Storybook 10 (`@storybook/react-vite`) | `stories/`; every component in every state; addon-docs, addon-a11y, msw-storybook-addon |
| 3D models | three.js (`three`) | Jonathan, 2026-12-24: an optional peer behind `strata-react/model`, like Leaflet behind the map. It reads a GLB and draws it into the context `SceneViewport` made; the camera and input stay `SceneViewport`'s, never three's controls. No Draco, Meshopt or KTX2 decoder |
| Interactive scenes | Babylon Lite (`@babylonjs/lite`) and Havok | Jonathan, 2026-12-26: standardise on WebGPU, Babylon Lite and Havok (no WebGL fallback). Optional peers behind `strata-react/interactive`, for authored GLB scenes with behaviour (`KHR_interactivity`); `player-stage.ts` draws onto `SceneViewport`'s canvas. The model viewer is still on three.js. Havok (`@babylonjs/havok`) is imported only for physics: `bodies.ts` builds the glTF physics draft's bodies and joints from the file, `bicycle.ts` is the rider, `play.ts` runs them with nothing drawn |
| Games | ignifx (`@ignifx/core`, `@ignifx/2d`, `@ignifx/audio`) | Optional peers behind `strata-react/game`: `IgnifxStage` WebGPU canvas host (with fallback notice, resize, visibility pause, mute/unlock and retry), `etchAssets` / `createEtchFetch` (Etch sprites and WAV sounds with synthesized WebAudio fallback), `createHttpStorageBackend` (`StorageBackend` over Strata REST storage), and `HoldToConfirmButton` (child-proof confirmation control) |
| API types | openapi-typescript | Jonathan (2026-11-14, #263): `strata-api-types` writes an app's TypeScript types from its server's OpenAPI schema (`strata-react/api-types`, `src/api-types/`); types only, an optional peer behind its own entry like Playwright behind `strata-react/visual`; `--check` is the CI step. Needs `overrides` for its `typescript@^5` peer on a TypeScript 6/7 app. Not `openapi-fetch`: `fetchJson` and TanStack Query stay the client |
| Visual regression | Playwright Chromium + pixelmatch (pngjs) | Shipped as `strata-react/visual` and the `strata-visual` command, so apps use the same runner. `strata-visual.config.ts` names two targets: every story light and dark, and the example app's routes in each MSW state; baselines in `tests/visual/baselines/` |
| API docs | TypeDoc | `typedoc.json`; every export has a TSDoc comment; `validation.notExported` keeps the reference whole |
| CI | GitHub Actions | `.github/workflows/ci.yml` (typecheck, unit + coverage, integration, visual); `pages.yml` publishes the site (`npm run site`) from main |

## Layout

```
src/
  index.ts              the public API (everything an app imports)
  components/           one file per component; each opens with the reasons it is shaped that way
  lib/                  cn, format (Intl), icon type
  query/                TanStack Query bridge: createQueryClient, StrataQueryProvider, useLoad, toLoad, fetchJson
  testing/              renderWithStrata (router + query client), renderRoutes (the app's route tree), installLayoutShims, installFakeIntersectionObserver; exported as strata-react/testing
  visual/               the visual regression runner, exported as strata-react/visual; cli.ts is the strata-visual command
  styles/strata.bare.css  token contract, namespace reset, type steps, motion utilities, base layer
  styles/theme.css      the default look (palette, status roles, faces, radii); strata.css = bare + theme; reading.css is opt-in
stories/                Storybook stories; fixtures/ (kiln-room sample data); mocks/handlers.ts (MSW); screens/ (whole screens)
.storybook/             config; stories render on the default look plus the kiln's heat colours (theme.css, a fixture)
tests/unit/             Vitest + Testing Library + MSW (jsdom)
tests/integration/      the built package: exports, bundle externals, strata.css compiled by Tailwind as an app would
tests/utils/            setup (jest-dom, MSW server, layout shims)
tests/visual/baselines/ committed PNGs, one per story per theme and per route state per viewport per theme
examples/kiln-app/      the kiln-room screen run as an app (router, base path, no stories): route mode's test bed; src/routes.tsx is its route tree, shared with its tests
bin/                    strata-visual, a thin wrapper over dist/visual-cli.js
scripts/                copy-css, clean, build-site
```

## React Aria first

Jonathan (2026-11-12): "use an aria component, extend it if needed, make our own only if strictly needed." For every interactive control, in this order:

1. **Use the React Aria Components part as it is** (`NumberField`, `Slider`, `Menu`, `Dialog`, `Tabs`, …), styled with tokens through its `data-*` attributes.
2. **Extend it.** Wrap it, compose parts, control its state, use its render props and contexts, add our rule on top (our `Field` message, a `null` for "not known", a unit). Most gaps are closed here: `NumberField` ships `commitBehavior="validate"`, so "refuse out-of-range instead of clamping" is a prop plus a wrapper, not a new control. Reach for the lower-level hooks (`react-aria`, `react-stately`) before leaving the library; they ship with it.
3. **Make our own only when strictly needed**, meaning there is a behaviour the part and its hooks cannot give, and you have **checked** that in its props, hooks and source, not assumed it. The file's opening comment names the part you considered, the exact behaviour it cannot do and where you looked, and the control still takes keyboard, focus and ARIA from React Aria's hooks where they apply. An unverified claim ("it clamps", "it can't speak a unit") is how issue #73's first version went native for a reason that was wrong.

Native elements stay where the platform does it better and the stack table says so (`Input`, `Textarea`, `NativeSelect`). A gap you find is worth a line in the file comment and, if React Aria could close it, an issue upstream.

## Writing a component

1. **Tokens only.** No raw palette colours, arbitrary values (`p-[17px]`, `bg-[#…]`) or `dark:`
   colour overrides. Colours are roles (`bg-primary`, `text-muted-foreground`, `bg-danger-subtle`),
   radii are roles (`rounded-control`, `-surface`, `-overlay`, `-pill`), type is `type-caption`,
   `type-label`, `type-body-sm`, `type-body`, `type-heading`, `type-title`, `type-figure`,
   (`type-display` on Persuade pages only). Heights come from `--control-h`.
2. **Make the missing states impossible** in the props type, as above.
3. **Accessibility inside the component**: labels, `aria-describedby`, `aria-invalid`,
   `aria-sort`, live regions, focus moves. The base layer gives everything a focus outline.
4. **`className` is for layout at the call site**, merged with `cn()`. Never a styling escape hatch.
5. **Copy is specific** ("Book firing", "Booking…", "Booked", "Try again"), sentence case, the
   same verb through every state. No "Oops", "Something went wrong", "You're all set!".
6. **Numbers and dates through `format`** (`createFormat(locale)`); units joined with a
   non-breaking space; quantities right-aligned with `tabular-nums`. Dates by use: `clock`,
   `day`, `shortDay`, `date`, `dateTime` (a log or history row), each called with a Date or
   the API's ISO string. Ages are `format.ago`, media durations `format.runningTime`, big counts
   `format.compact`, a part of a whole `format.share` (never "0%" for a part that is there). A
   value that is not known is `null` and prints `format.missing` (an en dash); in a `DataTable`
   give the column `value` (sorted last both ways) and `missing` only where a word says more
   ("Never"). A missing style is added to `format`, never built in a screen.
7. **Motion**: `transition-state` (named properties, never `transition: all`), `press` on
   controls, `enter-moment` once for a rare moment. Reduced motion is handled in the base layer.
8. **Open the file with a comment saying why** it is shaped that way, citing the finding. Change
   the reason when you change the behaviour.
9. **Done means**: exported from `src/index.ts` with a one-line TSDoc comment (`/** ... */`, it is the API reference's summary); stories for every state; unit tests for its
   behaviour and accessibility; baselines updated; README component table and changelog updated.
10. **Imports decide the peers.** The main entry may import only `dependencies` and the required
   peers (React, React Router, TanStack Query); anything else (msw, Testing Library, Playwright,
   Vite) stays behind `strata-react/testing` or `strata-react/visual` as an optional peer. The
   peer-contract test in `tests/integration/package.test.ts` walks the built chunks and fails
   otherwise. Never add an app-side install step (such as an `@source` line) a component needs:
   `dist/strata.css` already scans the built components.

## Building an app on Strata

```css
/* app.css: the default look, plus whatever the product overrides */
@import "tailwindcss";
@import "strata-react/strata.css";
@import "./theme.css";            /* only what differs: subject colours, a face, each with its reason */

/* or, with a whole palette of its own: the contract alone, then its theme */
@import "strata-react/strata.bare.css";
@import "./theme.generated.css";  /* palette.mjs output, never hand-edited */
@import "./theme.css";            /* status roles, faces, subject colours, each with its reason */
```

1. Wrap the app in `ThemeProvider`, `StrataQueryProvider` and a React Router router; lay screens
   out in `AppShell`. Never write a matchMedia listener for dark mode: `ThemeProvider` owns the
   `.dark` class (Storybook's decorator and `renderWithStrata` use it too), `ColorSchemeChoice`
   goes on the settings page, and `colorSchemeScript()` is inlined in `<head>` to avoid a flash.
   An app that offers palettes (the default look ships five, as `data-palette` blocks) puts
   `PaletteChoice` beside it (or `compact` in the header) and `paletteScript()` beside the scheme's
   script; never set `data-palette` by hand or write a palette picker.
2. Every screen: write its one question and its finding in a comment at the top; `PageHeader`
   with the finding; blocks in the order a person asks the next questions.
3. Every remote read: `useLoad` → `DataView` with a skeleton that mirrors the layout and an
   `EmptyState` that teaches the next action. Errors say what happened in the product's words.
   A refresh that fails after a good read keeps the data and shows a `StaleNotice` (`Load`'s
   `stale`); a screen with readings says what is old in its words through `staleNotice`. An app
   with a second look changes only the failed panel, through `error` (DataView, InfiniteList),
   never by copying DataView. A server's reason for a 4xx reaches the person through `fetchJson`
   (`HttpError.reason`); per-field messages go under their `Field` through `useAsyncAction`'s
   `fieldErrors` (its `validate`, or the server's 422), never a hand-kept problem state. A
   one-field form ("Invite by email") puts its button in `Field action=`.
4. One filled (`variant="default"`) button per view at a time (while rows are chosen, see 5). Reversible removals use `useUndoable` +
   `UndoBar`; only irreversible ones get a confirm dialog. Filter rows with `isRemoved(id)`
   (never a second hidden set), give each removal a `failure` sentence, make `commit` the request
   plus a query invalidation, and `await flush()` before anything that depends on the removal.
5. A row action is a `RowAction` (named "Withdraw Tom Ellery", not "Withdraw" eight times) in a
   column whose header is hidden, not empty (`hideHeader`), shown only on rows where it applies.
   Checkboxes only where a bulk action exists: `useSelection` → `DataTable selection=` (with
   `rowLabel`, and `isSelectable` for rows that cannot be chosen) → `BulkBar` with the actions, one
   filled and named with its count. While the bar is up its action is the view's one filled
   button, so the screen's own primary steps down: `variant={selection.count ? "outline" :
   "default"}` (ux-research `patterns.md` §2). A bulk removal goes through `useUndoable` like a single one.
   Choosing among pictures is the same selection drawn as `SelectableGrid` (`renderImage`,
   `rowLabel`). Rows that start chosen are `useSelection`'s `initial` (keys, or a test on the
   row), never an effect that writes the selection once data arrives. Shift-click ranges come
   with both; never hand-write them.
6. Anything a person would link or reload into (tab, sort, filter, page, open item) is in the URL (`useSearchParam`, or `param=` on `NativeSelect`, `ChoiceGroup`, `ToggleGroup`, `Tabs`; never a hand-written `URLSearchParams` update). An action that navigates is a `ButtonLink` (`variant="default"` counts as the view's filled button) and an in-app link in prose or a table is a `TextLink`, never a hand-styled `Link`. Writes go through `createApi()` (JSON bodies, the base path behind a reverse proxy: `createBrowserRouter(routes, { basename: appBase() || "/" })`), or `fetchJson(url, { json })`; an `<img src>` or download link uses `withBase`.
   A row that shows more of itself in place is a `Disclosure` (in a list) or `DataTable
   expansion=` (in a table), with `useExpanded({ param })` holding the open keys; the detail's
   `useLoad` lives in the detail's own component, so it runs when the row opens. Never a raw
   `<details>`: it mounts every closed body, and each one's request runs on load. A paged grid
   that scrolls with the page is `InfiniteList scroll="page" listClassName=…`; a list or grid the
   screen draws itself ends with `LoadMore` (items marked `data-index`), never a hand-written
   IntersectionObserver (`useInView` is exported for anything else that waits to be near the screen).
7. A screen that clears a queue (approve, reject, next) is worked from the keyboard:
   `useActiveItem` + `ActiveList`, one `Shortcut[]` list passed to both `useHotkeys` and
   `KeysLegend`, answers through `useUndoable`. Never bind single keys with a hand-written
   `keydown` listener.
8. A status dashboard: a level with limits is a `Meter` with named `thresholds` (one shared set
   for like things, as shares of `max`), what a whole is made of is a `CompositionBar`, a way
   to another app or area is a `LinkCard` in a `LinkCardList`, a machine's timers a `ScheduleTable`, the server's own `GET /api/system` a `SystemPanel` (`useSystemInfo()`), a screen that re-reads on its own `usePoll` → `useLoad({ poll })` → `PauseButton` (never a hand-written pause state), a column that goes on a phone `hideBelow` (never a `matchMedia` filter), and sizes go through
   `format.bytes`. An app with no settings page puts `ColorSchemeChoice compact` in the header.
   A dense app sets `density="compact"` on `ThemeProvider` (or `<Density page>`), never per-control heights; a dense region is `<Density value="compact">`, and `size="sm"` picks the smaller height for one control. Control heights are `controlHeight` in `src/lib/control.ts`, never a fixed `h-9`.
   A job the server runs for a while is `useJob({ isRunning, invalidates })` → `JobStatus` with
   its three words, its sentence and each failure named; never a hand-written `refetchInterval`
   plus an effect watching it end.
9. A document edited over a session (an editor, a form builder) uses `useHistory` (or `useHistoryState`): name each step, group a drag with `begin`/`end`, pass `history.commands` to `useCommands` and a `Menu`, and show `SaveStatus` from `useAutoSave`. `useUndoable` stays for one removal that commits to a server; never a `window.confirm` on leaving a document that saves itself (`useLeaveGuard` while unsaved).
10. A screen of panes for a tool (library, stage, inspector, timeline) is a `Workspace` of `Split`s and `Pane`s with `useWorkspaceState("name")`, never a fixed CSS grid: every pane gets the same header, side and bottom panes are `collapsible`, the stage is `grow`, and a View menu calls `state.toggle(id)`.
11. A map of routes is `RouteMap` from `strata-react/map` (Leaflet, an optional peer the app installs only for this): the app supplies `tiles` (light and, if it has one, dark, each with its attribution), keeps `routes` in one stable array (state or `useMemo`), colours by `values` + `colourScale` only where the colour is a fact of the subject (the key is built in), moves the position with the `position` prop (never by rebuilding routes), and lists its routes beside the map for the keyboard (`onSelect` is the pointer's path). Route geometry (`geo`, `format.distance`) comes from the main entry.
12. Playing a file or a sequence of chapters is `MediaPlayer` (the browser's own bar on a touch device by default, `controls="native"` to keep it everywhere); the parts (`Transport`, `SeekBar`…) with `useMediaElement(ref)` are for an editor or a screen that draws its own layout, and the hook reads a native-controls element too. Several players on one page share the keys (the last played, focused or pressed owns them). Never hand-write the `timeupdate`/`durationchange`/`play()`-rejection glue.
13. Recording speech is `useRecorder({ maxSeconds })` with `InputLevel` while it runs and `TakeLevel` on the take (a lossless WAV in `Recording.wav`); the device comes from `MicrophoneContext`, and tests and stories give it `fakeMicrophone()` (`renderWithStrata(ui, { microphone })`). Never hand-write `getUserMedia`, a worklet or a WAV header. An app with recorded prompts wraps its shell in `ClipsProvider load=` and says prompts with `useClips()`, `useSayOnShow(text)` and `SayAgain text=`; never its own clip list, ready gate or `useEffect` that speaks. A recording is uploaded with `api.put(path, blob)` (a Blob goes as it is).
14. Writes that must survive a lost connection (answers recorded during play, a form filled in the field) go through one
   `createOutbox({ name })` per kind of work, made once at module level and started in the shell (`useOutboxStarted`),
   with `OutboxStatus noun=` where a person checks on them. Each write carries a client-made id the server dedupes on, and
   a write that depends on another names it with `after`. Never a hand-kept retry list, a `navigator.onLine` check or a
   write that is dropped when its request fails.
   Items the server made ahead of time for the same offline use (rounds of play) are one `createReserve({ name, size,
   fetch, sameMake })` per kind, `take(key)` for each use and `refresh(key, fresh)` after each fresh item, with
   `useReserve` for the count; never a hand-kept localStorage list.
15. A rare, earned completion uses `Done` with a past-tense title and what happens next.
16. Test with `renderWithStrata` from `strata-react/testing` and MSW handlers; never module mocks.
   Render the dark scheme with `renderWithStrata(ui, { colorScheme: "dark" })`. Export the app's
   `RouteObject[]` from its own module (as `examples/kiln-app/src/routes.tsx` does), give the same
   array to `createBrowserRouter` and to `renderRoutes(routes, { route, basename })` in tests, and
   test shells, redirects and loaders that way, never with a hand-built `createMemoryRouter`.
   Call `installLayoutShims()` in the Vitest setup file so measuring components render, and
   `installFakeIntersectionObserver()` (with `uninstall()` after each test) to scroll a list to
   its end. Copy from `format` keeps its non-breaking space in role names: query
   `{ name: format.count(6, "piece") }` or `/6\spieces/`, not a typed `"6 pieces"`. Check the
   one-filled-button rule with `expectOneFilledButton()` (after an interaction too), and read an
   `AsyncButton`'s phase with `asyncButtonPhase(el)`, never with class names or its text.
17. Guard the screens visually with `strata-visual` (`strata-react/visual`): a
   `strata-visual.config.ts` lists each route and its states as MSW handlers (the same ones the
   unit tests use), plus the Storybook build if the app has one. Pin `playwright` to an exact
   version and commit `tests/visual/baselines/`. See the README for the config and the CI job.

## Commands

| Command | What it does |
|---|---|
| `npm run build` | `dist/`: ESM, `.d.ts`, `strata.css` |
| `npm test` | typecheck + unit tests |
| `npm run test:integration` | build, then test the built package and its CSS |
| `npm run storybook` | Storybook on :6006 |
| `npm run test:visual` | build the package, Storybook and the example app, then `strata-visual`: every story and every example route state, light and dark, against the baselines |
| `npm run test:visual:update` | the same, writing new baselines (removes obsolete ones) |
| `node bin/strata-visual.js --filter data-table` | only shots whose name contains the text (after the builds) |
| `npm run docs:api` | TypeDoc API reference into `site/api/` |
| `npm run site` | the Pages site in `site/`: Storybook at `/`, API at `/api/`, baselines gallery at `/visuals/` |

Visual tests run through `strata-visual`, the same command apps use, so a change to
`src/visual/` is tested on this repo's own 316 shots before an app sees it. A story tagged `visual-wide` renders at 1440×900, `visual-phone` at 390×844,
otherwise 1024 wide (the story's own tag beats its file's); `visual-webgpu` shoots in a browser with software WebGPU, `no-visual` skips (interactive
demos). Each PNG is **clipped to what the story paints**, including portalled overlays (a dialog or popover outside the story root) (text, controls, SVGs, and boxes
with a background, border or shadow, cut to their scroll containers, plus 8px for focus rings
and shadows), and grows past the viewport when the component is bigger, so a baseline shows
the component and nothing else. Route shots (the example app) are whole pages, named
`route--state--viewport--theme`, with every request answered by the MSW handlers in Node; a
request no handler answers fails the shot. Animations are frozen, fonts are bundled
(`@fontsource-variable`), and pages run in UTC and `en-US`, so screenshots are deterministic. Text
drawn in a system font fails the shot (`systemFonts`), so every face a story or the example app
uses is a bundled `@fontsource-variable` package imported in `.storybook/preview.tsx` and
`examples/kiln-app/src/main.tsx`. Both images are box-blurred 3×3 before pixelmatch (threshold
0.1, anti-aliasing ignored, 4 pixels allowed), which absorbs another machine's anti-aliasing and
still fails a changed letter (evidence in the CHANGELOG, 2026-11-07); a size change always fails.
Changed screenshots land in `tests/visual/output/` as `.actual`, `.expected` and `.diff` PNGs,
which CI uploads as the `visual-diffs` artifact. Baselines are written in the same Chromium CI
uses (Playwright is pinned to an exact version for that reason); `--update` records that
Chromium and platform in `tests/visual/baselines/.strata-visual.json`, and a later run that
differs says so beside its failures. **Use the Chromium the machine already has; download one only
if none is there or none launches** (Jonathan, 2026-11-30): when the pinned build is missing,
`strata-visual` launches a local one (`STRATA_VISUAL_CHROMIUM`, then Playwright's other builds in
its cache or `/opt/pw-browsers`, then a system Chromium; `src/visual/browser.ts`) and warns which.
Another build matched 555 of 556 Data shots exactly, so baselines written that way pass CI; do not
run `npx playwright install` in a session that has a Chromium. **Look at a diff before you
update a baseline**, and say in the PR which baselines changed and why.

## Before finishing any change

1. `npm run build`, `npm test` (typecheck, `vp check`, unit tests), `npm run test:integration`, `npm run test:visual` all pass.
   Report the commands and results.
2. [`CHANGELOG.md`](./CHANGELOG.md) has an entry in the same commit or PR (format below).
3. If the change follows from or contradicts the research, say so in the ux-research changelog
   too.

## Changelog

[`UPGRADING.md`](./UPGRADING.md) is the consumer-facing guide and ships in the package: what
an app must change when it updates (removed or renamed exports and props, changed roles,
messages or defaults that tests can see, new required setup, visual baseline moves). Terse,
for a skilled developer: name the export and say what to do, do not repeat the docs. **Any
PR that changes something an app or its tests can observe adds a line there, in the same PR**,
under the newest heading; purely additive changes need none. `CHANGELOG.md` below is the
development log with the reasons.

Group entries by day under `## YYYY-MM-DD`, newest first. Each entry: a bold one-line title
naming the work and its branch (and PR number once known), one or two sentences on what was
asked and what changed the plan, then bullets naming each file or folder touched and what
changed. Say **new** for new files; call out corrections to earlier claims. Plain prose, no
marketing words. Do not rewrite older entries except to fix a factual error.
