# Jimcast plugin authoring bundle

Rules and mental model, API and content-type reference, recipes, quirks, one complete plugin source, then the task template.


# jimcast-plugin

A jimcast plugin is a Node program that renders **widgets** (plain data, not HTML) into the jimcast command bar.
Users interact by keyboard, mouse and CLI. The plugin never draws: it returns a `WidgetContent` tree and attaches action closures to items.

## Fast path

1. Scaffold `plugins/<name>` (`./scripts/new-plugin.sh <name>`) or copy a finished plugin; rename the package, the id prefix and the state files.
2. Edit `src/render.ts` (the view), `src/shell.ts` (state + scripts), `src/commands.ts` (CLI + keys), `src/index.ts` (wiring).
3. `pnpm install && pnpm typecheck && pnpm build`.
4. `./scripts/install.sh <name>` builds and copies `dist/` + `package.json` to `<home>/plugins/<package name>/` and seeds `config/` into `<home>/plugin-data/<package name>/config/` (never overwriting). `<home>` is `~/.jimcast` (default, `--prod`) or `<jimcast-core>/.jimcast.dev` (`--dev`); `--no-build`, `--debug`, `--all`, `--community`, `--internal` exist (widget-api.md, Install).
5. Add an alias under `widgets` in `~/.jimcast/config.json` (`"<alias>": { "use": "<plugin id>" }`), place it in a section of `config_section.json`, fully quit and relaunch jimcast-core.

## Mental model

- **Stateless render.** `render(ctx)` rebuilds the whole `WidgetContent` tree every time from state it reads: files via `pluginDataFile()`, or `ctx.storage` for pure UI state. Never keep state in memory.
- **Actions are closures.** `action: { run: async () => { await ctx.exec(script) }, then: "refresh" }`. `run` must return `Promise<void>`. `then`: `"refresh"`, `"dismiss"`, `"refresh|dismiss"`.
- **Shell is the engine** (`pbcopy`, `osascript`, `open`, `sips`, `stat -f%z`, `grep`, `sed`, `awk`). Quote EVERY interpolated value with `shq()`.
- **CLI and keys reuse actions** through `ctx.dispatch(syntheticItem)`, so a CLI call or key press re-renders exactly like a click.
- **Time is a timestamp**, never a tick counter: store an end/start epoch, compute `remaining = end - now` in render; add `repeat` for live updates.

## Project layout

`package.json`, `tsconfig.json`, `tsdown.config.ts`, `README.md`, and
`src/index.ts` (createWidget + definePlugin + bootstrapPlugin), `src/shell.ts` (scripts, state read), `src/render.ts` (view, `act`, `cliItem`, `OWNS`), `src/commands.ts` (CLI + keys). Add `src/catalog.ts` / `src/data.ts` for static data and a `config/` folder for default user config files (`jimcast.config` in `package.json`). A small plugin may live entirely in `src/index.ts`; split once it passes ~300 lines. Canonical config files are in `widget-api.md`.

## Hard rules (each one is a bug someone hit)

1. The plugin id is `package.json` `name` (reverse-DNS, `com.jimcast.plugins.<name>`). It is also the id of the main widget: **omit `id` in `createWidget`**; omit `name` in `definePlugin`. An extra widget uses a dotless local id (`id: "rows"` → `<plugin id>.rows`).
2. The install folder name in `~/.jimcast/plugins/` equals the package `name`.
3. Item ids: unique per widget (and per group section), stable across renders, all starting with the `owns` prefix (`ext…`). Core's built-ins own `fm`, `cp`, `em`, `cal-`, `pomodoro`.
4. CLI / keys / nav spec `id` is optional and defaults to the full widget id (the plugin id for the main widget): omit it. `owns` is required.
5. Bundle the SDK (`tsdown` `deps: { alwaysBundle: [/^@jimcast\//] }`): core ships only `dist/` + `package.json`.
6. Plugin data only via `pluginDataFile(name)` / `pluginDataDir()` (→ `~/.jimcast/plugin-data/<plugin id>/`) or `ctx.storage`. Never write `~/.jimcast`, `$HOME`, `/tmp` or `ext-` paths in plugin code.
7. Colours: `ctx.host.theme.colors` with a fallback for every key, or preset names.
8. `repeat` for anything that changes by itself; core needs its repeat support (see core-quirks).
9. Capabilities in `package.json`: `shell` (any `ctx.exec`), `widget-cli`, `widget-keys`. `core_commands` allow-lists `ctx.runCoreCommand`.
10. `ctx.keyLabels()` is async. Widget keys work only while the widget is the open expandable.
11. Never `rm` user files: move to Trash. Destructive CLI verbs need `--yes`.
12. stdout is the RPC channel: never `console.log`; use `console.error`.
13. Every RPC (including `ctx.exec`) times out after 30 s: run long jobs in the background.
14. New CLI commands / keys need a full quit and relaunch of core (specs are read once per plugin start).
15. The CLI is addressed by the plugin id or by a catalog alias from `config.json` (`jimcast widget command <plugin id | alias> <command>`). There is no separate per-plugin CLI name: do not invent `x<name>` ids.

## Where to look

| Need | Read |
|---|---|
| `createWidget`, `ctx`, items, actions, manifest, project files | `references/widget-api.md` |
| Which `content.type`, what each renders, which fields it reads | `references/content-types.md` |
| Copy-paste recipes and picker patterns | `references/widget-examples.md` |
| State files, quoting, background jobs, macOS commands | `references/shell-patterns.md` |
| CLI commands and keyboard actions | `references/cli-and-keys.md` |
| Storage, staged edits, split panes, core commands, nav, search | `references/advanced-patterns.md` |
| Things that surprise you | `references/core-quirks.md` |
| Moving a built-in core widget into a plugin | `references/porting-from-core.md` |
| Pre-flight checklist | `references/checklist.md` |
| Prompt template for a new plugin | `references/new-plugin-prompt.md` |

## Output format when asked to build a plugin

Produce the whole folder (`package.json`, `tsconfig.json`, `tsdown.config.ts`, `README.md`, `src/*.ts`), then give: the install command, the config alias + section entry, CLI usage, and anything unverified.

## Verify against the SDK

Types are the source of truth: `jimcast-sdk/packages/sdk/src/*.ts` and `jimcast-sdk/packages/protocol/src/widgetContent.ts`. If the typechecker rejects something written here, trust the typechecker.

---

# Widget API cheat sheet

## skills/jimcast-plugin/references/widget-api.md

## createWidget / definePlugin / bootstrapPlugin

```ts
createWidget({
  id?: "rows",                       // local id, no dots. OMIT for the main widget (full id = plugin id)
  section: { title, titleShow, navigationActive, querySearchActive, padding },   // all optional
  showIn: ["default"],               // modes; optional
  repeat: { enable: true, seconds: 1 },   // re-render every N s while visible
  action, expandable, nav,           // advanced, see advanced-patterns.md
  cli:  { id?, owns, commands },     // owns = item-id prefix(es), required; id defaults to the full widget id: omit
  keys: { id?, owns, actions },
  render: async (ctx, params?) => WidgetContent,
  // or instead of render:  renderQuery: (ctx, q) => WidgetContent | null   (search-driven; null hides the widget)
})
definePlugin({ description, widgets: [widget], search?, corpus? })    // no `name`: it is package.json name
bootstrapPlugin(plugin)           // from "@jimcast/sdk/runtime"; last line of index.ts
```

Full ids: main widget = plugin id; extra widget = `<plugin id>.<local id>`. Convention: `export const plugin = definePlugin(...); export default plugin; bootstrapPlugin(plugin);`

## ctx: ExecutionContext

| Member | Use |
|---|---|
| `ctx.exec(cmd, opts?)` | shell → `{ stdout, stderr, exitCode, timedOut }`; never rejects on failure (needs `shell` capability) |
| `ctx.execStreamed(cmd, { onLine, onStderrLine? })` | runs to completion, then calls `onLine` per stdout line (not live) |
| `ctx.storage` | async per-plugin key-value store, strings only: `get(key) → string\|null`, `set`, `delete`, `has`, `keys({prefix})`, `clear`. Key ≤ 512 chars, value ≤ 100 KB, total ≤ 10 MB; persisted by core as `~/.jimcast/system/storage/<plugin id>.json` |
| `ctx.showToast(title, { style, message, duration })` | `style`: `"default" \| "success" \| "failure"` |
| `ctx.copyToClipboard(text)`, `ctx.openUrl(url)` | SDK helpers (`openUrl`: http/https only). The shell routes `pbcopy` / `open` are the long-used equivalents |
| `ctx.appendOutput(line)` | output panel |
| `ctx.runCoreCommand(argv, { cwd })` | same grammar as the `jimcast` CLI; argv must be allowed by `jimcast.core_commands`; absolute paths |
| `ctx.getConfig<T>(section)` | read a host config section (e.g. `"key_bindings"`) |
| `ctx.keyLabels(specId)` | **async** → `Record<actionId, label>`; unbound = `""`; `{}` if unknown. `specId` = keys spec id = full widget id by default → `pluginId()` for the main widget. Cached 1.5 s |
| `ctx.host.theme.colors` | `fg fg2 fg4 bg bg1 bg2 bg3 blue yellow brightGreen brightRed brightAqua brightYellow brightOrange brightBlue …` |
| `ctx.env` | `{ jimcastVersion, platform, pluginVersion }` (empty in CLI / key / nav handlers) |
| CLI ctx adds `args`, `cwd`, `dispatch(item, opts)`, `showBar()` | |
| Key ctx adds `focusedItemId`, `dispatch(item, opts)` | |

