---
name: jimcast-plugin
description: Write, review, debug or port jimcast plugins (external widgets built with TypeScript and @jimcast/sdk). Use when the user wants a new jimcast widget or plugin, wants to add CLI commands or keyboard actions to one, asks why a plugin widget does not render, update or refresh, or wants to move a built-in core widget into an external plugin.
---

# jimcast-plugin

A jimcast plugin is a Node program that renders **widgets** (plain data, not HTML) into the jimcast command bar.
Users interact by keyboard, mouse and CLI. The plugin never draws: it returns a `WidgetContent` tree and attaches action closures to items.

## Fast path

1. Scaffold `plugins/<name>` (`./scripts/new-plugin.sh <name>`) or copy a finished plugin; rename the package, the id prefix and the state files.
2. Edit `src/render.ts` (the view), `src/shell.ts` (state + scripts), `src/commands.ts` (CLI + keys), `src/index.ts` (wiring).
3. `pnpm install && pnpm typecheck && pnpm build`.
4. `./scripts/install.sh <name>` builds and copies `dist/` + `package.json` to `<home>/plugins/<package name>/` and seeds `config/` into `<home>/plugin-data/<package name>/config/` (never overwriting). `<home>` is `~/.jimcast` (default, `--prod`) or `<jimcast-core>/.jimcast.dev` (`--dev`); `--no-build`, `--debug`, `--all`, `--community`, `--internal` exist (widget-api.md, Install).
5. Add an alias under `widgets` in `~/.jimcast/config.json` (`"<alias>": { "use": "<plugin id>" }`), place it in a section of `profiles.json`, fully quit and relaunch jimcast-core.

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
9. Capabilities in `package.json`: `shell` (any `ctx.exec`), `widget-cli`, `widget-keys`, `island`. `core_commands` allow-lists `ctx.runCoreCommand`.
10. `ctx.keyLabels()` is async. Widget keys work only while the widget is the open expandable.
11. Never `rm` user files: move to Trash. Destructive CLI verbs need `--yes`.
12. stdout is the RPC channel: never `console.log`; use `console.error`.
13. Every RPC (including `ctx.exec`) times out after 30 s: run long jobs in the background.
14. New CLI commands / keys need a full quit and relaunch of core (specs are read once per plugin start).
15. The CLI is addressed by the plugin id or by a catalog alias from `config.json` (`jimcast panel command <plugin id | alias> <command>`). There is no separate per-plugin CLI name: do not invent `x<name>` ids.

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
