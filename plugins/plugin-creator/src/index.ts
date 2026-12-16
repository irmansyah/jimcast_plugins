import { createWidget, definePlugin, type ExecutionContext, type WidgetItem, type WidgetCliContext } from "@jimcast/sdk";
import { bootstrapPlugin } from "@jimcast/sdk/runtime";
import * as sh from "./shell.js";

const OWNS = "extpc";

function row(ctx: ExecutionContext, id: string, label1: string, label2: string,
             fn?: () => Promise<unknown>, ok?: string): WidgetItem {
  return {
    id: `${OWNS}-${id}`, pinned: true, attribute: { label1, label2 },
    ...(fn ? { action: {
      run: async () => {
        try {
          await fn();
          if (ok) await ctx.showToast(ok, { style: "success" });
        } catch (e) {
          await ctx.showToast("Failed", { style: "failure", message: (e as Error).message });
        }
      },
      then: "refresh" as const,
    } } : {}),
  };
}

async function render(ctx: ExecutionContext) {
  const cfg = await sh.loadConfig(ctx);
  const st = await sh.readState(ctx, cfg);
  const openConfig = row(ctx, "config", "Open config", `workspace: ${cfg.workspace}`,
    () => ctx.exec(`open -t ${sh.shq(sh.CONFIG)}`));
  if (!st.jcOk)
    return { type: "list" as const, datas: [row(ctx, "err", "jimcast CLI not found", "set \"jimcast_bin\" in the config"), openConfig] };

  const { name } = st;
  const datas = [row(ctx, "name", name || "Copy a name, then press Enter", "Enter: paste name from clipboard",
    async () => {
      const n = await sh.paste(ctx);
      if (!sh.validName(n)) throw new Error("Use lowercase letters, digits and dashes");
      await sh.setName(ctx, n);
    })];

  if (name && !st.exists)
    datas.push(row(ctx, "create", "Create plugin", `${cfg.workspace}/${name}`, () => sh.create(ctx, cfg, name), "Created"));
  if (name && st.exists) {
    const [state, who, mode] = st.install.split(" ");
    const sub = (m: string, idle: string) => who === name && mode === m ? `${state} (log in plugin data)` : idle;
    datas.push(
      row(ctx, "docs", "Copy docs for LLM", "paste into any chat", () => sh.copyDocs(ctx, cfg, name), "Docs copied"),
      row(ctx, "agent", "Open agent", cfg.agent_command, () => sh.agent(ctx, cfg, name)),
      row(ctx, "install-dev", "Install as -dev", sub("dev", "side-by-side test copy"),
        () => sh.installDev(ctx, cfg, name)),
      row(ctx, "install", "Install", sub("copy", "real copy"), () => sh.install(ctx, cfg, name)),
      row(ctx, "check", "Check", "data-path rules", () => sh.check(ctx, cfg, name), "Check passed"),
      row(ctx, "reveal", "Reveal in Finder", `${cfg.workspace}/${name}`,
        () => ctx.exec(`open -R ${sh.dirOf(cfg, name)}`)),
      row(ctx, "new", "New plugin", "clear the name", () => sh.setName(ctx, "")),
    );
  }
  datas.push(openConfig);
  return { type: "list" as const, datas };
}

type Step = typeof sh.create;
const command = (id: string, title: string, step: Step) => ({
  id, title, args: ["name"],
  async run(ctx: WidgetCliContext) {
    const name = ctx.args[0] ?? "";
    if (!sh.validName(name)) throw new Error("name must be lowercase letters, digits and dashes");
    await step(ctx, await sh.loadConfig(ctx), name);
    await sh.setName(ctx, name);
    await ctx.dispatch({ id: `${OWNS}-cli`, action: { run: async () => {}, then: "refresh" } });
    return `${id}: ${name}`;
  },
});

export const widget = createWidget({
  section: { title: "Plugin Creator", querySearchActive: false },
  repeat: { enable: true, seconds: 2 },
  cli: {
    owns: OWNS,
    commands: [
      { id: "status", title: "Show name and install state",
        run: async (ctx: WidgetCliContext) => sh.readState(ctx, await sh.loadConfig(ctx)) },
      command("new", "Create a plugin", sh.create),
      command("copy-docs", "Copy docs for an LLM", sh.copyDocs),
      command("agent", "Open an agent", sh.agent),
      command("install-dev", "Install a -dev copy in the background", sh.installDev),
      command("install", "Install a real copy in the background", sh.install),
      command("check", "Check the data-path rules", sh.check),
    ],
  },
  render,
});

export const plugin = definePlugin({ description: "Create jimcast plugins", widgets: [widget] });
export default plugin;
bootstrapPlugin(plugin);
