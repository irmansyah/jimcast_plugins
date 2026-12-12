// [plugin] widget-gallery/src/render.ts
// The view. Reads state once, returns a WidgetContent tree. Buttons carry closures.

import { pluginId, type ExecutionContext, type WidgetContent, type WidgetGroupSection, type WidgetItem } from "@jimcast/sdk";
import {
  COPY, INC, RESET_TIMER, SAVE_COLOR, SET_TAB, START_TIMER, TABS, TIMER_SECONDS, TOGGLE, readState, type State,
} from "./shell.js";

// Every item id starts with OWNS: it is the `owns` of the CLI and keys specs.
// It must NOT collide with a core prefix (fm, cp, em, cal-, pomodoro).
export const OWNS = "extgal";

type Item = WidgetItem;
type Action = NonNullable<WidgetItem["action"]>;

/** Run a shell script, then ask core to re-render (or "dismiss" the bar). */
export const act = (ctx: ExecutionContext, cmd: string, then: "refresh" | "dismiss" = "refresh"): Action => ({
  run: async () => { await ctx.exec(cmd); },
  then,
});

/** Run any async function (ctx.showToast, ...). `run` must return Promise<void>. */
export const call = (fn: () => Promise<unknown>, then: "refresh" | "dismiss" = "refresh"): Action => ({
  run: async () => { await fn(); },
  then,
});

/** A synthetic item, for ctx.dispatch (CLI and keys). */
export const cliItem = (ctx: ExecutionContext, id: string, cmd: string): Item => ({
  id: `${OWNS}-cli:${id}`,
  action: act(ctx, cmd),
});

function palette(ctx: ExecutionContext) {
  const raw = ctx.host.theme.colors as unknown as Record<string, string | undefined>;
  const g = (k: string, fb: string) => raw[k] ?? fb;
  return { fg: g("fg", "#ebdbb2"), fg4: g("fg4", "#a89984"), bg1: g("bg1", "#3c3836"), bg3: g("bg3", "#665c54") };
}

const text = (id: string, label: string, color: string): WidgetContent =>
  ({ type: "text", data: { id: `${OWNS}-${id}`, attribute: { label1: label, color1: color } } });

// ── tab bar: `rows` is a horizontal strip ──────────────────────────────────
function tabBar(ctx: ExecutionContext, s: State, c: ReturnType<typeof palette>): WidgetContent {
  return {
    type: "rows",
    datas: TABS.map((t): Item => {
      const active = t.id === s.tab;
      return {
        id: `${OWNS}-tab:${t.id}`,
        pinned: true,
        attribute: { label1: t.label, color1: active ? c.fg : c.fg4 },
        style: active ? { background: c.bg3, borderRadius: 6 } : undefined,
        action: act(ctx, SET_TAB(t.id)),
      };
    }),
  };
}

// ── page: list (counter, toggle, click vs Enter, pinned) ───────────────────
function listPage(ctx: ExecutionContext, s: State): WidgetContent {
  return {
    type: "list",
    datas: [
      {
        id: `${OWNS}-list:count`,
        attribute: { label1: "Counter", label2: "Enter adds 1 (state file)", labelRight: String(s.count), colorRight: "blue" },
        action: act(ctx, INC()),
      },
      {
        id: `${OWNS}-list:toggle`,
        attribute: { label1: "Toggle", label2: "control.kind = toggle" },
        control: { kind: "toggle", checked: s.flag },
        action: act(ctx, TOGGLE()),
      },
      {
        id: `${OWNS}-list:click`,
        attribute: { label1: "Click ≠ Enter", label2: "click copies, Enter / double-click shows a toast" },
        clickAction: act(ctx, COPY("hello from widget-gallery"), "dismiss"),
        action: call(() => ctx.showToast("Enter pressed", { style: "success" }), "dismiss"),
      },
      {
        id: `${OWNS}-list:pinned`,
        pinned: true,
        attribute: { label1: "Pinned row", label2: "stays visible while searching", color1: "yellow" },
      },
    ],
  };
}

// ── page: tiles (swatches: click saves, Enter copies; saved list; emoji) ───
const SWATCHES: [string, string][] = [
  ["blue", "#7aa2f7"], ["yellow", "#e0af68"], ["brightGreen", "#9ece6a"], ["brightRed", "#f7768e"],
  ["fg", "#c0caf5"], ["fg2", "#a9b1d6"], ["fg4", "#565f89"], ["bg3", "#414868"],
];
const EMOJI: [string, string][] = [
  ["rocket", "🚀"], ["fire", "🔥"], ["check", "✅"], ["bolt", "⚡"],
  ["target", "🎯"], ["flask", "🧪"], ["package", "📦"], ["smile", "😀"],
];

