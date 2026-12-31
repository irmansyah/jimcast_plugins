# Panel API cheat sheet

## skills/jimcast-plugin/references/widget-api.md

## createWidget / definePlugin / bootstrapPlugin

```ts
createWidget({
  id?: "rows",                       // local id, no dots. OMIT for the main panel (full id = plugin id)
  section: { title, titleShow, navigationActive, querySearchActive, padding },   // all optional
  showIn: ["default"],               // modes; optional
  repeat: { enable: true, seconds: 1 },   // re-render every N s while visible
  action, expandable, nav,           // advanced, see advanced-patterns.md
  cli:  { id?, owns, commands },     // owns = item-id prefix(es), required; id defaults to the full panel id: omit
  keys: { id?, owns, actions },
  render: async (ctx, params?) => WidgetContent,
  // or instead of render:  renderQuery: (ctx, q) => WidgetContent | null   (search-driven; null hides the panel)
})
definePlugin({ description, widgets: [widget], search?, corpus?, island? })    // no `name`: it is package.json name
bootstrapPlugin(plugin)           // from "@jimcast/sdk/runtime"; last line of index.ts
```

Full ids: main panel = plugin id; extra panel = `<plugin id>.<local id>`. Convention: `export const plugin = definePlugin(...); export default plugin; bootstrapPlugin(plugin);`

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
| `ctx.keyLabels(specId)` | **async** → `Record<actionId, label>`; unbound = `""`; `{}` if unknown. `specId` = keys spec id = full panel id by default → `pluginId()` for the main panel. Cached 1.5 s |
| `ctx.host.theme.colors` | `fg fg2 fg4 bg bg1 bg2 bg3 blue yellow brightGreen brightRed brightAqua brightYellow brightOrange brightBlue …` |
| `ctx.env` | `{ jimcastVersion, platform, pluginVersion }` (empty in CLI / key / nav handlers) |
| CLI ctx adds `args`, `cwd`, `dispatch(item, opts)`, `showBar()` | |
| Key ctx adds `focusedItemId`, `dispatch(item, opts)` | |

From `@jimcast/sdk`: `pluginId()`, `pluginDataFile(name)`, `pluginDataDir()`, `pluginConfigDir()`, `pluginConfigFile(name)`, `qualifyWidgetId()`, `execSucceeded(res)`, `execFailed(res)`, `scoreFields`, `attributeFields`, `documentFields`, `FIELD_WEIGHT`, `parseKey`, `keyLabel`.
`pluginDataFile(name)`: relative name matching `[A-Za-z0-9._/-]`, no `..`; creates parent dirs synchronously; safe at module load. `pluginConfigFile(name)`: default config seeded by the installer from the folder named in `package.json` `jimcast.config`.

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
`then`: `"refresh" | "dismiss" | "refresh|dismiss"` (and `"expand"` for `expandable` panels). `insertQuery` writes into the search input.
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
// { id, kind:"widget", widgetId: "rows" | full id, params? }  → another panel of this plugin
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

