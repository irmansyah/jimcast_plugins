# showcase

A complete plugin that exercises every common panel pattern. Copy the folder to start a new plugin.

| File | Role |
|---|---|
| `src/shell.ts` | `shq`, `normHex`, shell scripts, key=value state read (one exec per render), `TABS` |
| `src/render.ts` | view: tab bar (`rows`), pages `list` / `tiles` / `timer` (`progress` + `grid-3`) / `layout` (`group` row), footer `text`; helpers `act`, `call`, `cliItem`, `OWNS` |
| `src/commands.ts` | CLI (`status --json`, `tab`, `inc`, `start`, `save`, `reset --yes`) and keys (`shift+h` / `shift+l`) |
| `src/index.ts` | `createWidget` + `definePlugin` + `bootstrapPlugin` |

Patterns shown: tabs from a state file; counter; toggle `control`; click ≠ Enter (`clickAction`); `pinned`; swatch tiles (click saves idempotently, Enter copies and dismisses); saved list with an empty state; emoji tiles; timer from a timestamp with `repeat`; two scrolling columns; footer key hints from `keyLabels`; CLI validation, `--json`, `--yes`; keys with focus.

## Install

```bash
jimcast plugin install . --dev            # side-by-side dev copy; drop --dev for the real one
```

Add the alias to `~/.jimcast/config.json`, place it in a section of `profiles.json`, then fully quit and relaunch jimcast-core:

```json
"widgets": { "showcase": { "use": "com.example.showcase" } }
```

`repeat` (timer tab) needs core's repeat support; without it the panel updates on actions only.

## CLI

```bash
jimcast panel commands com.example.showcase
jimcast panel command com.example.showcase status --json
jimcast panel command com.example.showcase tab tiles
jimcast panel command com.example.showcase save '#ff8800' '#00aaff'
jimcast panel command com.example.showcase reset --yes
```

## Keys

`shift+l` / `shift+h` switch tab (active while the panel is the open expandable). Remap in `~/.jimcast/keybindings.json`:
`"widgets": { "com.example.showcase": { "next-tab": "l" } }`.

## Make your own

1. Rename `name` in `package.json` (`com.example.<yours>`), the `extsc` prefix and the folder.
2. Replace `TABS`, the state files and the pages. Keep `shq`, the one-exec key=value read, `pluginDataFile`, unique `ext…` ids and async action closures.
3. Walk `references/checklist.md`.