function tilesPage(ctx: ExecutionContext, s: State, fg4: string): WidgetContent {
  const colors = ctx.host.theme.colors as unknown as Record<string, string | undefined>;
  const swatches: Item[] = SWATCHES.map(([name, fallback]) => {
    const hex = colors[name] ?? fallback;                       // theme colour, with fallback
    return {
      id: `${OWNS}-sw:${name}`,
      pinned: true,
      attribute: { label1: `${name}  ${hex}` },                 // caption under the grid
      style: { background: hex },                               // swatch = background, no image
      action: act(ctx, COPY(hex), "dismiss"),                   // Enter / double click
      clickAction: act(ctx, SAVE_COLOR(hex)),                   // single click
    };
  });
  const saved: Item[] = s.saved.map((hex, i) => ({
    id: `${OWNS}-saved:${i}`,                                   // index ids: duplicates cannot collide
    pinned: true,
    attribute: { label1: hex },
    style: { background: hex },
    action: act(ctx, COPY(hex), "dismiss"),
  }));
  const emoji: Item[] = EMOJI.map(([name, e]) => ({
    id: `${OWNS}-em:${name}`,
    pinned: true,
    attribute: { label1: `${e}  ${name}`, image: e },           // tiles / grid: emoji is fine in `image`
    action: act(ctx, COPY(e), "dismiss"),
  }));
  const savedBody: WidgetContent = saved.length
    ? { type: "tiles", columns: 12, gap: 2, caption: false, datas: saved }
    : text("saved-empty", "Click a swatch to save it here.", fg4);
  return {
    type: "group", direction: "column", gap: 6,
    sections: [
      { id: "swatches", navigable: true, content: { type: "tiles", columns: 12, gap: 2, datas: swatches } },
      { id: "saved", navigable: true, content: savedBody },
      { id: "emoji", navigable: true, content: { type: "tiles", columns: 12, gap: 2, caption: false, datas: emoji } },
    ],
  };
}

// ── page: timer (progress from a timestamp + grid-3 buttons) ───────────────
function timerPage(ctx: ExecutionContext, s: State): WidgetContent {
  const started = s.startedAt > 0;
  const elapsed = started ? s.now - s.startedAt : 0;
  const pct = started ? Math.min(100, Math.round((elapsed / TIMER_SECONDS) * 100)) : 0;
  const left = Math.max(0, TIMER_SECONDS - elapsed);
  const label = !started ? "idle" : pct >= 100 ? "done" : `${left}s`;
  return {
    type: "group", direction: "column", gap: 8,
    sections: [
      {
        id: "bar", navigable: false,
        content: {
          type: "progress",
          datas: [{
            id: `${OWNS}-bar`,
            // The bar width is parseFloat(labelRight): the percent must come first.
            attribute: { label1: label, labelRight: `${pct}%`, color1: pct >= 100 ? "green" : "blue" },
          }],
        },
      },
      {
        id: "buttons",
        content: {
          type: "grid-3",
          datas: [
            { id: `${OWNS}-btn:start`, attribute: { image: "🚀", label1: "Start", label2: `${TIMER_SECONDS}s timer` }, action: act(ctx, START_TIMER()) },
            { id: `${OWNS}-btn:reset`, attribute: { image: "↺", label1: "Reset", label2: "clear timer" }, action: act(ctx, RESET_TIMER()) },
            { id: `${OWNS}-btn:toast`, attribute: { image: "🔔", label1: "Toast", label2: "ctx.showToast" }, action: call(() => ctx.showToast("Hello", { message: "from widget-gallery" }), "dismiss") },
          ],
        },
      },
    ],
  };
}

// ── page: layout (two scrolling columns) ───────────────────────────────────
function layoutPage(): WidgetContent {
  const left: Item[] = Array.from({ length: 12 }, (_, i) => ({
    id: `${OWNS}-lay:${i}`,
    attribute: { label1: `Row ${i + 1}`, label2: "scrolls inside its section", labelRight: String(i + 1) },
  }));
  const right: Item[] = [
    { id: `${OWNS}-m:cpu`, attribute: { label1: "CPU", labelRight: "42%", color1: "green" } },
    { id: `${OWNS}-m:mem`, attribute: { label1: "MEM", labelRight: "68%", color1: "yellow" } },
    { id: `${OWNS}-m:dsk`, attribute: { label1: "DSK", labelRight: "91%", color1: "red" } },
  ];
  return {
    type: "group", direction: "row", gap: 8,
    sections: [
      { id: "left", height: 150, content: { type: "list", datas: left } },
      { id: "right", height: 150, content: { type: "progress", datas: right } },
    ],
  };
}

// ── entry ───────────────────────────────────────────────────────────────────
export async function renderGallery(ctx: ExecutionContext): Promise<WidgetContent> {
  const c = palette(ctx);
  const [s, labels] = await Promise.all([readState(ctx), ctx.keyLabels(pluginId())]);
  const body =
    s.tab === "tiles" ? tilesPage(ctx, s, c.fg4)
    : s.tab === "timer" ? timerPage(ctx, s)
    : s.tab === "layout" ? layoutPage()
    : listPage(ctx, s);

  // keyLabels is async; {} if the spec id is unknown, "" if unbound: always fall back.
  const hint = `${labels["prev-tab"] || "shift+h"} / ${labels["next-tab"] || "shift+l"}  switch tab`;

  const bar = { background: c.bg1, borderRadius: 8, padding: 4 };
  const sections: WidgetGroupSection[] = [
    { id: "tabs", navigable: true, style: bar, content: tabBar(ctx, s, c) },
    { id: "body", navigable: true, content: body },
    { id: "hint", navigable: false, content: text("hint", hint, c.fg4) },
  ];
  return { type: "group", direction: "column", gap: 6, sections };
}
