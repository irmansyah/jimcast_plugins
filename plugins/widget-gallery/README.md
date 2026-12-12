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