From `@jimcast/sdk`: `pluginId()`, `pluginDataFile(name)`, `pluginDataDir()`, `pluginConfigDir()`, `pluginConfigFile(name)`, `qualifyWidgetId()`, `execSucceeded(res)`, `execFailed(res)`, `scoreFields`, `attributeFields`, `documentFields`, `FIELD_WEIGHT`, `parseKey`, `keyLabel`.
`pluginDataFile(name)`: relative name matching `[A-Za-z0-9._/-]`, no `..`; creates parent dirs synchronously; safe at module load. `pluginConfigFile(name)`: default config seeded by `install.sh` from the folder named in `package.json` `jimcast.config`.

### exec options

`{ env?: Record<string,string>, timeoutMs?: 30000, captureStderr?: true, ignoreExitCode?: false }`. A timeout resolves with `timedOut: true`. Every RPC has a hard 30 s limit regardless of `timeoutMs`; start longer jobs in the background. Use absolute paths; do not rely on cwd.

## WidgetItem

```ts
{
  id: "extdemo-row:3",                  // unique + stable, owns-prefixed
  pinned?: true,                     // keep visible while searching (list / rows / progress)
  attribute?: {
    label1 (required inside attribute), label2, label3, label4, labelRight,
    color1..color4, colorRight,              // preset name or CSS colour
    textSize1..textSize4, textSizeRight,     // number px or CSS string
    image,                                   // list: path / https / data: URL.  grid, tiles: emoji or text
  },
  style?: { background, borderColor, borderWidth, borderRadius, padding },
  control?: { kind: "toggle", checked, disabled? },
  params?: Record<string,string>,
  action?, clickAction?,
}
```

## Actions (three forms)

```ts
{ run: async () => { await ctx.exec(cmd) }, then: "refresh" }      // 1. function + follow-up (use this)
async () => { await ctx.copyToClipboard(x) }                        // 2. bare function, no follow-up
{ cmd: "open {url}", params: { url }, ignore_exit_code?, timeout_secs?, then?, insertQuery? }   // 3. static shell action run by core
```

`run` is `(values?: Record<string,string>) => Promise<void>`: never `run: () => ctx.exec(...)` (type error).
`then`: `"refresh" | "dismiss" | "refresh|dismiss"` (and `"expand"` for `expandable` widgets). `insertQuery` writes into the search input.
`NonNullable<WidgetItem["action"]>` types an action without importing a name. A `form`'s `action.run(values)` receives `{ [fieldId]: string }`.
A helper that only needs `exec` can take `type Exec = Pick<ExecutionContext, "exec">`: render, CLI and key contexts all satisfy it.
Helpers used everywhere:

```ts
type Action = NonNullable<WidgetItem["action"]>;
export const act = (ctx: ExecutionContext, cmd: string, then: "refresh" | "dismiss" = "refresh"): Action =>
  ({ run: async () => { await ctx.exec(cmd); }, then });
export const cliItem = (ctx: ExecutionContext, id: string, cmd: string): WidgetItem =>
  ({ id: `${OWNS}-cli:${id}`, action: act(ctx, cmd) });      // synthetic item for ctx.dispatch
```

## Colours

