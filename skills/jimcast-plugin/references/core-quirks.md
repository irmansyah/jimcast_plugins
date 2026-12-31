# Core quirks (things that surprise you)

## skills/jimcast-plugin/references/core-quirks.md

## Loading and routing

1. **`repeat` has two sources, manifest first.** `package.json` `jimcast.widgets[].repeat` wins (even `enable:false`); otherwise core uses the `repeat` from `createWidget`, learned from the first render. Both need core's repeat patches (`docs/core-changes.md`); without them a panel renders once and updates on actions only.
2. **`jimcast.widgets[]`** gives `show_in`, `searchable`, `repeat`. Each entry's `id` is REQUIRED (the suffix after `<plugin id>.`): a missing `id` makes the manifest fail to parse. The main panel is never listed. Undeclared panels render only where `profiles.json` places them, in default mode.
3. **Id prefixes are global.** Core routes keys, CLI and live-select by item-id prefix. Core's built-ins own short prefixes; reuse one and core handles your rows. Use `ext…`.
4. **Spec ids default to the FULL panel id** (`cli.id ?? widgetId`; the plugin id for the main panel), not the last segment. Duplicate spec ids / command ids are logged to stderr. `owns` is required and must be specific.
5. **Core copies only `dist/` and `package.json`.** No `node_modules` at runtime: bundle the SDK.
6. **Panel id routing**: `render_widget` takes the first dot-separated segment as the plugin name.
7. **Actions** from plugins are serialized as function ids; they work only for items core knows how to dispatch back. `then: "expand"` is for static `cmd` actions and `expandable` panels.
8. **Search**: `section.querySearchActive` controls whether the panel takes part (set `false` for pane-style UIs whose rows must always show); `searchable:false` in the manifest hides expensive panels from search-only results.
9. **Stateless by design**: nothing persists in the plugin process between renders that you can rely on.
10. **Fonts and radius**: core's `theme.font.*`, `radius.*`, `alpha()` are not in the SDK: use local constants/helpers (`alpha` = append a 2-digit hex alpha to `#rrggbb`).
11. **Specs are registered once per plugin process** (`listWidgetSpecs`). New CLI commands / key actions / nav handlers need a full quit and relaunch of core, not a reload. Plugin processes outlive reloads.
12. **`showIn` and `repeat` are sent with every render** along with `title`, `titleShow`, `navigationActive`, `querySearchActive`, `padding`.
13. **`renderQuery` panels** receive the search text and may return `null`, which hides the panel.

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
32. **`ctx.keyLabels()` is async** and resolves `{}` for an unknown spec id, `""` for unbound actions. **Panel keys are active only while the panel is the open expandable.**
33. **`ctx.storage` is async** (strings only; 100 KB per value; 10 MB per plugin). Shell scripts cannot read it: state a script or background job needs stays in `pluginDataFile()` files.
34. **The plugin is a Node process.** It can read/write host-owned files with `node:fs/promises` and `process.env.JIMCAST_HOME` (set by core; fallback `~/.jimcast`) without extra capabilities. That is not plugin data: mark such lines `data-path-ok`.
35. **`ctx.runCoreCommand(argv)`** rejects unless the command is in `jimcast.core_commands` (dotted words, `*` wildcard). Wrap in try/catch and report with `ctx.showToast`.
36. **`nav` handlers must not `ctx.dispatch`**; core re-renders after them. `left`/`right` need `tree`.
37. **`definePlugin` takes `{ description, widgets, search?, corpus? }`**: no `name`.
38. **Capabilities**: `shell`, `widget-cli`, `widget-keys`, `island` (and `fs:read`, `network`, `notify`); unknown strings are ignored, so a typo fails silently.
39. **`WidgetItem.style` honours only `background`, `borderColor`, `borderWidth`, `borderRadius`, `padding`.** Extra keys type-check when passed through a variable but are ignored at render time.
40. **The CLI target is the plugin id or a catalog alias**; legacy per-plugin `x<name>` CLI ids no longer exist. Do not copy them from old code or comments.
41. **Config seeding never overwrites.** The installer copies `jimcast.config` files into `<home>/plugin-data/<package name>/<config dir>/` only when absent; user edits survive reinstalls and new defaults do not propagate.
42. **Home and `--dev`.** `--home` (or `JIMCAST_HOME`) picks the Jimcast home. `jimcast plugin install . --dev` is unrelated to that: it installs a side-by-side `<id>-dev` copy into the same home, with its own plugin data. the SDK data and config helpers follow the home of the running app, so a test home never touches real plugin data. Never read or write `~/.jimcast` yourself.
43. **Installed folder = package `name`**, and `jimcast.config` / `jimcast.app_config` must be plain names (no slashes, no `..`) of things that exist in the plugin folder, or the install aborts.
44. **A fixed section height clips or scrolls content that is taller than it.** Tiles are square, so their height depends on window width; `rows` bars and text lines add padding. Fix heights only on content you intend to scroll.
