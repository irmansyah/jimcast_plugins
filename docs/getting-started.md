# Getting started

## Prerequisites

- macOS, jimcast-core installed and running
- Node 20+, pnpm 9+
- The SDK comes from the packed tarballs in `vendor/` (overrides in `pnpm-workspace.yaml`). After an SDK change, rebuild and repack them, then `pnpm install --force`

## 1. Run a plugin

```bash
pnpm install
./scripts/install.sh plugins/pomodoro
```

`install.sh` builds the plugin and copies `dist/` + `package.json` (plus `dist-backend/`, `manifest.json` and the `app_config` file when present) to `~/.jimcast/plugins/com.jimcast.plugins.pomodoro/`. A `config/` folder is seeded into the plugin's data dir without overwriting.
It auto-detects native (`tsdown.config.ts`) vs react (`vite.config.ts`) plugins; see [architecture](architecture.md#plugin-flavors).
`./scripts/install.sh --all` installs everything; `--no-build` copies the last build.
Add an alias under `widgets` in `config.json`, place it in `profiles.json`, then reload jimcast-core:

```json
"widgets": { "pomodoro": { "use": "com.jimcast.plugins.pomodoro" } }
```

## 2. Make your own

```bash
./scripts/new-plugin.sh my-timer
$EDITOR plugins/my-timer/src/render.ts
pnpm --filter com.jimcast.plugins.my-timer typecheck
./scripts/install.sh plugins/my-timer
```

Edit loop: `pnpm --filter com.jimcast.plugins.my-timer dev` (rebuilds on save), then `./scripts/install.sh` again to copy.

## 3. Drive it from the terminal

```bash
jimcast panel commands com.jimcast.plugins.my-timer
jimcast panel command com.jimcast.plugins.my-timer inc
```

## Debugging

| Symptom | Check |
|---|---|
| Widget missing | `package.json` `jimcast.widgets[].id` matches the widget id suffix; plugin folder name equals package `name` |
| Rows behave oddly | item id prefix collides with a core prefix (`fm`, `cp`, `em`, `cal-`, `pomodoro`) |
| Never refreshes | `repeat` must be in `package.json` and core needs the patch in `docs/core-changes.md` |
| Click does nothing | action must be `{ run, then }`; check `ctx.exec` output with `exitCode` |
| Works in dev, not installed | SDK not bundled: `noExternal: [/^@jimcast\//]` in `tsdown.config.ts` |
