// [plugin] widget-gallery/src/shell.ts
// Shell scripts + state. State lives in the plugin data dir via pluginDataFile(); the SDK
// creates the directory, the plugin never builds the path.

import { pluginDataFile, type ExecutionContext } from "@jimcast/sdk";

/** Single-quote a string for the shell. Use it for EVERY interpolated value. */
export const shq = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

export const TABS = [
  { id: "list", label: "List" },
  { id: "tiles", label: "Tiles" },
  { id: "timer", label: "Timer" },
  { id: "layout", label: "Layout" },
] as const;
export type TabId = (typeof TABS)[number]["id"];
export const isTab = (s: string): s is TabId => TABS.some((t) => t.id === s);

export const TIMER_SECONDS = 30;

/** "#RRGGBB" / "rrggbb" -> "#rrggbb", else null. */
const HEX = /^#?([0-9a-f]{6})$/i;
export const normHex = (s: string): string | null => {
  const m = HEX.exec(s.trim());
  return m ? `#${m[1].toLowerCase()}` : null;
};

// Absolute, quoted at use. Files: tab, count, flag (0/1), started (epoch), saved (one #hex per line).
const TAB = `"${pluginDataFile("tab")}"`;
const COUNT = `"${pluginDataFile("count")}"`;
const FLAG = `"${pluginDataFile("flag")}"`;
const STARTED = `"${pluginDataFile("started")}"`;
const SAVED = `"${pluginDataFile("saved")}"`;
const SAVED_MAX = 16;

// ── state read: ONE exec per render, key=value lines ────────────────────────
// Missing files print an empty value; the parser falls back to defaults.
const READ_STATE = `
echo "tab=$(cat ${TAB} 2>/dev/null)"
echo "count=$(cat ${COUNT} 2>/dev/null)"
echo "flag=$(cat ${FLAG} 2>/dev/null)"
echo "started=$(cat ${STARTED} 2>/dev/null)"
echo "now=$(date +%s)"
if [ -f ${SAVED} ]; then sed 's/^/saved=/' ${SAVED}; fi
`;

export interface State {
  tab: TabId;
  count: number;
  flag: boolean;
  startedAt: number; // epoch seconds, 0 = not started
  now: number;
  saved: string[];   // #rrggbb, newest last
}

export async function readState(ctx: ExecutionContext): Promise<State> {
  const res = await ctx.exec(READ_STATE);
  const st: State = { tab: "list", count: 0, flag: false, startedAt: 0, now: Math.floor(Date.now() / 1000), saved: [] };
  for (const line of res.stdout.trim().split("\n")) {
    const i = line.indexOf("=");
    if (i < 0) continue;
    const k = line.slice(0, i), v = line.slice(i + 1).trim();
    if (k === "tab" && isTab(v)) st.tab = v;
    else if (k === "count") st.count = Number(v) || 0;
    else if (k === "flag") st.flag = v === "1";
    else if (k === "started") st.startedAt = Number(v) || 0;
    else if (k === "now") st.now = Number(v) || st.now;
    else if (k === "saved") { const h = normHex(v); if (h) st.saved.push(h); }
  }
  return st;
}

// ── actions (scripts) ───────────────────────────────────────────────────────
export const SET_TAB = (id: TabId) => `printf %s ${shq(id)} > ${TAB}`;
export const INC = () => `c=$(cat ${COUNT} 2>/dev/null || echo 0); echo $((c + 1)) > ${COUNT}`;
export const TOGGLE = () =>
  `if [ "$(cat ${FLAG} 2>/dev/null)" = 1 ]; then echo 0 > ${FLAG}; else echo 1 > ${FLAG}; fi`;
export const START_TIMER = () => `date +%s > ${STARTED}`;
export const RESET_TIMER = () => `: > ${STARTED}`;
export const RESET_ALL = () => `echo 0 > ${COUNT}; echo 0 > ${FLAG}; : > ${STARTED}; : > ${SAVED}`;

/** Add once (idempotent), keep the newest SAVED_MAX. */
export const SAVE_COLOR = (hex: string) => `
f=${SAVED}; touch "$f"
grep -Fxq -- ${shq(hex)} "$f" || printf '%s\\n' ${shq(hex)} >> "$f"
tail -n ${SAVED_MAX} "$f" > "$f.tmp"; mv "$f.tmp" "$f"
`;

/** Copy to the macOS clipboard. */
export const COPY = (text: string) => `printf %s ${shq(text)} | pbcopy`;
