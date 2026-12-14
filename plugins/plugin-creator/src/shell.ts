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
const DOCS = shq(pluginDataFile("docs.md"));

export interface Config { repo: string; agent_command: string }
const DEFAULTS: Config = { repo: "~/jimcast_plugins", agent_command: "claude" };

async function run(ctx: Exec, cmd: string): Promise<string> {
  const res = await ctx.exec(cmd);
  if (res.exitCode !== 0 || res.timedOut)
    throw new Error((res.stderr || res.stdout).trim().slice(-200) || "command failed");
  return res.stdout.trim();
}

export async function loadConfig(ctx: Exec): Promise<Config> {
  const raw = (await ctx.exec(`cat ${shq(CONFIG)} 2>/dev/null`)).stdout.trim();
  if (!raw) await ctx.exec(`printf '%s\\n' ${shq(JSON.stringify(DEFAULTS))} > ${shq(CONFIG)}`);
  try { return { ...DEFAULTS, ...JSON.parse(raw || "{}") }; } catch { return DEFAULTS; }
}

export async function readState(ctx: Exec, cfg: Config) {
  const out = (await ctx.exec(`
r=${shPath(cfg.repo)}
n=$(cat ${NAME} 2>/dev/null)
echo "$n"
[ -f "$r/scripts/new-plugin.sh" ] && echo 1 || echo 0
[ -n "$n" ] && [ -d "$r/plugins/$n" ] && echo 1 || echo 0
cat ${STATE} 2>/dev/null`)).stdout.split("\n");
  return { name: out[0] ?? "", repoOk: out[1] === "1", exists: out[2] === "1", install: out[3] ?? "" };
}

export const setName = (ctx: Exec, name: string) => run(ctx, `printf %s ${shq(name)} > ${NAME}`);
export const paste = (ctx: Exec) => run(ctx, `pbpaste | head -1 | tr -d ' \\t\\r'`);

export const create = (ctx: Exec, cfg: Config, name: string) =>
  run(ctx, `cd ${shPath(cfg.repo)} && bash scripts/new-plugin.sh ${shq(name)}`);

// Runs in the background: an install can exceed the 30 s RPC limit.
export const install = (ctx: Exec, cfg: Config, name: string) =>
  run(ctx, `cd ${shPath(cfg.repo)} || exit 1
printf %s ${shq(`running ${name}`)} > ${STATE}
( if zsh -lic ${shq(`pnpm install && ./scripts/install.sh ${name}`)} > ${shq(LOG)} 2>&1
  then s=done; else s=failed; fi
  printf '%s %s' "$s" ${shq(name)} > ${STATE} ) >/dev/null 2>&1 </dev/null &`);

const task = (name: string) =>
  `Change the Jimcast plugin in plugins/${name}. Ask me what it should do first, ` +
  `then update every file needed in full. Keep the plugin id and the link: dependencies.`;

export const copyDocs = (ctx: Exec, cfg: Config, name: string) =>
  run(ctx, `cd ${shPath(cfg.repo)} && sh scripts/build-llm-bundle.sh ${DOCS} >/dev/null &&
printf '\\n\\n%s\\n' ${shq(task(name))} >> ${DOCS} && pbcopy < ${DOCS}`);

export const agent = (ctx: Exec, cfg: Config, name: string) => {
  const line = `cd ${shPath(cfg.repo)} && ${cfg.agent_command} ${shq(task(name))}`;
  return run(ctx, `osascript -e 'on run argv' -e 'tell application "Terminal" to do script (item 1 of argv)' ` +
    `-e 'tell application "Terminal" to activate' -e 'end run' ${shq(line)}`);
};
