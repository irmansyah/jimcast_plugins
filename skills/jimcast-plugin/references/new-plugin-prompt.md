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
