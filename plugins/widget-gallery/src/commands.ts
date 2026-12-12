// [plugin] widget-gallery/src/commands.ts
// CLI: `jimcast widget command com.jimcast.plugins.widget-gallery <status|tab|inc|start|save|reset>`
// Keys: active while the widget is the OPEN expandable (core limitation).
// Everything that changes state goes through ctx.dispatch, so the widget re-renders as if clicked.

import type { WidgetCliCommand, WidgetCliContext, WidgetKeyAction, WidgetKeyContext } from "@jimcast/sdk";
import { INC, RESET_ALL, SAVE_COLOR, SET_TAB, START_TIMER, TABS, TIMER_SECONDS, isTab, normHex, readState } from "./shell.js";
import { OWNS, cliItem } from "./render.js";

export { OWNS };

const positional = (ctx: WidgetCliContext) => ctx.args.filter((a) => !a.startsWith("--"));

export const CLI_COMMANDS: WidgetCliCommand[] = [
  {
    id: "status", title: "Show state", description: "--json for machine-readable output",
    async run(ctx) {
      const s = await readState(ctx);
      const left = s.startedAt ? Math.max(0, TIMER_SECONDS - (s.now - s.startedAt)) : null;
      const out = { tab: s.tab, count: s.count, toggle: s.flag, timerSecondsLeft: left, saved: s.saved };
      return ctx.args.includes("--json")
        ? out
        : `tab=${out.tab} count=${out.count} toggle=${out.toggle} timer=${left ?? "idle"} saved=${s.saved.length}`;
    },
  },
  {
    id: "tab", args: ["name"], title: "Switch tab",
    async run(ctx) {
      const name = positional(ctx)[0] ?? "";
      if (!isTab(name)) throw new Error(`Unknown tab "${name}". Use: ${TABS.map((t) => t.id).join(", ")}`);
      await ctx.dispatch(cliItem(ctx, "tab", SET_TAB(name)));
      return `Tab: ${name}`;
    },
  },
  {
    id: "inc", title: "Add 1 to the counter",
    async run(ctx) {
      await ctx.dispatch(cliItem(ctx, "inc", INC()));
      return `Count: ${(await readState(ctx)).count}`;
    },
  },
  {
    id: "start", title: "Start the demo timer",
    async run(ctx) {
      await ctx.dispatch(cliItem(ctx, "start", START_TIMER()));
      return `Timer started (${TIMER_SECONDS}s)`;
    },
  },
  {
    id: "save", args: ["#rrggbb..."], title: "Save colors on the Tiles tab",
    async run(ctx) {
      const hexes = positional(ctx).map((a) => {
        const h = normHex(a);
        if (!h) throw new Error(`not a #rrggbb color: ${a}`);          // validate everything before changing anything
        return h;
      });
      if (!hexes.length) throw new Error("pass at least one #rrggbb color");
      for (const hex of hexes) await ctx.dispatch(cliItem(ctx, "save", SAVE_COLOR(hex)));
      return `Saved ${hexes.join(" ")}`;
    },
  },
  {
    id: "reset", title: "Reset counter, toggle, timer and saved colors (destructive: needs --yes)",
    async run(ctx) {
      if (!ctx.args.includes("--yes")) throw new Error("This resets all data. Re-run with --yes.");
      await ctx.dispatch(cliItem(ctx, "reset", RESET_ALL()));
      return "Reset";
    },
  },
];

// ── keys ────────────────────────────────────────────────────────────────────
async function cycle(ctx: WidgetKeyContext, step: 1 | -1): Promise<void> {
  const s = await readState(ctx);
  const i = TABS.findIndex((t) => t.id === s.tab);
  const next = TABS[(i + step + TABS.length) % TABS.length];
  await ctx.dispatch(cliItem(ctx, "cycle", SET_TAB(next.id)), { focus: { id: `${OWNS}-tab:${next.id}` } });
}

export const KEY_ACTIONS: WidgetKeyAction[] = [
  { id: "next-tab", title: "Next tab", default: "shift+l", run: (ctx) => cycle(ctx, 1) },
  { id: "prev-tab", title: "Previous tab", default: "shift+h", run: (ctx) => cycle(ctx, -1) },
];