- Everything under `jimcast` is optional. `widgets[]` is only for extra panels or manifest-level `show_in` / `searchable` / `repeat` (manifest `repeat` wins over `createWidget`'s). **Each entry's `id` is required** (the suffix after `<plugin id>.`); the main panel is never listed.
- `show_in` empty = `["default"]`; `searchable` default true; `repeat.seconds` clamped to ≥ 1.
- `capabilities` core understands: `shell`, `fs:read`, `network`, `notify`, `widget-cli`, `widget-keys`, `island`; unknown strings are ignored.
- `config`: plain folder name (no `/`, `..`, not `.`) in the plugin folder whose files the installer seeds into the plugin's data dir (see Install below). `app_config`: plain file name of a JSON fragment for the host `config.json` (e.g. a panel alias); installed next to `package.json`, must be valid JSON.
- `core_commands`: allow-list for `ctx.runCoreCommand`; argv words joined by dots (`["profile","use",id]` → `"profile.use"`), `*` wildcard (`"panel.*"`).

## Project files (canonical)

`package.json`
```json
{
  "name": "com.example.myplugin", "version": "0.1.0", "private": true, "license": "MIT",
  "description": "…", "type": "module", "main": "dist/index.mjs",
  "scripts": { "build": "tsdown", "dev": "tsdown --watch", "typecheck": "tsc --noEmit" },
  "jimcast": { "capabilities": ["shell", "widget-cli", "widget-keys"] },
  "devDependencies": {
    "@jimcast/protocol": "^0.1.0",
    "@jimcast/sdk": "^0.1.0",
    "@types/node": "^22.0.0", "tsdown": ">=0.15.0", "typescript": "^5.6.0"
  }
}
```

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

## Install and config seeding

`jimcast plugin install <folder> [--dev] [--no-build] [--no-reload] [--home <dir>]` (needs `node` and `pnpm`).

- Builds with `pnpm install && pnpm build`, then copies `dist/`, `dist-backend/` (if present), `package.json`, `manifest.json` (if present) and the `app_config` file (if declared) to `<home>/plugins/<installed name>/`. Stale files are removed. The folder name is always the package `name`; core routes panel ids on it.
- `--dev` installs a side-by-side copy named `<package name>-dev`, with its own alias and its own plugin data. Only the installed `package.json` is renamed; your source is untouched. Without `--dev` the real copy is installed.
- Registers `"<alias>": { "use": "<installed name>" }` under `widgets` in `<home>/config.json`. An existing alias is never overwritten.
- **Config seeding**: if `package.json` declares `jimcast.config`, every file of that folder is copied to `<home>/plugin-data/<installed name>/<config dir>/` only if it does not exist there yet. User edits survive reinstalls; changed defaults do not reach an existing install.
- `app_config` is installed with the plugin; merge it into `<home>/config.json` if core does not apply it automatically.
- `<home>` is `--home`, else `JIMCAST_HOME`, else `~/.jimcast`.
- A bare name (`jimcast plugin install <name>`) installs from the official registry; a local folder must be written as a path (`./x`, `/abs/x`).
- Afterwards the installer asks the running app to reload. Fully quit and relaunch when the plugin process was already running or its commands or keys changed.

## Island

A small pill outside the command bar that shows rows from plugins. Add `"island"` to
`jimcast.capabilities` and pass `island` to `definePlugin`:

```ts
definePlugin({ widgets: [widget], island: async (ctx): Promise<IslandRow[]> =>
  [{ id: "sync", name: "Sync", title: "Syncing", busy: true }] })
```

| Field | Meaning |
|---|---|
| `title` | required text |
| `id` | stable id; a row with an `id` and no `progress` gets "started" and "finished" messages |
| `name` | name used in those messages (default: `title`) |
| `busy` | spinner instead of an idle circle |
| `progress` | 0 to 100; shows a bar and the title |

- `IslandRow.icon` exists in the type, but core currently ignores it.
- Core polls every 5 s, or every 1 s while any row has `progress`. The first answer announces nothing.
- Rows are grouped per plugin: several progress rows show one averaged bar, the first title and `+N`.
- Return `[]` to show nothing. Clicking the group opens the plugin's panel. The user can disable the island.
- `jimcast.icon` in `package.json`: an SVG or PNG path inside the installed plugin folder (up to 64 KB,
  e.g. `dist/icons/x.svg`, so the build must copy it), or a short text symbol. Default: a letter from the plugin id.

## User config file

`"jimcast": { "config": "config" }` sends the plugin's `config/` folder, as a folder, into `<home>/plugin-data/<plugin id>/`: `config/init_dirs.json` in the repo becomes `<home>/plugin-data/<plugin id>/config/init_dirs.json`, read with `pluginConfigFile("init_dirs.json")`. Ship defaults this way (e.g. `config/config.json`). They land in `<home>/plugin-data/<plugin id>/config/config.json` (prod: `~/.jimcast/plugin-data/<plugin id>/config/config.json`). Read it with `pluginConfigFile("config.json")` (same name rules as `pluginDataFile`; the folder name comes from `jimcast.config`, default `config`).
Caveats:
- `pluginDataDir()`, `pluginDataFile()`, `pluginConfigDir()` and `pluginConfigFile()` follow `JIMCAST_HOME` (default `~/.jimcast`), so plugin data and seeded config land under `<home>/plugin-data/<plugin id>/` of the app that runs the plugin. The installer seeds `jimcast.config` into the same place. Never read or write `~/.jimcast` yourself.
- Therefore always handle a missing or empty file by writing a built-in default on first run; the plugin must work without install-time seeding.
- Read and write the same path: if the plugin keeps its config at `<plugin-data>/<id>/config.json` it will not see the seeded `<plugin-data>/<id>/config/config.json`.
See advanced-patterns.md for the parse / validate / error-pane pattern.
