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
