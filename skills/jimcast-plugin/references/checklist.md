# Pre-flight checklist

## skills/jimcast-plugin/references/checklist.md

Manifest and build
- [ ] `package.json`: `name` (reverse-DNS), `main: "dist/index.mjs"`, `type: "module"`, `jimcast.capabilities`
- [ ] capabilities: `shell` (any `ctx.exec`), `widget-cli` (if `cli`), `widget-keys` (if `keys`), `island` (if `island`); `core_commands` if `runCoreCommand` is used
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
- [ ] CLI: `status` (`--json`) + verbs; argument validation throws clear errors; `jimcast panel commands <plugin id>` lists them
- [ ] `await ctx.keyLabels(…)` with fallbacks if hints are shown
- [ ] README: build/install, config alias + section entry, CLI examples, "Differences" if it is a port
- [ ] row added to root `README.md` and `docs/plugin-catalog.md`
- [ ] `jimcast panel list` shows only full ids; core fully relaunched after changing commands/keys