Presets: `default green red yellow blue purple aqua orange` (the theme's bright colours; `default` = fg4). Any CSS colour string also works. Read the palette with
`const raw = ctx.host.theme.colors as unknown as Record<string, string | undefined>; const g = (k, fb) => raw[k] ?? fb;`.

## Expandable (open a sub-view)

```ts
createWidget({ expandable: true, render: () => ({
  type: "rows", datas: [{ id: "extdemo-a", attribute: { label1: "Open" }, action: { then: "expand" } }],
  expandable: [{ id: "extdemo-a", kind: "custom", render: () => ({ type: "text", data: {...} }) }],
}) })
// { id, kind:"widget", widgetId: "rows" | full id, params? }  → another widget of this plugin
// content { type: "panel", child } shows a webview / external component
```

## definePlugin extras

`search?: (query, ctx) => Promise<SearchResultItem[]>` (max 5 results kept), `corpus?: (ctx) => Promise<Document[]>`.
`SearchResultItem = { id, title, subtitle?, score, action: { type: "invoke-command", command, args? }, pluginId? }`; `Document = { id, kind, title, body, metadata?, actions?: { commandId, label }[], updatedAt }`.
Scoring helpers: `scoreFields(query, [{ text, weight }])` (exact ×10, prefix ×5, substring ×2), `attributeFields(attr)`, `documentFields(doc)`; weights `FIELD_WEIGHT` label1 3, label2 2, label3 1.2, label4 1, labelRight 0.5, body 1.

## nav: Left/Right on rows

`createWidget({ nav: { owns, stickyFocus?, tree?: { prefix }, left?, right? } })`; handlers `(ctx, itemId) => …`. `left` / `right` require `tree` (row ids = `prefix + path`; Left lands on the parent row, Right on the first child). Handlers mutate state and must NOT call `ctx.dispatch`: core re-renders afterwards.

## Manifest (`package.json` `jimcast`)

```json
"jimcast": {
  "capabilities": ["shell", "widget-cli", "widget-keys"],
  "core_commands": ["reload", "profile.use"],
  "widgets": [ { "id": "rows", "show_in": ["default"], "searchable": true, "repeat": { "enable": true, "seconds": 1 } } ],
  "config": "config",
  "app_config": "app_config.json"
}
```

- Everything under `jimcast` is optional. `widgets[]` is only for extra widgets or manifest-level `show_in` / `searchable` / `repeat` (manifest `repeat` wins over `createWidget`'s). **Each entry's `id` is required** (the suffix after `<plugin id>.`); the main widget is never listed.
- `show_in` empty = `["default"]`; `searchable` default true; `repeat.seconds` clamped to ≥ 1.
- `capabilities` core understands: `shell`, `fs:read`, `network`, `notify`, `widget-cli`, `widget-keys`; unknown strings are ignored.
- `config`: plain folder name (no `/`, `..`, not `.`) in the plugin repo whose files `install.sh` seeds into the plugin's data dir (see Install below). `app_config`: plain file name of a JSON fragment for the host `config.json` (e.g. a widget alias); installed next to `package.json`, must be valid JSON.
- `core_commands`: allow-list for `ctx.runCoreCommand`; argv words joined by dots (`["profile","use",id]` → `"profile.use"`), `*` wildcard (`"panel.*"`).

## Project files (canonical)

`package.json`
```json
{
  "name": "com.jimcast.plugins.myplugin", "version": "0.1.0", "private": true, "license": "MIT",
  "description": "…", "type": "module", "main": "dist/index.mjs",
  "scripts": { "build": "tsdown", "dev": "tsdown --watch", "typecheck": "tsc --noEmit" },
  "jimcast": { "capabilities": ["shell", "widget-cli", "widget-keys"] },
  "devDependencies": {
    "@jimcast/protocol": "link:../../../jimcast-sdk/packages/protocol",
    "@jimcast/sdk": "link:../../../jimcast-sdk/packages/sdk",
    "@types/node": "^22.0.0", "tsdown": ">=0.15.0", "typescript": "^5.6.0"
  }
}
```
(`link:` paths assume `jimcast-sdk` is a sibling of the plugins repo.)

`tsconfig.json`
```json
{ "compilerOptions": { "target": "ES2022", "module": "ESNext", "moduleResolution": "Bundler", "lib": ["ES2022"],
    "types": ["node"], "strict": true, "skipLibCheck": true, "noEmit": true, "esModuleInterop": true, "isolatedModules": true },
  "include": ["src"] }
```

`tsdown.config.ts`
```ts
import { defineConfig } from "tsdown";
export default defineConfig({
  entry: ["src/index.ts"], format: "esm", platform: "node", target: "node20",
  outDir: "dist", clean: true, dts: false,
  deps: { alwaysBundle: [/^@jimcast\//] },   // core copies only dist/ + package.json
});
```
Imports between source files use the `.js` suffix (`from "./shell.js"`).

## Focus after re-render

`ctx.dispatch(item, { focus: { id } })` keeps the cursor on a row; `{ focus: { id, prefix } }` falls back to the first row starting with `prefix`.

## Minimal plugin

```ts
import { createWidget, definePlugin } from "@jimcast/sdk";
import { bootstrapPlugin } from "@jimcast/sdk/runtime";

export const widget = createWidget({
  section: { title: "Hello" },
  render: () => ({ type: "text", data: { id: "exthello", attribute: { label1: "Hello" } } }),
});
export const plugin = definePlugin({ description: "Minimal plugin", widgets: [widget] });
export default plugin;
bootstrapPlugin(plugin);
```

## Install (`scripts/install.sh`) and config seeding

`./scripts/install.sh [repo flags] [target flags] [build flags] <plugin>... | --all` (needs `node`, `pnpm`; `rsync` optional).

| Flags | Meaning |
|---|---|
| `<plugin>` | folder name (looked up in `plugins/` and `examples/` of the selected repos), `community:<name>` (one repo only), `plugins/<name>`, or any directory with a `package.json` |
| `--main` (default), `--community`, `--internal`, `--repo <main\|community\|internal\|all\|path>` | which repos to search, in the order given. Sibling repos are expected next to this one (`../jimcast-plugins-community`, …); override the parent with `JIMCAST_REPOS_DIR` |
| `--prod` (default) | install into `~/.jimcast` |
| `--dev` | install into `<jimcast-core>/.jimcast.dev` (`JIMCAST_CORE_HOME`, default `../jimcast-core`) |
| `--home <path>` | any jimcast home. With no target flag: `$JIMCAST_HOME` if set, else `~/.jimcast` |
| `--release` (default) | `pnpm build` |
| `--debug` | `pnpm build:dev` if the plugin defines it, else `pnpm build` with `NODE_ENV=development` |
| `--no-build` | copy the existing `dist/` |
| `--all` | every plugin in `plugins/` of the selected repos (failures listed at the end) |

Root overrides: `JIMCAST_PLUGINS_DIR` (default `<home>/plugins`), `JIMCAST_PLUGIN_DATA_DIR` (default `<home>/plugin-data`).

What gets installed (`<home>` = the resolved home):
- `<home>/plugins/<package name>/`: `dist/` (mirrored, stale files removed), `package.json`, `manifest.json` if present, the `app_config` file if declared (a stale one is removed when no longer declared). The folder name is always the package `name`; core routes widget ids on it.
- **Config seeding**: if `package.json` declares `jimcast.config`, every file of that folder is copied to `<home>/plugin-data/<package name>/<config dir>/` **only if it does not exist there yet** (existing files are kept, never overwritten). Changed defaults in the repo therefore do not reach an installed config; delete the installed file to re-seed.
- `app_config` is installed with the plugin; merge it into `<home>/config.json` if core does not apply it automatically (the script prints a reminder).
- Plugin flavor is detected: `vite.config.ts` = react webview (`dist/` + optional `dist-backend/`), `tsdown.config.ts` = native widget plugin (`dist/` only).
- Afterwards reload jimcast-core; fully quit and relaunch when the plugin process was already running or commands/keys changed.

Examples: `./scripts/install.sh my-plugin`, `./scripts/install.sh --dev --no-build my-plugin`, `./scripts/install.sh community:other --dev`, `./scripts/install.sh --repo all --dev --all`.

## User config file

`"jimcast": { "config": "config" }` sends the plugin's `config/` folder, as a folder, into `<home>/plugin-data/<plugin id>/`: `config/init_dirs.json` in the repo becomes `<home>/plugin-data/<plugin id>/config/init_dirs.json`, read with `pluginConfigFile("init_dirs.json")`. Ship defaults this way (e.g. `config/config.json`). They land in `<home>/plugin-data/<plugin id>/config/config.json` (prod: `~/.jimcast/plugin-data/<plugin id>/config/config.json`). Read it with `pluginConfigFile("config.json")` (same name rules as `pluginDataFile`; the folder name comes from `jimcast.config`, default `config`).
Caveats:
- The SDK's `pluginDataDir()` / `pluginConfigFile()` resolve under `~/.jimcast/plugin-data/<plugin id>/` using the OS home dir; they do not read `JIMCAST_HOME`. `install.sh --dev` seeds `<jimcast-core>/.jimcast.dev/plugin-data/…`, so a dev install's seeded config is not where the SDK looks (verify against your SDK version). Plugins that must follow the dev home read `process.env.JIMCAST_HOME` themselves.
- Therefore always handle a missing or empty file by writing a built-in default on first run; the plugin must work without install-time seeding.
- Read and write the same path: if the plugin keeps its config at `<plugin-data>/<id>/config.json` it will not see the seeded `<plugin-data>/<id>/config/config.json`.
See advanced-patterns.md for the parse / validate / error-pane pattern.


---

# Content types

## skills/jimcast-plugin/references/content-types.md

Top level is a `WidgetContent`. Compose with `group`.

| `type` | shape | good for |
|---|---|---|
| `list` | `{ datas }` | vertical rows, the default |
| `rows` | `{ datas }` | horizontal strip: tab bars, selector bars, stat strips |
| `columns` | `{ datas }` | bordered stat boxes in a row |
| `badges` | `{ datas }` | coloured pills |
| `grid-2`, `grid-3` | `{ datas }` | button cards (Confirm/Cancel, Start/Reset/Skip) |
| `progress` | `{ datas }` | labelled bars |
| `tiles` | `{ datas, columns?=8, gap?=2, labels?=false, caption?=true }` | colour swatches, emoji |
| `group` | `{ sections, direction?, gap? }` | layout |
| `text` | `{ data: WidgetItem }` | one static line |
| `error` | `{ message }` | red message |
| `divider` | `{ data?: string }` | separator, `data` = optional label |
| `image` | `{ data: { src, alt?, height?=240, fit?="contain"\|"cover" } }` | thumbnails (`data:` URL) |
| `website` | `{ data: { url, zoom?, height? } }` | iframe |
| `form` | `{ fields, submitLabel?, action }` | inputs; `action.run(values)` gets `{ [fieldId]: string }` (toggle = `"true"\|"false"`) |
| `terminal` | `{ data: { cmd, args? } }` | embedded terminal (`createTmuxTerminalWidget` helper) |
| `mirror_browser` | `{ data: { browserKind, url } }` | browser tab mirror |
| `panel` | `{ child, label? }` | webview / external component / another widget |

A datas-type may also carry `expandable: [...]` when the widget declares `expandable: true`.
Form field: `{ id, kind: "text"|"textarea"|"select"|"toggle", label?, description?, placeholder?, options?: {label,value}[], default? }`.

## Which item fields each type reads

| type | label1 | label2 | label3 | labelRight | image | other |
|---|---|---|---|---|---|---|
| `list` | title (color1, textSize1) | subtitle, xs (color2, textSize2) | – | right value (colorRight, textSizeRight) | `<img src>`: path / https / data: only | `control` toggle, `style`, `pinned` |
| `rows` | small top label, default fg4 (color1, textSize1) | value, default fg (color2, textSize2) | accessory, fg4 (color3, textSize3) | – | ignored | `style`, `pinned` |
| `grid-N` | card title (color1) | card body (color2) | – | footer line (colorRight) | text, so **emoji** | `style` (no `pinned`) |
| `tiles` | caption / tooltip; in the tile only if `labels:true` | – | – | – | tile content (**emoji**, fixed small font; `textSize` ignored) | `style.background` = swatch |
| `text` | the line (color1, textSize1) | – | – | – | – | – |
| `progress` | left label: small caps, colour fixed (fg4) | – | – | text **and percentage**: `parseFloat(labelRight)` clamped 0–100 | – | `color1` = bar fill (default aqua), `colorRight` = right text |
| `columns` | small caps caption (optional) | value (color2, textSize2) | – | – | – | `style` |
| `badges` | pill text | – | – | – | – | `color1` = text colour over a muted background |

`label4` / `color4` / `textSize4` exist in the protocol; no current renderer reads them.
`style`: `background`, `borderColor`, `borderWidth` (px number or CSS string), `borderRadius`, `padding` (number or CSS string); colours accept presets or CSS. **Only these five keys are applied**; anything else (e.g. `marginBottom`) is silently ignored, and a `list` has no per-row gap control (rows are 2 px apart). Equal-height rows come from always filling `labelRight` (use `\u00A0` when empty) and truncating titles.

## Group sections

`{ id, content, style?, flex?, navigable?, height?, maxHeight?, scrollable? }`

- `id` unique in the group (React key). Item ids may repeat across different sections.
- `height` / `maxHeight` make the section scroll by default; `scrollable: false` clips. Use them only for list-like content whose height you control (a scrolling column). Never on `tiles` (square tiles: height = section width ÷ columns, so a fixed height clips them and adds scrollbars), on `rows` bars (padding makes them taller than their text) or on `text` lines: leave those to size naturally.
- `navigable: false` = display only: the keyboard cursor skips it.
- Row group: `flex` defaults to 1. Column group: natural height.
- `style` on a section styles its box: `{ background, borderRadius: 8, padding: 4 }` gives a card.
- Groups nest.

## Mouse and keyboard on items

- `action` = Enter. Without `clickAction`, every click also runs `action`.
- With `clickAction`: single click → `clickAction` (after 250 ms), double click → `action`; 3+ clicks ignored.
- The cursor index is the item's position in that content's `datas`: keep `datas` in visual order.
- Search filters on `label1 label2 labelRight` (`list`, `grid`, `progress`), `label1 label2` (`rows`, `columns`), `label1` (`badges`, `text`); `tiles` are never filtered. A match on the section title shows everything. When search narrows to one item, siblings are hidden.

## Tiles

Row-major grid of square tiles, `columns` per row. A tile shows `attribute.image` if present, else `label1` when `labels: true`; background from `style.background`. The tile under the cursor is scaled 1.35× with an accent outline; the caption line under the grid shows its `label1` (`caption: true`). Dense grids: `columns: 60, gap: 0` for a spectrum, `12–14` for emoji / schemes. Tile height = width ÷ `columns`: raise `columns` for smaller tiles; `caption: false` removes the caption line (~16 px plus margin) under the grid. Use index-based ids (`${OWNS}:${i}`) when values can repeat.

## Layout recipes

Tab bar + body
```ts
{ type: "group", direction: "column", gap: 6, sections: [
  { id: "bar",  content: { type: "rows", datas: bar } },
  { id: "body", content: { type: "tiles", columns: 12, gap: 2, datas: tiles } },
] }
```
Selector bar above tiles (card-styled)
```ts
{ id: "palette", style: { background: bg1, borderRadius: 8, padding: 4 }, content: { type: "rows", datas: [selector] } }
```
Timer (progress + buttons)
```ts
{ type: "group", direction: "column", gap: 8, sections: [
  { id: "bar", navigable: false,
    content: { type: "progress", datas: [{ id: "extdemo-bar", attribute: { label1: "24s", labelRight: "20%", color1: "blue" } }] } },
  { id: "btn", content: { type: "grid-3", datas: buttons } },
] }
```
Countdown box beside a bar: a `row` group, a `rows` item (`textSize1: 18`, `style: { background, borderColor, borderWidth, borderRadius, padding: "2px 0" }`) at `flex: 1` and a `progress` at `flex: 3`.
Two scrolling columns
```ts
{ type: "group", direction: "row", gap: 8, sections: [
  { id: "left",  height: 150, content: { type: "list", datas: a } },
  { id: "right", height: 150, content: { type: "progress", datas: b } },
] }
```


---

# Standard widget recipes

## skills/jimcast-plugin/references/widget-examples.md

Helpers (definitions in widget-api.md): `act(ctx, cmd, then?)` runs a script; `call(fn, then?)` runs any async function:
```ts
const call = (fn: () => Promise<unknown>, then: "refresh" | "dismiss" = "refresh"): Action =>
  ({ run: async () => { await fn(); }, then });
```

| I want… | Content | Recipe |
|---|---|---|
| a menu of commands | `list` | one item per command, `label1` title, `label2` hint, `action: act(ctx, CMD)` |
| a counter / value on the right | `list` | `labelRight: String(n)`, `colorRight: "blue"` |
| an on/off setting | `list` | `control: { kind: "toggle", checked }`, `action` flips the state file |
| click ≠ Enter | any item | `clickAction` (single click) + `action` (Enter / double click) |
| a row that survives search | `list` / `rows` / `progress` | `pinned: true` |
| tab bar | `rows` | active: `style: { background }` or `borderColor`; `label1` icon/name, `label2` = name of the active tab only; action writes a `tab` file |
| selector bar (name, value, n/m) | `rows` in a styled section | `label1` caption (fg4), `label2` value, `label3` counter; Enter cycles to the next value |
| big buttons | `grid-3` | `attribute.image` = emoji, `label1` title, `label2` hint |
| colour picker | `tiles` | `style.background = hex`, no image, Enter copies + `"dismiss"`, `clickAction` saves |
| emoji picker | `tiles` | `attribute.image = emoji`, `label1` = `"emoji  name"`, action copies + `"dismiss"` |
| progress / timer | `progress` | percentage FIRST in `labelRight` (`"62%"`), time left in `label1`; store a start/end timestamp |
| system meters | `progress` | `label1: "CPU"`, `labelRight: "42%"`, `color1: "green"` |
| toast | any action | `call(() => ctx.showToast("Saved", { style: "success" }), "dismiss")` |
| empty state | `text` | `label1: "Nothing here yet. …"`, `color1: fg4` instead of an empty grid |
| static status line | `text` | footer section: `navigable: false` (no fixed height) |
| two columns | `group` row | two sections, fixed `height`, each scrolls |
| thumbnail | `image` | `data:` URL from `sips … \| base64`, `height` |
| file rows with icons | `list` | `image` = absolute icon path, not an emoji |
| form | `form` | `fields`, `action: { run: async (values) => {…}, then }` |
| sidebar + detail | `group` row | see advanced-patterns.md |
| edit now, apply later | any | staged ops in `ctx.storage` (advanced-patterns.md) |

## Tabs with a state file

```ts
export const SET_TAB = (id: string) => `printf %s ${shq(id)} > "${pluginDataFile("tab")}"`;
const wanted = st.tab || (st.recent.length ? "recent" : FIRST_TAB);         // sensible default
const active = tabs.find(t => t.id === wanted) ?? tabs[1];                  // fall back if the stored id is gone
const bar = tabs.map(t => ({ id: `${OWNS}-tab:${t.id}`, pinned: true,
  attribute: { label1: t.icon, label2: t.id === active.id ? t.name : undefined, textSize1: 16 },
  style: t.id === active.id ? { background: bg3, borderRadius: 6 } : undefined,
  action: act(ctx, SET_TAB(t.id)) }));
// sections: { id: "tabs", navigable: true, style: card, content: { type: "rows", datas: bar } }, { id: "body", navigable: true, content: body }
```

## Picker with save + copy (tiles)

```ts
const items = colors.map(({ name, hex }, i) => ({
  id: `${OWNS}:${i}`,                                   // index ids: duplicates cannot collide
  pinned: true,
  attribute: { label1: name ? `${name}  ${hex}` : hex },   // shown as the caption under the grid
  style: { background: hex },
  action: act(ctx, COPY(hex), "dismiss"),               // Enter / double click
  clickAction: act(ctx, SAVE(hex)),                     // single click
}));
```
Mode switch (copy / save / remove) = a file read in `render`; the same tile gets a different `action` per mode, and a "Enter: Copy" selector row cycles the mode. If a save target does not exist yet, the save script creates one first (`ensure` script, then `add` script).

## Data-driven catalog

```ts
const category = (id: string, name: string, icon: string, spec: string) => ({ id, name, icon,
  emojis: spec.split(",").map(e => e.trim()).filter(Boolean).map(e => { const [n, emoji] = e.split(/\s+/); return { name: n.replace(/_/g, " "), emoji }; }) });
category("food", "Food", "🍔", `apple 🍎, banana 🍌, ice_cream 🍦`);       // one line per theme / palette
```
Same shape for colour schemes (`name #hex, …`). Generated data (HSL spectrum) is just a function returning `{ hex }[]`.

## Recent list

```sh
printf '%s\n' "$new" | cat - "$f" 2>/dev/null | awk '!s[$0]++' | head -24 > "$f.tmp"; mv "$f.tmp" "$f"
```
Read it back as `recent=<value>` lines.

## Timer from a timestamp

```ts
const elapsed = s.startedAt ? s.now - s.startedAt : 0;
const pct = Math.min(100, Math.round((elapsed / TOTAL) * 100));
{ id: "extdemo-bar", attribute: { label1: `${Math.max(0, TOTAL - elapsed)}s`, labelRight: `${pct}%`, color1: pct >= 100 ? "green" : "blue" } }
```
Needs `repeat: { enable: true, seconds: 1 }`. Blink = alternate a colour on `Math.floor(Date.now()/1000) % 2`.

## Solid vs tinted button

```ts
style: { background: primary ? accent : alpha(accent, "medium"), borderRadius: 6 },
attribute: { label1: label, color1: primary ? bg : accent }
```
The next sensible action is the solid one.

## Footer with live key hints

```ts
const labels = await ctx.keyLabels(pluginId());          // async; {} if unknown
const hint = `${labels["prev-tab"] || "shift+h"} / ${labels["next-tab"] || "shift+l"}  switch tab`;
```


---

# Shell patterns (macOS)

## skills/jimcast-plugin/references/shell-patterns.md

All shell goes through `ctx.exec(cmd)` → `{ stdout, stderr, exitCode, timedOut }` (needs `shell`). The tool shell may be `sh`: write POSIX only (no brace expansion, `[[ ]]`, arrays, `<<<`, `source`). macOS ships BSD tools: `stat -f`, `sed -i ''`, `date -r <epoch>` (not `stat -c`, `sed -i`, `date -d`).

## Rules of thumb

- `render()` may run every second with `repeat`: ONE `ctx.exec` per render that reads all state; no network, nothing slow.
- A plugin process keeps nothing between renders: files (or `ctx.storage`) are the only state.
- Never build data paths yourself; never put raw user text into a script without `shq`.
- `exec` never rejects: non-zero exit / timeout (default 30 s, RPC hard limit 30 s) resolve normally. Use `|| true` when failure is fine, `execSucceeded(res)` when it is not. `{ env }` adds variables, `{ captureStderr: false }` drops stderr.

## State in files

```ts
import { pluginDataFile } from "@jimcast/sdk";
const COUNT = `"${pluginDataFile("count")}"`;     // absolute, quoted at use; the SDK creates the dir
`echo 1 > ${COUNT}`
```

`pluginDataFile(name)`: relative `[A-Za-z0-9._/-]`, no `..`, parent dirs created. A folder that scripts fill with user-named files:
```ts
const PROFILES = pluginDataFile("profiles");                  // folder path (unquoted)
const PRE = `mkdir -p "${PROFILES}"`;                          // scripts still create it
const profilePath = (name: string) => `"${PROFILES}/"${shq(name)}`;   // adjacent quoted strings = one shell word
```
Forbidden in plugin code: `~/.jimcast/...`, `$HOME`, `homedir()`, `/tmp`, `ext-` paths (`./scripts/check-data-paths.sh` enforces; mark a user-chosen path such as a file browser with a `data-path-ok` comment on that line). Missing or empty files mean defaults. Prefer one value per file, or one record per line.

## Read everything in one exec (key=value lines)

```ts
const READ_STATE = `
echo "view=$(cat ${VIEW} 2>/dev/null)"
echo "mode=$(cat ${MODE} 2>/dev/null)"
echo "now=$(date +%s)"
ls -1 "${PROFILES}" | sed 's/^/profile=/'                       # lists: one key repeated
if [ -f ${SAVED} ]; then sed 's/^/saved=/' ${SAVED}; fi
t=$(cat ${TARGET} 2>/dev/null); [ -n "$t" ] && [ -f "${PROFILES}/$t" ] && echo "count=$(grep -c . "${PROFILES}/$t")"
`;
for (const line of (await ctx.exec(READ_STATE)).stdout.trim().split("\n")) {
  const i = line.indexOf("="); if (i < 0) continue;
  const k = line.slice(0, i), v = line.slice(i + 1).trim();           // switch on k; push repeated keys into arrays
}
```
Key=value parsing survives empty values and missing files; validate every parsed value (known enum, number, hex) and fall back to defaults. Drop a stored reference that no longer exists (e.g. target not in the list).

## Quoting

```ts
export const shq = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
```
Never interpolate raw user text, file names or emoji without `shq`. Multi-line content: `printf %s ${shq(body)} > "$f"`. Use `printf` instead of `echo` for anything not literal. Sanitize names you use as file names: `s.replace(/[^A-Za-z0-9 _.-]/g, "").replace(/^[.\s]+/, "").trim().slice(0, 32)`. Normalize input: `/^#?([0-9a-f]{6})$/i` → `#rrggbb` lowercase.
Inside a TS template literal write `\\n` for a shell `\n` (`printf '%s\\n' …`) and escape `\${…}` if you need a literal `${}`.

## Idempotent edits and lists

```sh
grep -Fxq -- "$v" "$f" || printf '%s\n' "$v" >> "$f"                            # add once
grep -Fxv  -- "$v" "$f" > "$f.tmp"; mv "$f.tmp" "$f"                            # remove
printf '%s\n' "$new" | cat - "$f" 2>/dev/null | awk '!s[$0]++' | head -24 > "$f.tmp"; mv "$f.tmp" "$f"   # recent list: newest first, deduped, capped
touch "$f"                                                                     # ensure exists
```

## Atomic write, counters, toggles

```sh
printf %s "$v" > "$f.tmp" && mv "$f.tmp" "$f"
c=$(cat "$f" 2>/dev/null || echo 0); echo $((c + 1)) > "$f"
if [ "$(cat "$f" 2>/dev/null)" = 1 ]; then echo 0 > "$f"; else echo 1 > "$f"; fi
```

## Timestamps, not ticks

Store an end (or start) epoch; compute `remaining = end - now` at render, with `now=$(date +%s)` from the same exec. Correct even if the bar was hidden for minutes.
State line example: `<running|paused> <phase> <end-epoch> <total-secs> <remaining-secs>`; `read st ph end total rem < "$f"`.

## Destructive actions

Move, don't delete: `mkdir -p "$TRASH"; mv "$f" "$TRASH/"${shq(name)}".$(date +%s)"` (recoverable); then reset any pointer (target / view) that referenced it. `/usr/bin/trash` on macOS 14+, else `osascript` Finder `delete`, for user files.
Two-step for risky actions: step 1 writes a timestamp file; step 2 refuses if older than N seconds and consumes it. CLI: require `--yes`.

## Background work

```sh
( sleep $secs; osascript -e 'display notification "done" with title "t"' ) >/dev/null 2>&1 </dev/null &
echo $! > "$f.pid"                       # cancel later: [ -s "$f.pid" ] && kill $(cat "$f.pid") 2>/dev/null; rm -f "$f.pid"
```
Redirect stdin/stdout/stderr or the host may wait on the child. If it never fires, try `nohup`. Nothing renders while the bar is hidden, so deferred notifications must be scheduled this way. Anything longer than 30 s must run like this.

## Handy macOS tools

| Task | Command |
|---|---|
| clipboard | `printf %s "$x" \| pbcopy` / `pbpaste` (or `ctx.copyToClipboard`) |
| toast | `ctx.showToast(title, { style })` |
| system notification | `osascript -e 'display notification "m" with title "t"'` |
| open / reveal / app | `open path`, `open -R path`, `open -a "App" path`, `open 'https://…'` |
| thumbnail | `sips -Z 480 -s format jpeg in --out out` |
| size / type | `stat -f%z f`, `file -b f` |
| epoch / md5 / uuid | `date +%s`, `md5 -q f`, `uuidgen` |
| zip | `zip -rq out.zip -@ < list.txt` |
| frontmost app | `osascript -e 'tell application "System Events" to name of first process whose frontmost is true'` |

## User-configured paths

A path the user types in a config (`~/Notes`) is a user-chosen path, not plugin data (mark the line `data-path-ok`):
```ts
const shPath = (p: string) => p === "~" ? '"$HOME"' : p.startsWith("~/") ? `"$HOME"${shq(p.slice(1))}` : shq(p);
const rootVar = `r=${shPath(cfg.root)}`;            // in the script: r=…; then use "$r"'/sub/dir' (adjacent quoted strings)
const rp = (rel: string) => `"$r"${shq("/" + rel)}`;
```
Validate relative dirs from config: no `..`, strip leading/trailing `/`, key names `/^[A-Za-z0-9_-]+$/`.

## Folder scans (BSD tools)

```sh
find "$d" -maxdepth 1 -type f -name '*.md' ! -name '.*' ! -name README.md          # one level; drop -maxdepth for recursive
find … -mtime +7                                                                  # older than 7 days (modified time)
find … -print0 | xargs -0 ls -t | head -6                                         # newest 6, safe for spaces
find … -print0 | xargs -0 grep -L '\[\['                                          # files without a [[link]]
find … | wc -l | tr -d ' '                                                        # BSD wc pads with spaces: always tr -d ' '
grep -m1 '^# ' "$f" | cut -c3-                                                    # first heading as title
f="$d/$name.md"; [ -e "$f" ] && f="$d/$name-$(date +%H%M%S).md"                   # never overwrite: suffix on collision
pbpaste | head -1 | cut -c1-60 | tr -cs 'A-Za-z0-9' '-' | sed 's/^-//;s/-$//'       # slug from clipboard text
mv "$src" "$dest_dir/"                                                            # trailing slash = move into the folder
```
Emit one `printf '%s|%s\n' "$path" "$title"` per row and split on the first `|` (paths may contain anything else).
One exec can capture several tabs' state: one `echo "count:<key>=$(…)"` line per tab and per check.


---

# CLI commands and keys

## skills/jimcast-plugin/references/cli-and-keys.md

## CLI: `jimcast widget command <plugin id | alias> <command> [args]`

The target is the plugin id (main widget) or a catalog alias from `config.json`; there is no other CLI name.

Needs `"widget-cli"` in `jimcast.capabilities`.

```ts
cli: { owns: OWNS, commands: CLI_COMMANDS }       // id defaults to the full widget id (plugin id for the main widget): omit it

export const CLI_COMMANDS: WidgetCliCommand[] = [{
  id: "add", args: ["text..."], title: "Add a task", description: "optional longer help",
  async run(ctx) {                                   // ctx: WidgetCliContext = ExecutionContext + args, cwd, dispatch, showBar
    const text = positional(ctx).join(" ");
    await ctx.dispatch(cliItem(ctx, "add", ADD_CMD(text)));   // re-renders like a click
    return `Added: ${text}`;                                   // printed
  },
}];
const positional = (ctx: WidgetCliContext) => ctx.args.filter((a) => !a.startsWith("--"));
```

`cliItem` / `act` are local helpers (definitions in widget-api.md).

- `run` returns: string → printed; `null`/`undefined` → nothing; anything else → JSON. Throw `new Error("...")` for user errors (shown as the CLI error). Validate arguments first.
- `ctx.args` includes flags (`--json`, `--yes`); `--show` is consumed by core. Relative paths resolve against `ctx.cwd`.
- `ctx.showBar()` asks core to show the command bar after the command.
- Read-only commands (`list`, `search`, `status`) need no `dispatch`. Mutating commands `dispatch` an item whose action has `then: "refresh"`; the call resolves after the re-render. Several mutations = several awaited dispatches.
- `ctx.args` for a multi-word value: `positional(ctx).join(" ")`.
- List commands: `jimcast widget commands <plugin id>`. A short name: `"<alias>": { "use": "<plugin id>" }` under `widgets` in `config.json`.
- Convention: `status` (`--json` → return an object) plus verbs. Destructive verbs require `--yes`: `if (!ctx.args.includes("--yes")) throw new Error("… Re-run with --yes.")`.
- Read state with the same `readState(ctx)` the render uses.
- A widget that re-renders on `repeat` shows changes without `dispatch`; otherwise dispatch.
- In CLI / key / nav handlers `ctx.env` is empty and `ctx.host.theme` is the default theme: do not read colours there.
- At start the SDK logs problems to stderr: duplicate spec ids, empty `owns`, duplicate command ids, unparseable key defaults.

## Keys

Needs `"widget-keys"`. **Active only while the widget is the open expandable**, not while it merely sits in a slot.

```ts
keys: { owns: OWNS, actions: KEY_ACTIONS }

export const KEY_ACTIONS: WidgetKeyAction[] = [{
  id: "mark", title: "Mark the row", default: "space",   // string or string[]
  async run(ctx) {                                        // ctx: WidgetKeyContext
    const id = ctx.focusedItemId;                         // cursor row, or null
    if (!id) return;
    await ctx.dispatch(cliItem(ctx, "mark", MARK_CMD), { focus: { id } });
  },
}];
// shortcut: const key = (id, title, def, cmd): WidgetKeyAction => ({ id, title, default: def, run: (ctx) => ctx.dispatch(cliItem(ctx, id, cmd)) });
```

- Users remap in the `widgets` section of `~/.jimcast/keybindings.json`: `"widgets": { "<plugin id>": { "<action id>": "space" } }`; `""` / `null` / `false` unbinds. `ctx.getConfig("key_bindings")` is what `keyLabels` reads.
- `default` strings: `"space"`, `"shift+h"`, `"ctrl+x"`, `"left"`, `"y"`. Modifiers are matched exactly. Avoid plain arrows / Enter / Escape (navigation owns them). Unparseable defaults are logged at start.
- Key hints: `const labels = await ctx.keyLabels(pluginId());` then `labels["next"] || "shift+l"` (async; `{}` if unknown; `""` if unbound).
- A cursor-follow live preview exists only for core's own widgets; plugins get plain key actions.
- Core reads CLI / key / nav specs once per plugin start: after adding or renaming one, fully quit and relaunch core.

## Argument patterns

- Resolve a name by key or display name, case-insensitive, and list the valid choices in the error:
  `const t = tabs.find(x => x.key.toLowerCase() === q || x.name.toLowerCase() === q); if (!t) throw new Error("tab must be one of: " + tabs.map(x => x.key).join(", "));`
- Find a thing by part of its name: run one `find … -iname '*part*'`, accept exactly one hit; for zero or several, throw with the candidates listed (`"3 notes match, be more specific:\n  path…"`). Strip shell metacharacters from the search part before quoting.
- Optional positional values: shift them off a copy of the args (`if (rest[0] && valid.includes(rest[0])) sub = rest.shift()`), default to the first valid one.
- Flags: `ctx.args.includes("--open")`, `--json`, `--yes`; keep them out of the positional list.
- After a mutating dispatch you may read the result back with `ctx.exec` and return it (`Created inbox/2026-01-09_x.md`).
- `setup`-style commands create missing folders from the config (`mkdir -p` only, never touch user files).


---

# Advanced patterns

## skills/jimcast-plugin/references/advanced-patterns.md

## State: files vs `ctx.storage`

| | `pluginDataFile()` | `ctx.storage` |
|---|---|---|
| readable from shell scripts / background jobs | yes | no |
| API | paths, `cat` / `printf` | `await get/set/delete/has/keys/clear` (strings) |
| lives in | `~/.jimcast/plugin-data/<plugin id>/` | `~/.jimcast/system/storage/<plugin id>.json` |
| good for | timers, counters, lists, anything a script reads | selected pane, drafts, status text, JSON blobs ≤ 100 KB |

```ts
await ctx.storage.set("pane", "keys");
const pane = (await ctx.storage.get("pane")) ?? "theme";                  // null when missing
const raw = await ctx.storage.get("draft"); const draft = raw ? JSON.parse(raw) : [];   // JSON yourself
```

## Direct Node access for host-owned files

The plugin is a Node process: host files (`~/.jimcast/config.json`, …) can be read with `node:fs/promises`; no extra capability is needed. Home: `process.env.JIMCAST_HOME || join(process.env.HOME ?? "", ".jimcast")`. This is not plugin data: mark those lines `data-path-ok`. Plugin data still goes through `pluginDataFile()`.
Safe write: follow symlinks (`realpath`), keep a `.bak`, write `file.tmp-<pid>` beside the target, `rename` over it, delete the tmp on error. Read `{}` for a missing/empty file but throw on invalid JSON so nothing is overwritten blindly.

## Core commands

```ts
await ctx.runCoreCommand(["reload"]);                 // after writing config
await ctx.runCoreCommand(["profile", "use", id]);
```
Declare them in `package.json` `jimcast.core_commands` (`["reload", "profile.use"]`; `*` wildcard). Wrap in try/catch and `ctx.showToast(..., { style: "failure", message })`.

## Staged edits (draft → apply)

Row actions stage an op in `ctx.storage`; one Apply row validates everything and writes.

```ts
interface Op { file: string; path: string[]; value?: unknown; remove?: true }
const upsert = (ops: Op[], op: Op) => [...ops.filter(o => !same(o, op)), op];   // later op on same file+path replaces the earlier

async function stage(ctx, op: Op, original: unknown) {
  const same = op.remove ? original === undefined : JSON.stringify(op.value) === JSON.stringify(original);
  const ops = await loadDraft(ctx.storage);
  await saveDraft(ctx.storage, same ? discard(ops, op) : upsert(ops, op));   // back to the disk value = no longer pending
  await ctx.storage.delete("status");
}
```
Apply: re-read every file fresh, apply ops, validate ALL documents, write nothing if the draft introduces an error (errors already on disk must not block unrelated edits), write atomically, then `ctx.runCoreCommand(["reload"])`; store a `✓ …` / `✗ …` status string. Render `applyOps(orig, ops)` so pending values show immediately, mark changed rows with `● ` and a yellow `color1`, and show Apply / Discard rows with the pending count.

## Split-pane layout

```ts
{ type: "group", direction: "row", gap: 8, sections: [
  { id: "sidebar", flex: 1, scrollable: true, style: { background: bg2, borderRadius: 8, padding: 4 },
    content: { type: "group", direction: "column", gap: 6, sections: [
      { id: "panes",  navigable: true, content: { type: "list", datas: paneItems } },
      { id: "footer", navigable: true, content: { type: "list", datas: [apply, discard] } },
    ] } },
  { id: "detail", flex: 3, scrollable: true,
    content: { type: "group", direction: "column", gap: 4, sections: [title, ...messages, ...cards] } },
] }
```
- Card = a `list` section with `style: { background: bg1, borderRadius: 8, padding: 4 }` after a small caps `text` heading section.
- Titles / messages: `text` with `textSize1` (18 title, 11–12 body) and `color1`.
- `pinned: true` on every row and `querySearchActive: false` so global search does not hide the pane.
- Several `navigable: true` sections in one group are fine; the cursor moves through them.

## Row builder

```ts
const row = (id, label, value, { pending, color, hint, action, control }) => ({
  id: `${OWNS}-${id}`, pinned: true,
  attribute: {
    label1: `${pending ? "● " : "  "}${label}`, color1: pending ? yellow : fg,
    label2: value, color2: color ?? blue,
    labelRight: hint ?? "\u00A0", colorRight: fg4, textSizeRight: 11,       // nbsp keeps the row height stable
  },
  ...(control ? { control } : {}), ...(action ? { action } : {}),
});
```
Cycle a value on Enter: enum → next option; numbers → next larger in a list (wrap); bool → `control: { kind: "toggle", checked }` with an action that flips it.

## Function actions

```ts
const act = (fn: () => Promise<void>, then: "refresh" | "dismiss" = "refresh"): Action =>
  ({ run: async () => { await fn(); }, then });
const openFile = (path: string) => act(async () => { await ctx.exec(`open ${shq(path)}`); }, "dismiss");
```

## Fallback content when data cannot be read

Return a `group` with a red `text` message and a list of rows that open the relevant files, instead of throwing from `render`.

## Type helpers (no names to import)

```ts
type Action  = NonNullable<WidgetItem["action"]>;
type Control = NonNullable<WidgetItem["control"]>;
type GroupSection = Extract<WidgetContent, { type: "group" }>["sections"][number];
```

## Plugin-wide search and nav

`definePlugin({ search: async (q, ctx) => SearchResultItem[], corpus: async ctx => Document[] })` (shapes in widget-api.md); `createWidget({ nav: { owns, left, right, tree } })` (`left`/`right` need `tree`).

## User-editable config.json

```ts
const CONFIG = `"${pluginConfigFile("config.json")}"`;
const DEFAULT_CONFIG_JSON = JSON.stringify({ root: "~/Notes", stale_days: 7, tabs: [/* … */] }, null, 2) + "\n";

async function loadConfig(ctx: Exec): Promise<{ cfg: Config | null; error: string }> {
  const res = await ctx.exec(`cat ${CONFIG} 2>/dev/null`);
  if (!res.stdout.trim()) {                                          // first run: write the default, then use it
    await ctx.exec(`printf %s ${shq(DEFAULT_CONFIG_JSON)} > ${CONFIG}`);
    return parseConfig(DEFAULT_CONFIG_JSON);
  }
  return parseConfig(res.stdout);
}
```
`parseConfig(raw)` returns `{ cfg, error }` and is tolerant: wrap `JSON.parse` in try/catch; require the few mandatory fields (`root`, at least one valid tab) and return a clear `error` otherwise; for lists, drop invalid entries instead of failing (`key` matches `/^[A-Za-z0-9_-]+$/`, `dir` non-empty and without `..`); default every optional field (`icon ?? "📄"`, `stale_days > 0 ? n : 7`, enums checked against their allowed values).
Document each key in the README (one line each). Everything the user can vary (tabs, folders, naming, templates, thresholds) lives in the config; scripts are built from it with `shq`.

## Error pane with a way out

When config or data is unusable return a `group`: a `text` with the message (red for config errors, yellow for a missing folder, include the file path) and a `rows` bar with an "Open config" row (`act(ctx, "open " + CONFIG, "dismiss")`). Never throw from `render`.

## Folder-backed list (newest N files)

One script lists `path|title` for the newest files; render maps each to a list row: `label1` = middle-truncated title (`s.slice(0, head) + "...." + s.slice(-tail)`, ~36 chars), `labelRight` = `[subfolder, date].filter(Boolean).join(" · ") || "\u00A0"`, `pinned: true`, `action: act(ctx, "open " + shq(path), "dismiss")`. An empty folder shows one row "No notes yet". Use `navigable: notes.length > 0` on that section. A slow `repeat` (e.g. 30 s) picks up edits made in other apps.

## Badges and warnings from counts

Per tab, one `count:<key>` (and optional `stale:<key>`, `orphans:<key>`) line in the state read. Show the count as `label3` on the tab (yellow when the stale count > 0) and a single `⚠ n X older than N days · …` `text` section only when something is flagged.

## Action bar rows

`rows` item = small caption (`label1`, fg4, uppercase text such as `NEW`, `CLIP`, `VAULT`) + value (`label2`, coloured). Cycling rows (`NEW IN` → next sub-folder) store the choice in a state file; others run a script or `open` something.


---

# Core quirks (things that surprise you)

## skills/jimcast-plugin/references/core-quirks.md

## Loading and routing

1. **`repeat` has two sources, manifest first.** `package.json` `jimcast.widgets[].repeat` wins (even `enable:false`); otherwise core uses the `repeat` from `createWidget`, learned from the first render. Both need core's repeat patches (`docs/core-changes.md`); without them a widget renders once and updates on actions only.
2. **`jimcast.widgets[]`** gives `show_in`, `searchable`, `repeat`. Each entry's `id` is REQUIRED (the suffix after `<plugin id>.`): a missing `id` makes the manifest fail to parse. The main widget is never listed. Undeclared widgets render only where `config_section.json` places them, in default mode.
3. **Id prefixes are global.** Core routes keys, CLI and live-select by item-id prefix. Core's built-ins own `fm`, `cp`, `em`, `cal-`, `pomodoro`; reuse them and core handles your rows. Use `ext…`.
4. **Spec ids default to the FULL widget id** (`cli.id ?? widgetId`; the plugin id for the main widget), not the last segment. Duplicate spec ids / command ids are logged to stderr. `owns` is required and must be specific.
5. **Core copies only `dist/` and `package.json`.** No `node_modules` at runtime: bundle the SDK.
6. **Widget id routing**: `render_widget` takes the first dot-separated segment as the plugin name.
7. **Actions** from plugins are serialized as function ids; they work only for items core knows how to dispatch back. `then: "expand"` is for static `cmd` actions and `expandable` widgets.
8. **Search**: `section.querySearchActive` controls whether the widget takes part (set `false` for pane-style UIs whose rows must always show); `searchable:false` in the manifest hides expensive widgets from search-only results.
9. **Stateless by design**: nothing persists in the plugin process between renders that you can rely on.
10. **Fonts and radius**: core's `theme.font.*`, `radius.*`, `alpha()` are not in the SDK: use local constants/helpers (`alpha` = append a 2-digit hex alpha to `#rrggbb`).
11. **Specs are registered once per plugin process** (`listWidgetSpecs`). New CLI commands / key actions / nav handlers need a full quit and relaunch of core, not a reload. Plugin processes outlive reloads.
12. **`showIn` and `repeat` are sent with every render** along with `title`, `titleShow`, `navigationActive`, `querySearchActive`, `padding`.
13. **`renderQuery` widgets** receive the search text and may return `null`, which hides the widget.

## Rendering

14. **`list` `image` is an `<img src>`**: absolute path (via Tauri asset protocol, `$HOME/**` only), https or `data:` URL. An emoji fails to load and is silently dropped. If any row has an image, every row reserves a 36px icon column. Emoji work as `image` only in `grid-*` and `tiles`.
15. **`progress` takes its percentage from `labelRight`** via `parseFloat`, clamped 0–100: `"62%"` → 62; `"24:10"` → 24 (wrong); `"512M"` → 100. There is no separate percent field, so put the percent first (time left goes in `label1`). `label1` is drawn small-caps with a fixed colour; `color2` has no effect; `color1` = bar fill; `colorRight` = right text.
16. **`pinned` is honoured only by `list`, `rows`, `progress`.** `grid-*`, `tiles`, `columns`, `badges` ignore it; `tiles` never filter on search.
17. **Search filters on text**: `list`/`grid`/`progress` match `label1 label2 labelRight`; `rows`/`columns` match `label1 label2`; `badges`/`text` match `label1`. A match on the section title shows everything. When search narrows to exactly one item, every sibling is hidden.
18. **`rows` is a horizontal strip**, not compact vertical rows: items are `flex:1`, centred, `label1` small on top, `label2` value and `label3` accessory below; `image` is ignored.
19. **`clickAction` changes mouse semantics.** Without it every click runs `action`. With it: single click → `clickAction` after 250 ms, double click → `action` (same as Enter), 3+ clicks ignored.
20. **Selection index = position in that content's `datas`.** Keep `datas` in visual order; no invisible items.
21. **`tiles`**: the cursor tile is scaled 1.35× and the caption shows its `label1`; a tile shows `image` else `label1` only with `labels:true`; tile height = section width ÷ `columns` (square); font is fixed small (`textSize` ignored); swatch = `style.background`.
22. **`group` sections**: `flex` defaults to 1 in a row group, nothing in a column group; `height` / `maxHeight` scroll (`overflow-y:auto`) unless `scrollable:false`, which clips. Section `id` is the React key.
23. **Colour strings** (`color1..`, `style.background`, `style.borderColor`) accept presets (`green red yellow blue purple aqua orange default`; bright theme colours) or any CSS colour.
24. **`control: { kind:"toggle", checked, disabled }`** draws a switch on the right of a `list` row beside `labelRight`. It does nothing by itself: the row's `action` must flip the state.
25. **A row with no `action` is display-only.** `pinned: true` on every row of a pane-style UI keeps it visible during search.

## Runtime and RPC

26. **stdout is the RPC channel**: `console.log` corrupts the protocol. Use `console.error` (core inherits stderr) or run with `JIMCAST_DEBUG=1` for SDK debug lines.
27. **Every RPC times out after 30 s**, including `ctx.exec` (a larger `timeoutMs` does not help); `ctx.dispatch` and `ctx.runCoreCommand` get a longer limit. Run long jobs in the background and poll a state file.
28. **`ctx.exec` never rejects** on non-zero exit or timeout; check `exitCode` / `timedOut` (`execSucceeded`). **`execStreamed` is buffered**: the command ends, then `onLine` fires per line.
29. **`run` must return `Promise<void>`**: `run: () => ctx.exec(cmd)` is a type error; write `async () => { await ctx.exec(cmd); }`.
30. **Action closures are registered by `scope + item id`** (`<widgetId>[:<sectionId>]` + id; `clickAction` adds `:click`). Two items with the same id in the same widget/section overwrite each other's action. Re-rendering overwrites its entry, so `repeat` does not leak. Closures keep the render-time `ctx`.
31. **CLI / key / nav / expandable contexts get an empty `env` and the default theme** (core sends only a theme name on render). Read colours in `render`, not in handlers.
32. **`ctx.keyLabels()` is async** and resolves `{}` for an unknown spec id, `""` for unbound actions. **Widget keys are active only while the widget is the open expandable.**
33. **`ctx.storage` is async** (strings only; 100 KB per value; 10 MB per plugin). Shell scripts cannot read it: state a script or background job needs stays in `pluginDataFile()` files.
34. **The plugin is a Node process.** It can read/write host-owned files with `node:fs/promises` and `process.env.JIMCAST_HOME` (set by core; fallback `~/.jimcast`) without extra capabilities. That is not plugin data: mark such lines `data-path-ok`.
35. **`ctx.runCoreCommand(argv)`** rejects unless the command is in `jimcast.core_commands` (dotted words, `*` wildcard). Wrap in try/catch and report with `ctx.showToast`.
36. **`nav` handlers must not `ctx.dispatch`**; core re-renders after them. `left`/`right` need `tree`.
37. **`definePlugin` takes `{ description, widgets, search?, corpus? }`**: no `name`.
38. **Capabilities**: `shell`, `widget-cli`, `widget-keys` (and `fs:read`, `network`, `notify`); unknown strings are ignored, so a typo fails silently.
39. **`WidgetItem.style` honours only `background`, `borderColor`, `borderWidth`, `borderRadius`, `padding`.** Extra keys type-check when passed through a variable but are ignored at render time.
40. **The CLI target is the plugin id or a catalog alias**; legacy per-plugin `x<name>` CLI ids no longer exist. Do not copy them from old code or comments.
41. **Config seeding never overwrites.** `install.sh` copies `jimcast.config` files into `<home>/plugin-data/<package name>/<config dir>/` only when absent; user edits survive reinstalls and new defaults do not propagate.
42. **Dev vs prod home.** `--dev` installs into `<jimcast-core>/.jimcast.dev`, prod into `~/.jimcast`. The SDK's data/config path helpers use `~/.jimcast/plugin-data/<id>/` regardless (OS home dir, not `JIMCAST_HOME`), so a dev install's seeded config may not be found: write a first-run default, or read `process.env.JIMCAST_HOME` yourself.
43. **Installed folder = package `name`**, and `jimcast.config` / `jimcast.app_config` must be plain names (no slashes, no `..`) of things that exist in the plugin folder, or the install aborts.
44. **A fixed section height clips or scrolls content that is taller than it.** Tiles are square, so their height depends on window width; `rows` bars and text lines add padding. Fix heights only on content you intend to scroll.


---

# Porting a built-in core widget to a plugin

## skills/jimcast-plugin/references/porting-from-core.md

Do the same mechanical steps every time:

| Core (`descriptors/x.ts`) | Plugin |
|---|---|
| `port.shellExec(cmd, opts)` | `ctx.exec(cmd)` |
| `{ cmd, params:{p}, then }` with `{p}` interpolation | `{ run: async () => { await ctx.exec(cmdWithShq); }, then }` (static `{ cmd, params, then }` still works) |
| `theme.color.*` | `ctx.host.theme.colors` + fallbacks |
| `theme.font.*`, `radius.*`, `alpha()` | local constants / helpers |
| `registerWidgetCli({ id, owns, commands })` | `createWidget({ cli: { owns, commands } })` (no id) |
| `registerWidgetKeys({...})` | `createWidget({ keys: { owns, actions } })` |
| `port.shellExec` inside CLI | `ctx.exec` |
| `repeat` on the descriptor | `repeat` in `createWidget` (and/or manifest `jimcast.widgets[]`) |
| state in `~/.jimcast/<x>` | `pluginDataFile(name)` / `pluginDataDir()` from `@jimcast/sdk` |
| widget / CLI / keys id (`files`) | none: the plugin id (`package.json` `name`, reverse-DNS) is the id of the main widget; extra widgets are `<plugin id>.<local id>` |
| CLI name `files` | a catalog alias in `config.json` (`"files": { "use": "<plugin id>" }`) |
| core item ids (`fm…`, `cp…`, `em…`) | `ext…` prefixed ids (core routes by id prefix) |

## Rules

- **No ids for the main widget.** No `id` in `createWidget`, no `name` in `definePlugin`; CLI / keys `id` optional; `owns` required.
- **Plugin data only in `pluginDataDir()`.** No `~/.jimcast/...`, `$HOME`, `homedir()`, `/tmp`, `ext-` paths in plugin code.
- **User-chosen paths** (files the user browses or opens) are not plugin data (`data-path-ok` comment).
- **State migration:** copy old state once, e.g. `cp -R ~/.jimcast/<old dir>/. ~/.jimcast/plugin-data/<plugin id>/`.
- **Stale ids:** after conversion `jimcast widget list` must show only full ids.
- Port the data, not the React: core renders plugin content with the same components as its own widgets, so read content-types.md first (list `image` is an `<img src>`, progress parses `labelRight`, tiles do not filter on search).

## Files

Split: `shell.ts` (scripts + state read), `render.ts` (view, `act`, `cliItem`, `OWNS`), `commands.ts` (CLI + keys), `index.ts`; static data in `catalog.ts` / `palettes.ts`.
Document differences in the README under "Differences from the built-in".


---

# Pre-flight checklist

## skills/jimcast-plugin/references/checklist.md

Manifest and build
- [ ] `package.json`: `name` (reverse-DNS), `main: "dist/index.mjs"`, `type: "module"`, `jimcast.capabilities`
- [ ] capabilities: `shell` (any `ctx.exec`), `widget-cli` (if `cli`), `widget-keys` (if `keys`); `core_commands` if `runCoreCommand` is used
- [ ] `jimcast.widgets[]` only for extra widgets / manifest `repeat`; every entry has an `id`
- [ ] `tsdown.config.ts` bundles `@jimcast/*` (core copies only `dist/` + `package.json`)
- [ ] `jimcast.config` (plain folder name, exists) holds default config files; `jimcast.app_config` (plain file name, valid JSON) if an alias/config fragment is shipped
- [ ] the plugin reads its config from the same path it seeds/writes (`pluginConfigFile`), and writes a default on first run (dev installs seed elsewhere)
- [ ] relative imports end in `.js`; `pnpm typecheck` and `pnpm build` pass

Ids
- [ ] no `id` in the main `createWidget`; `definePlugin({ description, widgets })` without `name`; `cli.owns` / `keys.owns` set
- [ ] item ids unique per widget and per group section, stable across renders, all `ext…`-prefixed (never `fm`, `cp`, `em`, `cal-`, `pomodoro`)
- [ ] group section ids unique
- [ ] index-based ids where values can repeat

Shell and state
- [ ] every action `run` is `async () => { await … }` (returns `Promise<void>`)
- [ ] every interpolated shell value goes through `shq()`; names/hex sanitized
- [ ] scripts are POSIX `sh`; one `ctx.exec` per render; key=value state read with defaults
- [ ] state via `pluginDataFile()` (scripts read it) or `ctx.storage` (UI state); missing files handled; stale references dropped
- [ ] time-based UI stores a timestamp; `repeat` set
- [ ] nothing runs longer than 30 s in a handler (background it); `execSucceeded` where failure matters
- [ ] user-editable settings live in `config.json` (default seeded + written on first run, tolerant parser, error pane with an "Open config" row, keys documented in the README)
- [ ] user-configured paths go through a `shPath` helper and carry a `data-path-ok` comment
- [ ] `style` uses only background / borderColor / borderWidth / borderRadius / padding
- [ ] no `console.log` (stdout is RPC); `console.error` only
- [ ] `./scripts/check-data-paths.sh` passes

UI
- [ ] colours from `ctx.host.theme.colors` with fallbacks, or preset names
- [ ] `list` `image` is a path / https / data: URL (emoji only in `grid-*` and `tiles`)
- [ ] `progress`: `labelRight` starts with the percentage (`"62%"`)
- [ ] fixed `height` only on deliberately scrolling list/progress columns; tiles, tab bars and text lines size naturally (a fixed height clips them)
- [ ] `pinned: true` where rows must survive search (list / rows / progress only)
- [ ] empty states handled with a `text` message
- [ ] destructive actions confirm (`--yes`); deletes go to Trash / a trash folder

Delivery
- [ ] CLI: `status` (`--json`) + verbs; argument validation throws clear errors; `jimcast widget commands <plugin id>` lists them
- [ ] `await ctx.keyLabels(…)` with fallbacks if hints are shown
- [ ] README: build/install, config alias + section entry, CLI examples, "Differences" if it is a port
- [ ] row added to root `README.md` and `docs/plugin-catalog.md`
- [ ] `jimcast widget list` shows only full ids; core fully relaunched after changing commands/keys


---

# Plugin source: widget-gallery

### widget-gallery/package.json

```json
{
  "name": "com.jimcast.plugins.widget-gallery",
  "version": "0.1.0",
  "private": true,
  "description": "Widget gallery: every common widget pattern in one plugin, with CLI and keys.",
  "type": "module",
  "main": "dist/index.mjs",
  "scripts": {
    "build": "tsdown",
    "dev": "tsdown --watch",
    "typecheck": "tsc --noEmit"
  },
  "jimcast": {
    "capabilities": [
      "shell",
      "widget-cli",
      "widget-keys"
    ]
  },
  "devDependencies": {
    "@jimcast/protocol": "link:../../../jimcast-sdk/packages/protocol",
    "@jimcast/sdk": "link:../../../jimcast-sdk/packages/sdk",
    "@types/node": "^22.0.0",
    "tsdown": ">=0.15.0",
    "typescript": "^5.6.0"
  },
  "license": "MIT"
}
```

### widget-gallery/tsconfig.json

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "lib": ["ES2022"],
    "types": ["node"],
    "strict": true,
    "skipLibCheck": true,
    "noEmit": true,
    "esModuleInterop": true,
    "isolatedModules": true
  },
  "include": ["src"]
}
```

### widget-gallery/tsdown.config.ts

```ts
import { defineConfig } from "tsdown";

