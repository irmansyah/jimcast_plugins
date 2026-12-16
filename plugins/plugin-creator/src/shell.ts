import { pluginDataFile, type ExecutionContext } from "@jimcast/sdk";

export type Exec = Pick<ExecutionContext, "exec">;
export const shq = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
export const shPath = (p: string) =>
  p.startsWith("~/") ? `"$HOME"${shq(p.slice(1))}` : shq(p); // data-path-ok
export const validName = (n: string) => /^[a-z][a-z0-9-]*$/.test(n);

export const CONFIG = pluginDataFile("config/config.json");
const NAME = shq(pluginDataFile("name"));
const STATE = shq(pluginDataFile("install.state"));
export const LOG = pluginDataFile("install.log");

export interface Config { workspace: string; agent_command: string; jimcast_bin: string }
const DEFAULTS: Config = { workspace: "~/jimcast-workspace", agent_command: "claude", jimcast_bin: "" };

// Where the CLI may live when it is not on PATH (first hit wins).
const CANDIDATES = [
  "/Applications/Jimcast.app/Contents/MacOS/jimcast",
  '"$HOME/.cargo/bin/jimcast"',
  "/opt/homebrew/bin/jimcast",
  "/usr/local/bin/jimcast",
];

async function run(ctx: Exec, cmd: string): Promise<string> {
  const res = await ctx.exec(cmd);
  if (res.exitCode !== 0 || res.timedOut)
    throw new Error((res.stderr || res.stdout).trim().slice(-200) || "command failed");
  return res.stdout.trim();
}

export async function loadConfig(ctx: Exec): Promise<Config> {
  const raw = (await ctx.exec(`cat ${shq(CONFIG)} 2>/dev/null`)).stdout.trim();
  if (!raw)
    await ctx.exec(
      `mkdir -p "$(dirname ${shq(CONFIG)})"; printf '%s\\n' ${shq(JSON.stringify(DEFAULTS, null, 2))} > ${shq(CONFIG)}`,
    );
  try { return { ...DEFAULTS, ...JSON.parse(raw || "{}") }; } catch { return DEFAULTS; }
}

/** Shell lines that set $jc (the CLI) and $ws (the workspace). */
const setup = (cfg: Config) =>
  `ws=${shPath(cfg.workspace)}\n` +
  (cfg.jimcast_bin
    ? `jc=${shPath(cfg.jimcast_bin)}`
    : `jc=$(command -v jimcast || true)\n` +
      `for c in ${CANDIDATES.join(" ")}; do [ -x "$jc" ] || { [ -x "$c" ] && jc=$c; }; done`);

/** The plugin folder as one shell word: "$HOME"'/jimcast-workspace''/name'. */
export const dirOf = (cfg: Config, name: string) => shPath(cfg.workspace) + shq("/" + name);

export async function readState(ctx: Exec, cfg: Config) {
  const out = (await ctx.exec(`${setup(cfg)}
n=$(cat ${NAME} 2>/dev/null)
echo "$n"
[ -x "$jc" ] && echo 1 || echo 0
[ -n "$n" ] && [ -f "$ws/$n/package.json" ] && echo 1 || echo 0
cat ${STATE} 2>/dev/null`)).stdout.split("\n");
  return { name: out[0] ?? "", jcOk: out[1] === "1", exists: out[2] === "1", install: out[3] ?? "" };
}

export const setName = (ctx: Exec, name: string) => run(ctx, `printf %s ${shq(name)} > ${NAME}`);
export const paste = (ctx: Exec) => run(ctx, `pbpaste | head -1 | tr -d ' \\t\\r'`);

export const create = (ctx: Exec, cfg: Config, name: string) =>
  run(ctx, `${setup(cfg)}\nmkdir -p "$ws" && "$jc" plugin new ${shq(name)} --dir "$ws"`);

// Runs in the background: an install can exceed the 30 s RPC limit.
// State file: "<running|done|failed> <name> <dev|copy>".
// JCP_* names: a login shell's rc files must not clobber them (a plain `d` did).
export const install = (ctx: Exec, cfg: Config, name: string, dev = false) => {
  const mode = dev ? "dev" : "copy";
  const inner = `"$JCP_BIN" plugin install "$JCP_DIR"${dev ? " --dev" : ""}`;
  return run(ctx, `${setup(cfg)}
JCP_BIN=$jc
JCP_DIR=${dirOf(cfg, name)}
export JCP_BIN JCP_DIR
mkdir -p "$(dirname ${shq(LOG)})"
printf '%s %s %s' running ${shq(name)} ${mode} > ${STATE}
( if zsh -lic ${shq(inner)} > ${shq(LOG)} 2>&1
  then s=done; else s=failed; fi
  printf '%s %s %s' "$s" ${shq(name)} ${mode} > ${STATE} ) >/dev/null 2>&1 </dev/null &`);
};
export const installDev = (ctx: Exec, cfg: Config, name: string) => install(ctx, cfg, name, true);

export const check = (ctx: Exec, cfg: Config, name: string) =>
  run(ctx, `${setup(cfg)}\n"$jc" plugin check ${dirOf(cfg, name)}`);

const task =
  "Change this Jimcast plugin. Ask me what it should do first, " +
  "then update every file needed in full. Keep the plugin id.";

export const copyDocs = (ctx: Exec, cfg: Config, name: string) =>
  run(ctx, `${setup(cfg)}\n"$jc" plugin prompt ${dirOf(cfg, name)} --copy --task ${shq(task)}`);

export const agent = (ctx: Exec, cfg: Config, name: string) => {
  const line = `cd ${dirOf(cfg, name)} && ${cfg.agent_command} ${shq(task)}`;
  return run(ctx, `osascript -e 'on run argv' -e 'tell application "Terminal" to do script (item 1 of argv)' ` +
    `-e 'tell application "Terminal" to activate' -e 'end run' ${shq(line)}`);
};
