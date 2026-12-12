# Standard widget recipes

## skills/jimcast-plugin/references/widget-examples.md

Helpers (definitions in widget-api.md): `act(ctx, cmd, then?)` runs a script; `call(fn, then?)` runs any async function:
```ts
const call = (fn: () => Promise<unknown>, then: "refresh" | "dismiss" = "refresh"): Action =>
  ({ run: async () => { await fn(); }, then });
```

| I want… | Content | Recipe |
|---|---|---|
| a menu of commands | `list` | one item per command, `label1` title, `label2` hint, `action: act(ctx, CMD)` |
| a counter / value on the right | `list` | `labelRight: String(n)`, `colorRight: "blue"` |
| an on/off setting | `list` | `control: { kind: "toggle", checked }`, `action` flips the state file |
| click ≠ Enter | any item | `clickAction` (single click) + `action` (Enter / double click) |
| a row that survives search | `list` / `rows` / `progress` | `pinned: true` |
| tab bar | `rows` | active: `style: { background }` or `borderColor`; `label1` icon/name, `label2` = name of the active tab only; action writes a `tab` file |
| selector bar (name, value, n/m) | `rows` in a styled section | `label1` caption (fg4), `label2` value, `label3` counter; Enter cycles to the next value |
| big buttons | `grid-3` | `attribute.image` = emoji, `label1` title, `label2` hint |
| colour picker | `tiles` | `style.background = hex`, no image, Enter copies + `"dismiss"`, `clickAction` saves |
| emoji picker | `tiles` | `attribute.image = emoji`, `label1` = `"emoji  name"`, action copies + `"dismiss"` |
| progress / timer | `progress` | percentage FIRST in `labelRight` (`"62%"`), time left in `label1`; store a start/end timestamp |
| system meters | `progress` | `label1: "CPU"`, `labelRight: "42%"`, `color1: "green"` |
| toast | any action | `call(() => ctx.showToast("Saved", { style: "success" }), "dismiss")` |
| empty state | `text` | `label1: "Nothing here yet. …"`, `color1: fg4` instead of an empty grid |
| static status line | `text` | footer section: `navigable: false` (no fixed height) |
| two columns | `group` row | two sections, fixed `height`, each scrolls |
| thumbnail | `image` | `data:` URL from `sips … \| base64`, `height` |
| file rows with icons | `list` | `image` = absolute icon path, not an emoji |
| form | `form` | `fields`, `action: { run: async (values) => {…}, then }` |
| sidebar + detail | `group` row | see advanced-patterns.md |
| edit now, apply later | any | staged ops in `ctx.storage` (advanced-patterns.md) |

## Tabs with a state file

```ts
export const SET_TAB = (id: string) => `printf %s ${shq(id)} > "${pluginDataFile("tab")}"`;
const wanted = st.tab || (st.recent.length ? "recent" : FIRST_TAB);         // sensible default
const active = tabs.find(t => t.id === wanted) ?? tabs[1];                  // fall back if the stored id is gone
const bar = tabs.map(t => ({ id: `${OWNS}-tab:${t.id}`, pinned: true,
  attribute: { label1: t.icon, label2: t.id === active.id ? t.name : undefined, textSize1: 16 },
  style: t.id === active.id ? { background: bg3, borderRadius: 6 } : undefined,
  action: act(ctx, SET_TAB(t.id)) }));
// sections: { id: "tabs", navigable: true, style: card, content: { type: "rows", datas: bar } }, { id: "body", navigable: true, content: body }
```

## Picker with save + copy (tiles)

```ts
const items = colors.map(({ name, hex }, i) => ({
  id: `${OWNS}:${i}`,                                   // index ids: duplicates cannot collide
  pinned: true,
  attribute: { label1: name ? `${name}  ${hex}` : hex },   // shown as the caption under the grid
  style: { background: hex },
  action: act(ctx, COPY(hex), "dismiss"),               // Enter / double click
  clickAction: act(ctx, SAVE(hex)),                     // single click
}));
```
Mode switch (copy / save / remove) = a file read in `render`; the same tile gets a different `action` per mode, and a "Enter: Copy" selector row cycles the mode. If a save target does not exist yet, the save script creates one first (`ensure` script, then `add` script).

## Data-driven catalog

```ts
const category = (id: string, name: string, icon: string, spec: string) => ({ id, name, icon,
  emojis: spec.split(",").map(e => e.trim()).filter(Boolean).map(e => { const [n, emoji] = e.split(/\s+/); return { name: n.replace(/_/g, " "), emoji }; }) });
category("food", "Food", "🍔", `apple 🍎, banana 🍌, ice_cream 🍦`);       // one line per theme / palette
```
Same shape for colour schemes (`name #hex, …`). Generated data (HSL spectrum) is just a function returning `{ hex }[]`.

## Recent list

```sh
printf '%s\n' "$new" | cat - "$f" 2>/dev/null | awk '!s[$0]++' | head -24 > "$f.tmp"; mv "$f.tmp" "$f"
```
Read it back as `recent=<value>` lines.

## Timer from a timestamp

```ts
const elapsed = s.startedAt ? s.now - s.startedAt : 0;
const pct = Math.min(100, Math.round((elapsed / TOTAL) * 100));
{ id: "extdemo-bar", attribute: { label1: `${Math.max(0, TOTAL - elapsed)}s`, labelRight: `${pct}%`, color1: pct >= 100 ? "green" : "blue" } }
```
Needs `repeat: { enable: true, seconds: 1 }`. Blink = alternate a colour on `Math.floor(Date.now()/1000) % 2`.

## Solid vs tinted button

```ts
style: { background: primary ? accent : alpha(accent, "medium"), borderRadius: 6 },
attribute: { label1: label, color1: primary ? bg : accent }
```
The next sensible action is the solid one.

## Footer with live key hints

```ts
const labels = await ctx.keyLabels(pluginId());          // async; {} if unknown
const hint = `${labels["prev-tab"] || "shift+h"} / ${labels["next-tab"] || "shift+l"}  switch tab`;
```
