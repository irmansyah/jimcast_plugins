# Content types

## skills/jimcast-plugin/references/content-types.md

Top level is a `WidgetContent`. Compose with `group`.

| `type` | shape | good for |
|---|---|---|
| `list` | `{ datas }` | vertical rows, the default |
| `rows` | `{ datas }` | horizontal strip: tab bars, selector bars, stat strips |
| `columns` | `{ datas }` | bordered stat boxes in a row |
| `badges` | `{ datas }` | coloured pills |
| `grid-2`, `grid-3` | `{ datas }` | button cards (Confirm/Cancel, Start/Reset/Skip) |
| `progress` | `{ datas }` | labelled bars |
| `tiles` | `{ datas, columns?=8, gap?=2, labels?=false, caption?=true }` | colour swatches, emoji |
| `group` | `{ sections, direction?, gap? }` | layout |
| `text` | `{ data: WidgetItem }` | one static line |
| `error` | `{ message }` | red message |
| `divider` | `{ data?: string }` | separator, `data` = optional label |
| `image` | `{ data: { src, alt?, height?=240, fit?="contain"\|"cover" } }` | thumbnails (`data:` URL) |
| `website` | `{ data: { url, zoom?, height? } }` | iframe |
| `form` | `{ fields, submitLabel?, action }` | inputs; `action.run(values)` gets `{ [fieldId]: string }` (toggle = `"true"\|"false"`) |
| `terminal` | `{ data: { cmd, args? } }` | embedded terminal (`createTmuxTerminalWidget` helper) |
| `mirror_browser` | `{ data: { browserKind, url } }` | browser tab mirror |
| `panel` | `{ child, label? }` | webview / external component / another widget |

A datas-type may also carry `expandable: [...]` when the widget declares `expandable: true`.
Form field: `{ id, kind: "text"|"textarea"|"select"|"toggle", label?, description?, placeholder?, options?: {label,value}[], default? }`.

## Which item fields each type reads

| type | label1 | label2 | label3 | labelRight | image | other |
|---|---|---|---|---|---|---|
| `list` | title (color1, textSize1) | subtitle, xs (color2, textSize2) | – | right value (colorRight, textSizeRight) | `<img src>`: path / https / data: only | `control` toggle, `style`, `pinned` |
| `rows` | small top label, default fg4 (color1, textSize1) | value, default fg (color2, textSize2) | accessory, fg4 (color3, textSize3) | – | ignored | `style`, `pinned` |
| `grid-N` | card title (color1) | card body (color2) | – | footer line (colorRight) | text, so **emoji** | `style` (no `pinned`) |
| `tiles` | caption / tooltip; in the tile only if `labels:true` | – | – | – | tile content (**emoji**, fixed small font; `textSize` ignored) | `style.background` = swatch |
| `text` | the line (color1, textSize1) | – | – | – | – | – |
| `progress` | left label: small caps, colour fixed (fg4) | – | – | text **and percentage**: `parseFloat(labelRight)` clamped 0–100 | – | `color1` = bar fill (default aqua), `colorRight` = right text |
| `columns` | small caps caption (optional) | value (color2, textSize2) | – | – | – | `style` |
| `badges` | pill text | – | – | – | – | `color1` = text colour over a muted background |

`label4` / `color4` / `textSize4` exist in the protocol; no current renderer reads them.
`style`: `background`, `borderColor`, `borderWidth` (px number or CSS string), `borderRadius`, `padding` (number or CSS string); colours accept presets or CSS. **Only these five keys are applied**; anything else (e.g. `marginBottom`) is silently ignored, and a `list` has no per-row gap control (rows are 2 px apart). Equal-height rows come from always filling `labelRight` (use `\u00A0` when empty) and truncating titles.

## Group sections

`{ id, content, style?, flex?, navigable?, height?, maxHeight?, scrollable? }`

- `id` unique in the group (React key). Item ids may repeat across different sections.
- `height` / `maxHeight` make the section scroll by default; `scrollable: false` clips. Use them only for list-like content whose height you control (a scrolling column). Never on `tiles` (square tiles: height = section width ÷ columns, so a fixed height clips them and adds scrollbars), on `rows` bars (padding makes them taller than their text) or on `text` lines: leave those to size naturally.
- `navigable: false` = display only: the keyboard cursor skips it.
- Row group: `flex` defaults to 1. Column group: natural height.
- `style` on a section styles its box: `{ background, borderRadius: 8, padding: 4 }` gives a card.
- Groups nest.

## Mouse and keyboard on items

- `action` = Enter. Without `clickAction`, every click also runs `action`.
- With `clickAction`: single click → `clickAction` (after 250 ms), double click → `action`; 3+ clicks ignored.
- The cursor index is the item's position in that content's `datas`: keep `datas` in visual order.
- Search filters on `label1 label2 labelRight` (`list`, `grid`, `progress`), `label1 label2` (`rows`, `columns`), `label1` (`badges`, `text`); `tiles` are never filtered. A match on the section title shows everything. When search narrows to one item, siblings are hidden.

## Tiles

Row-major grid of square tiles, `columns` per row. A tile shows `attribute.image` if present, else `label1` when `labels: true`; background from `style.background`. The tile under the cursor is scaled 1.35× with an accent outline; the caption line under the grid shows its `label1` (`caption: true`). Dense grids: `columns: 60, gap: 0` for a spectrum, `12–14` for emoji / schemes. Tile height = width ÷ `columns`: raise `columns` for smaller tiles; `caption: false` removes the caption line (~16 px plus margin) under the grid. Use index-based ids (`${OWNS}:${i}`) when values can repeat.

## Layout recipes

Tab bar + body
```ts
{ type: "group", direction: "column", gap: 6, sections: [
  { id: "bar",  content: { type: "rows", datas: bar } },
  { id: "body", content: { type: "tiles", columns: 12, gap: 2, datas: tiles } },
] }
```
Selector bar above tiles (card-styled)
```ts
{ id: "palette", style: { background: bg1, borderRadius: 8, padding: 4 }, content: { type: "rows", datas: [selector] } }
```
Timer (progress + buttons)
```ts
{ type: "group", direction: "column", gap: 8, sections: [
  { id: "bar", navigable: false,
    content: { type: "progress", datas: [{ id: "extdemo-bar", attribute: { label1: "24s", labelRight: "20%", color1: "blue" } }] } },
  { id: "btn", content: { type: "grid-3", datas: buttons } },
] }
```
Countdown box beside a bar: a `row` group, a `rows` item (`textSize1: 18`, `style: { background, borderColor, borderWidth, borderRadius, padding: "2px 0" }`) at `flex: 1` and a `progress` at `flex: 3`.
Two scrolling columns
```ts
{ type: "group", direction: "row", gap: 8, sections: [
  { id: "left",  height: 150, content: { type: "list", datas: a } },
  { id: "right", height: 150, content: { type: "progress", datas: b } },
] }
```