// Core copies only dist/ and package.json into ~/.jimcast/plugins/<name>/, with
// no node_modules, so the SDK has to be bundled into the output.
export default defineConfig({
  entry: ["src/index.ts"],
  format: "esm",
  platform: "node",
  target: "node20",
  outDir: "dist",
  clean: true,
  dts: false,
  deps: { alwaysBundle: [/^@jimcast\//] },
});
```

### widget-gallery/README.md

```md
# widget-gallery

A complete plugin that exercises every common widget pattern. Copy the folder to start a new plugin.

| File | Role |
|---|---|
| `src/shell.ts` | `shq`, `normHex`, shell scripts, key=value state read (one exec per render), `TABS` |
| `src/render.ts` | view: tab bar (`rows`), pages `list` / `tiles` / `timer` (`progress` + `grid-3`) / `layout` (`group` row), footer `text`; helpers `act`, `call`, `cliItem`, `OWNS` |
| `src/commands.ts` | CLI (`status --json`, `tab`, `inc`, `start`, `save`, `reset --yes`) and keys (`shift+h` / `shift+l`) |
| `src/index.ts` | `createWidget` + `definePlugin` + `bootstrapPlugin` |

Patterns shown: tabs from a state file; counter; toggle `control`; click ≠ Enter (`clickAction`); `pinned`; swatch tiles (click saves idempotently, Enter copies and dismisses); saved list with an empty state; emoji tiles; timer from a timestamp with `repeat`; two scrolling columns; footer key hints from `keyLabels`; CLI validation, `--json`, `--yes`; keys with focus.

## Install

```bash
./scripts/install.sh widget-gallery            # add --dev to install into the dev app home
```

Add the alias to `~/.jimcast/config.json`, place it in a section of `config_section.json`, then fully quit and relaunch jimcast-core:

```json
"widgets": { "widget-gallery": { "use": "com.jimcast.plugins.widget-gallery" } }
```

`repeat` (timer tab) needs core's repeat support; without it the widget updates on actions only.

## CLI

```bash
jimcast widget commands com.jimcast.plugins.widget-gallery
jimcast widget command com.jimcast.plugins.widget-gallery status --json
jimcast widget command com.jimcast.plugins.widget-gallery tab tiles
jimcast widget command com.jimcast.plugins.widget-gallery save '#ff8800' '#00aaff'
jimcast widget command com.jimcast.plugins.widget-gallery reset --yes
```

## Keys

`shift+l` / `shift+h` switch tab (active while the widget is the open expandable). Remap in `~/.jimcast/keybindings.json`:
`"widgets": { "com.jimcast.plugins.widget-gallery": { "next-tab": "l" } }`.

## Make your own

1. Rename `name` in `package.json` (`com.jimcast.plugins.<yours>`), the `extgal` prefix and the folder.
2. Replace `TABS`, the state files and the pages. Keep `shq`, the one-exec key=value read, `pluginDataFile`, unique `ext…` ids and async action closures.
3. Walk `references/checklist.md`.
```

---

# Prompt: create a brand-new plugin

## skills/jimcast-plugin/references/new-plugin-prompt.md

Paste the bundle above into the model first, then send this message with the SPEC filled in.

```
You are writing a Jimcast plugin. Use ONLY the APIs, content types and conventions in the bundle above.
Files to output, in full (no ellipses): package.json, tsconfig.json, tsdown.config.ts, README.md,
src/index.ts (wiring), src/shell.ts (scripts + state read), src/render.ts (view, OWNS, act, cliItem),
src/commands.ts (CLI + keys), plus src/catalog.ts if there is static data.

SPEC
- Plugin name (human):            <e.g. "Quick Links">
- Plugin id (reverse-DNS):        <e.g. "com.jimcast.plugins.quick-links">
- Item id prefix (ext…):          <e.g. "extql">
- What it does (1-3 sentences):   <…>
- Views / tabs:                   <each view and the content type: list, rows, tiles, progress, grid-3, group …>
- Data it stores:                 <what; single values or one line per record; user-named files?>
- Actions (Enter / click):        <what each row does; mark destructive ones; click vs Enter differences>
- Shell tools it needs:           <pbcopy, open, osascript, …>
- Live updating (repeat)?         <yes: every N s / no>
- CLI commands:                   <status, add <text>, … (destructive ones need --yes)>
- Keys:                           <action id, default key, effect> (keys only work while the widget is the open expandable)

RULES
1. Manifest capabilities: `shell`, plus `widget-cli` / `widget-keys` if used. No `id` for the main widget; no `name` in definePlugin.
2. Item ids `ext…`-prefixed, unique per widget/section, stable; index-based when values can repeat.
3. Every action `run` is `async () => { await … }`. Use `act` / `cliItem` helpers.
4. Shell: POSIX sh, every interpolated value through shq(), state only via pluginDataFile() (or ctx.storage for UI state), one ctx.exec per render, key=value state read with defaults.
5. Time-based UI stores a timestamp. Nothing blocks longer than 30 s. No console.log.
6. Respect content-types.md and core-quirks.md (list image is not an emoji; progress percent comes from labelRight; pinned only in list/rows/progress; tiles do not filter).
7. Finish with the checklist.md items, each ticked or explained, and list anything you were unsure about.
```
