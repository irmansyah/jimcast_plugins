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
