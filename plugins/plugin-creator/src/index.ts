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
  const openConfig = row(ctx, "config", "Open config", `repo: ${cfg.repo}`,
    () => ctx.exec(`open -t ${sh.shq(sh.CONFIG)}`));
  if (!st.repoOk)
    return { type: "list" as const, datas: [row(ctx, "err", "Plugins repo not found", "set \"repo\" in the config"), openConfig] };

  const { name } = st;
  const datas = [row(ctx, "name", name || "Copy a name, then press Enter", "Enter: paste name from clipboard",
    async () => {
      const n = await sh.paste(ctx);
      if (!sh.validName(n)) throw new Error("Use lowercase letters, digits and dashes");
      await sh.setName(ctx, n);
    })];

  if (name && !st.exists)
    datas.push(row(ctx, "create", "Create plugin", `plugins/${name}`, () => sh.create(ctx, cfg, name), "Created"));
  if (name && st.exists) {
    const [state, who] = st.install.split(" ");
    datas.push(
      row(ctx, "docs", "Copy docs for LLM", "paste into any chat", () => sh.copyDocs(ctx, cfg, name), "Docs copied"),
      row(ctx, "agent", "Open agent", cfg.agent_command, () => sh.agent(ctx, cfg, name)),
      row(ctx, "install", "Install", who === name ? `${state} (log in plugin data)` : "build and copy",
        () => sh.install(ctx, cfg, name)),
      row(ctx, "reveal", "Reveal in Finder", `plugins/${name}`,
        () => ctx.exec(`open -R ${sh.shPath(cfg.repo)}/plugins/${sh.shq(name)}`)),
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
      command("install", "Install in the background", sh.install),
    ],
  },
  render,
});

export const plugin = definePlugin({ description: "Create jimcast plugins", widgets: [widget] });
export default plugin;
bootstrapPlugin(plugin);
